import { type Modifier, modifierTotal, resolveTest, rollD10, successChance } from '../dice'
import type { RuleContext, RuleModule } from '../engine'
import { distance, type Hex, hexEquals } from '../hex'
import { type CommandOption, type GameState, type InjuryResult, matchRound, type Player, type RollPreview } from '../state'
import { type BallFollowUp, bounceBall, runFollowUp, throwIn } from './ball'
import { hasSkill } from './skills'
import { countAssists } from './zones'

// Knock-downs, armour and injury, fouls (RULES.md §6 and §8).
//
// A knocked-down player is placed prone and the opponent throws the red armour
// die and the white injury die together. Red ≥ TO breaks the armour (natural 1
// always holds, natural 10 always breaks) and the white die is read:
// 1–7 Stunned, 8–9 Out, 10 Casualty; a natural 1 is always Stunned and a
// natural 10 always a Casualty. A ball carrier drops the ball, which bounces
// from where they went down.
//
// Stunned players lie face down; turning face up is their next activation
// (handled in round.ts). Out players leave the pitch for the drive, Casualties
// for the match.
//
// A player pushed into the crowd rolls only the white die. RULES.md doesn't
// say where a Stunned crowd-pushed player goes, since they're off the pitch:
// as in Blood Bowl, they go to the reserves and come back at the next kick-off.
//
// Fouls kick a prone or stunned opponent next to the fouler: the red die gets
// +1 per assist, minus the defender's assists. A natural 1 or 10 on the red
// die gets the fouler ejected, after the armour is resolved. The foul ends the
// activation.

function d10(ctx: RuleContext): number {
  const roll = rollD10(ctx.state.rng)
  ctx.state.rng = roll.rng
  return roll.value
}

/** The injury for a white die, plus any modifier (Crushing Blow); a natural 1 or 10 stands whatever the modifier. */
export function injuryResult(state: GameState, white: number, modifier = 0): InjuryResult {
  if (white === 1) return 'stunned'
  if (white === 10) return 'casualty'
  const total = white + modifier
  if (total <= state.config.injury.stunnedMax) return 'stunned'
  if (total <= state.config.injury.outMax) return 'out'
  return 'casualty'
}

/**
 * The injury for a player's white die, with Thick Skull (v26, #212): Out on
 * its lowest value (one above the Stunned band, after modifiers) is Stunned
 * instead. It's tied to the band, not a modifier, so it stays one value if the
 * bands change; a natural 10 is still a Casualty.
 */
export function injuryFor(state: GameState, player: Player, white: number, modifier = 0): { result: InjuryResult; thickSkull: boolean } {
  const result = injuryResult(state, white, modifier)
  const lowestOut = white !== 1 && white !== 10 && white + modifier === state.config.injury.stunnedMax + 1
  if (result === 'out' && lowestOut && hasSkill(player, 'Thick Skull')) return { result: 'stunned', thickSkull: true }
  return { result, thickSkull: false }
}

function armourBreaks(red: number, modifiers: readonly Modifier[], to: number): boolean {
  if (red === 1) return false
  if (red === 10) return true
  return red + modifierTotal(modifiers) >= to
}

/** Regeneration (#231): a Casualty is Out instead on this D10 or better. */
const REGENERATION_TARGET = 6

/**
 * Regeneration (#231): a player with the skill who'd be a Casualty rolls a
 * D10, and on 6+ he's Out instead, back for the next drive. Part of the
 * injury, so no Momentum re-roll.
 */
function regenerates(ctx: RuleContext, player: Player, result: InjuryResult): boolean {
  if (result !== 'casualty' || !hasSkill(player, 'Regeneration')) return false
  const { event, rng } = resolveTest(ctx.state.rng, 'Regeneration', REGENERATION_TARGET, [], player.id)
  ctx.state.rng = rng
  ctx.emit(event)
  return event.success
}

function applyInjury(ctx: RuleContext, player: Player, injury: InjuryResult, thickSkull = false): void {
  const regenerated = regenerates(ctx, player, injury)
  const result: InjuryResult = regenerated ? 'out' : injury
  ctx.emit({ type: 'injured', playerId: player.id, result, ...(thickSkull ? { thickSkull: true as const } : {}), ...(regenerated ? { regenerated: true as const } : {}) })
  if (result === 'stunned') {
    player.status = 'stunned'
    return
  }
  player.status = result
  player.hex = null
  if (result === 'out') player.offInRound = matchRound(ctx.state)
}

const CRUSHING_BLOW: Modifier = { name: 'Crushing Blow', value: 1 }
const STUNTY: Modifier = { name: 'Stunty', value: 1 }

/** Stunty (#270): +1 on every white die against him. */
function injuryModifiers(player: Player): Modifier[] {
  return hasSkill(player, 'Stunty') ? [STUNTY] : []
}

/**
 * Throw the red and white dice for a player who is down. Returns the red die
 * for foul ejections. `crushingBlow` (v22): the player who knocked him down
 * has the skill, so +1 goes where it helps: on red if that breaks the armour,
 * otherwise on white once the armour is broken.
 */
function armourAndInjury(ctx: RuleContext, player: Player, modifiers: Modifier[], crushingBlow = false): number {
  const red = d10(ctx)
  const white = d10(ctx)
  let armour = modifiers
  let broken = armourBreaks(red, armour, player.to)
  let injury: Modifier[] = []
  if (crushingBlow && !broken && armourBreaks(red, [...armour, CRUSHING_BLOW], player.to)) {
    armour = [...armour, CRUSHING_BLOW]
    broken = true
  } else if (crushingBlow && broken) {
    injury = [CRUSHING_BLOW]
  }
  if (broken) injury = [...injury, ...injuryModifiers(player)]
  ctx.emit({ type: 'armourRolled', playerId: player.id, red, white, modifiers: armour, broken, ...(injury.length > 0 ? { injuryModifiers: injury } : {}) })
  if (broken) {
    const { result, thickSkull } = injuryFor(ctx.state, player, white, modifierTotal(injury))
    applyInjury(ctx, player, result, thickSkull)
  }
  return red
}

/**
 * Knock a player down: prone, armour and injury, and the ball bounces if they
 * had it or fell on it.
 * `then` runs once that's all settled, e.g. to end a failed activation.
 * `by` is the attacker whose block knocked him down, for Crushing Blow (v22).
 */
export function knockDown(ctx: RuleContext, playerId: string, then: BallFollowUp, by: Player | null = null): void {
  const { state } = ctx
  const player = state.players[playerId]!
  const hex = player.hex!
  // A carrier drops the ball; a loose ball under someone falling on it bounces too.
  const ballHere = state.ball.carrier === playerId || (state.ball.carrier === null && state.ball.hex !== null && hexEquals(state.ball.hex, hex))
  player.status = 'prone'
  ctx.emit({ type: 'knockedDown', playerId })
  armourAndInjury(ctx, player, [], by !== null && hasSkill(by, 'Crushing Blow'))
  if (ballHere) bounceBall(ctx, hex, then)
  else runFollowUp(ctx, then)
}

/**
 * A player pushed off the pitch: only the white die. A carrier's ball is
 * thrown in from the hex they were pushed from.
 */
/** A player pushed into the crowd from `edge`, the last hex he stood on: injury, and a throw-in from there if he had the ball. */
export function pushedIntoCrowd(ctx: RuleContext, playerId: string, edge: Hex, then: BallFollowUp): void {
  const { state } = ctx
  const player = state.players[playerId]!
  const hadBall = state.ball.carrier === playerId
  const white = d10(ctx)
  const modifiers = injuryModifiers(player)
  ctx.emit({ type: 'injuryRolled', playerId, white, ...(modifiers.length > 0 ? { modifiers } : {}) })
  const { result, thickSkull } = injuryFor(state, player, white, modifierTotal(modifiers))
  if (result === 'stunned') {
    player.hex = null
    player.status = 'standing'
    player.offInRound = matchRound(state)
    ctx.emit({ type: 'toReserves', playerId, ...(thickSkull ? { thickSkull: true as const } : {}) })
  } else {
    applyInjury(ctx, player, result)
  }
  if (hadBall) throwIn(ctx, edge, then)
  else runFollowUp(ctx, then)
}

/** Prone or stunned opponents next to the fouler. */
function foulTargets(state: GameState, fouler: Player): Player[] {
  return Object.values(state.players).filter(
    (p) =>
      p.team !== fouler.team &&
      p.hex !== null &&
      (p.status === 'prone' || p.status === 'stunned') &&
      distance(p.hex, fouler.hex!) === 1,
  )
}

export function foulModifiers(state: GameState, fouler: Player, target: Player): Modifier[] {
  const net = countAssists(state, fouler, target) - countAssists(state, target, fouler)
  if (net === 0) return []
  return [{ name: 'Net assists', value: net * state.config.fouls.assistValue }]
}

/**
 * The odds of the active player fouling `targetId` (#180), or null if he
 * can't: breaking the armour (red die plus net assists against TO, a natural 1
 * always holds and a natural 10 always breaks), and the fouler being ejected.
 */
export function previewFoul(state: GameState, targetId: string): { armour: RollPreview; ejected: number } | null {
  if (state.phase !== 'Activation' || state.pending || state.activation?.action !== 'foul') return null
  const fouler = state.players[state.activation.playerId]!
  const target = state.players[targetId]
  if (fouler.status !== 'standing' || !fouler.hex || !target || !foulTargets(state, fouler).includes(target)) return null
  const modifiers = foulModifiers(state, fouler, target)
  const ejectOn = new Set(state.config.fouls.ejectOnNaturals)
  return {
    armour: { test: 'Armour', target: target.to, modifiers, chance: successChance(target.to, modifiers) },
    ejected: ejectOn.size / 10,
  }
}

export const injury: RuleModule = {
  name: 'injury',

  options(state) {
    if (state.phase !== 'Activation' || state.pending || state.activation?.action !== 'foul') return []
    const fouler = state.players[state.activation.playerId]!
    if (fouler.status !== 'standing' || !fouler.hex) return []
    return foulTargets(state, fouler).map((target): CommandOption => ({
      command: { type: 'foul', targetId: target.id },
      available: true,
    }))
  },

  commands: {
    foul(ctx, { targetId }) {
      const { state } = ctx
      const fouler = state.players[state.activation!.playerId]!
      const target = state.players[targetId]!
      ctx.emit({ type: 'fouled', playerId: fouler.id, targetId })
      const red = armourAndInjury(ctx, target, foulModifiers(state, fouler, target))
      const then: BallFollowUp = { kind: 'endActivation', failed: false }
      if (!state.config.fouls.ejectOnNaturals.includes(red)) return runFollowUp(ctx, then)
      const hex = fouler.hex!
      const hadBall = state.ball.carrier === fouler.id
      fouler.status = 'ejected'
      fouler.hex = null
      ctx.emit({ type: 'ejected', playerId: fouler.id })
      // A fouler holding the ball drops it where they stood.
      if (hadBall) bounceBall(ctx, hex, then)
      else runFollowUp(ctx, then)
    },
  },
}
