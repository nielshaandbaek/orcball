import { type Modifier, type OpposedOutcome, type RolledEvent, successChance } from '../dice'
import type { RuleContext, RuleModule } from '../engine'
import { distance, type Hex, hexEquals, hexKey, onPitch, pushHexes } from '../hex'
import type { Json } from '../json'
import type { CommandOption, DecisionChoice, GameState, PendingDecision, Player, RollPreview } from '../state'
import { type BallFollowUp, bounceBall, onBallAtRest, runFollowUp } from './ball'
import { knockDown, pushedIntoCrowd } from './injury'
import { offerReroll, resolveReroll, spendReroll } from './momentum'
import { maxMovement, windIfSprinted } from './movement'
import { dumpOff, passPreview } from './passing'
import { endActivation } from './round'
import { hasSkill } from './skills'
import { blockTotals, countAssists } from './zones'

// Blocking (RULES.md §5).
//
// A Block hits one adjacent standing opponent; a Blitz moves, blocks for 1 hex
// of MA, and after a successful Shove or Tackle can keep moving. Each side
// adds ST and assists, both totals are shown, and the attacker picks:
// - Shove: no roll. Attacker total ≥ defender total pushes the defender 1 hex;
//   lower, nothing happens. Off the pitch only with a margin of at least 2.
// - Tackle: D10 6+, ±1 per point of difference. Success pushes the defender
//   and knocks them down; failure ends the activation; a natural 1 knocks the
//   attacker down instead. A failed Tackle can be re-rolled with Momentum.
//
// With blocking.shoveNeedsEqualStrength (v11), a Shove is only offered when
// the attacker's total is at least the defender's.
//
// Skills (v12 rosters): Block is +1 to its side on a Tackle when that side has
// no assists (with blocking.blockSkillWithAssists, v13: whatever the assists);
// it does nothing for a Shove and doesn't save a natural 1. Brace:
// a blocked defender who hasn't activated this round may Brace before the
// attacker picks Shove or Tackle, for +1 to his total; he then counts as
// activated. With blocking.missedTackleChoice (v12), on a missed Tackle that
// isn't a natural 1 the defending coach chooses both down (a failure for the
// attacker) or nothing happens. Juggernaut (#235), in a Blitz: no crowd
// margin for his Shove, and his missed Tackle pushes the defender instead.
//
// Pushes go to one of the 3 hexes on the far side of the defender, the
// attacker's choice. Calls where RULES.md is less specific, following Blood
// Bowl's order: an empty push hex first; with none, off the pitch if one is
// off it (the crowd); otherwise a chain push into an occupied hex, whose
// player is pushed on in turn. If a push can't go anywhere (a Shove without
// the margin at the touchline, with no one to chain-push) nobody moves, and a
// Blitz ends as after a Shove that's too weak. A
// player pushed onto a loose ball makes it bounce. Then the attacker may follow
// up into the vacated hex for free, ignoring tackle zones. In v11
// (blocking.followUpBeforeBall) the follow-up is asked straight after the
// pushes, and the knock-down, injuries and loose ball come after it.
//
// A player pushed into the crowd moves to the hex just off the pitch, in the
// push direction, until the crowd injury takes him off (with the ball, if he
// carries it). So while the v11 follow-up question is open, he doesn't share
// his old edge hex with a player chain-pushed into it. Off the pitch he exerts
// no tackle zone.

type BlockData = {
  attackerId: string
  defenderId: string
  /** Strength totals, ST plus assists, plus Brace for the defender. These decide the Shove. */
  attack: number
  defence: number
  /** Block skill bonuses for the Tackle: the player has Block and his side has no assists. */
  attackerBlock?: boolean
  defenderBlock?: boolean
  /** The defender Braced, so `defence` includes his +1 (for the prompt). */
  braced?: boolean
  /** Shove or Tackle, once chosen: a Frenzy's second block (#213) repeats it. */
  choice?: 'shove' | 'tackle'
  /** This is a Frenzy's second block: there's no third. */
  second?: boolean
}

/** One push in progress: who is being pushed, and from where. */
type PushStep = { victimId: string; pusher: Hex }

type PushJob = {
  block: BlockData
  tackle: boolean
  allowCrowd: boolean
  /** Pushes still to resolve, innermost last. */
  stack: PushStep[]
  /** Chosen moves in the order they were chosen; null `to` is the crowd, and `crowd` the hex just off the pitch he waits on. */
  moves: { playerId: string; from: Hex; to: Hex | null; crowd?: Hex }[]
}

function playerAt(state: GameState, hex: Hex): Player | null {
  return Object.values(state.players).find((p) => p.hex !== null && hexEquals(p.hex, hex)) ?? null
}


type BlockSkills = { attackerBlock?: boolean; defenderBlock?: boolean; braced?: boolean }

// ——— The opposed Tackle (v33, #297) ———
//
// With blocking.opposedTackle each side rolls D10s and keeps the highest: 1
// die, 2 if stronger, 3 if more than twice as strong (Strength is the block
// total without Brace). Block is +1 to the attacker's die, Brace +1 to the
// defender's. In order: the attacker's natural 1 knocks him down; a defender's
// natural 10 against an attacker's natural roll under 10 knocks him down (with
// opposedNatural10; without it, the totals: 10 or more against under 10); an
// attacker total at least the defender's is a successful Tackle; otherwise
// the defender wins and chooses both down or nothing, but against Block only
// nothing happens.
//
// With blocking.marginTackle (v37, #325) there's no Shove or Tackle choice and
// one roll decides. The attacker's natural 1 knocks him down (against the
// defender's natural 1, both go down); the defender's natural 10 is nothing
// happens. Otherwise the margin, with Block and Brace as +1 to the die: +2 or
// more is a success, −1 to +1 a Shove, −2 or less the defender's choice of
// both down or nothing (Juggernaut in a Blitz: a Shove). v38 makes that both
// down; v39 makes the defender's natural 10, beaten by 2 or more, the attacker
// down alone.

type OpposedSides = {
  attackDice: number
  defenceDice: number
  block: number
  brace: number
  natural10?: boolean
  /** blocking.marginTackle (v37). */
  margin?: boolean
  /** Juggernaut in a Blitz: beaten by 2 or more, he still Shoves (v37). */
  juggernaut?: boolean
  /** blocking.marginBothDown (v38): beaten by 2 or more is both down, with no choice. */
  forcedBothDown?: boolean
  /** blocking.marginNatural10Falls (v39): the defender's natural 10, beaten by 2 or more, knocks the attacker down. */
  natural10Falls?: boolean
}

function opposedSides(state: GameState, attack: number, defence: number, skills: BlockSkills): OpposedSides {
  const strength = skills.braced ? defence - 1 : defence
  const dice = (mine: number, theirs: number) => (mine > 2 * theirs ? 3 : mine > theirs ? 2 : 1)
  const sides: OpposedSides = { attackDice: dice(attack, strength), defenceDice: dice(strength, attack), block: skills.attackerBlock ? 1 : 0, brace: skills.braced ? 1 : 0, natural10: state.config.blocking.opposedNatural10 === true }
  if (state.config.blocking.marginTackle) Object.assign(sides, { margin: true, juggernaut: juggernautBlitz(state), forcedBothDown: state.config.blocking.marginBothDown === true, natural10Falls: state.config.blocking.marginNatural10Falls === true })
  return sides
}

function opposedOutcome(sides: OpposedSides, attacker: number, defender: number): OpposedOutcome {
  if (sides.margin) return marginOutcome(sides, attacker, defender)
  if (attacker === 1) return 'attackerDown'
  const a = attacker + sides.block
  const d = defender + sides.brace
  if (sides.natural10 ? defender === 10 && attacker < 10 : d >= 10 && a < 10) return 'attackerDown'
  return a >= d ? 'success' : 'defenderWins'
}

/**
 * One roll decides (v37, #325), from the natural dice. Block and Brace only
 * add 1 to the margin: they don't save the attacker's natural 1 or beat the
 * defender's natural 10. `defenderWins` is the defender's choice of both down
 * or nothing; `bothDown` (natural 1 against natural 1) is forced, and with
 * blocking.marginBothDown (v38) so is beaten by 2 or more. With
 * blocking.marginNatural10Falls (v39) the defender's natural 10 beating the
 * attacker by 2 or more knocks the attacker down.
 */
function marginOutcome(sides: OpposedSides, attacker: number, defender: number): OpposedOutcome {
  if (attacker === 1) return defender === 1 ? 'bothDown' : 'attackerDown'
  const margin = attacker + sides.block - (defender + sides.brace)
  // v39: the natural 10 is a critical success; beaten by 2 or more, the attacker falls (no Juggernaut).
  if (defender === 10) return sides.natural10Falls && margin <= -2 ? 'attackerDown' : 'nothing'
  if (margin >= 2) return 'success'
  if (margin >= -1) return 'shove'
  if (sides.juggernaut) return 'shove'
  return sides.forcedBothDown ? 'bothDown' : 'defenderWins'
}

const opposedMemo = new Map<string, { p: number; outcome: OpposedOutcome; faces: number[] }[]>()

/** Every outcome's exact chance, with the first faces (attacker's dice, then the defender's) that give it. */
function opposedBranches(sides: OpposedSides): { p: number; outcome: OpposedOutcome; faces: number[] }[] {
  const key = `${sides.attackDice}/${sides.defenceDice}/${sides.block}/${sides.brace}/${sides.natural10}/${sides.margin}/${sides.juggernaut}/${sides.forcedBothDown}/${sides.natural10Falls}`
  const known = opposedMemo.get(key)
  if (known) return known
  const n = sides.attackDice + sides.defenceDice
  const found = new Map<OpposedOutcome, { p: number; outcome: OpposedOutcome; faces: number[] }>()
  const total = 10 ** n
  for (let i = 0; i < total; i++) {
    const faces: number[] = []
    for (let k = 0, x = i; k < n; k++, x = Math.floor(x / 10)) faces.push((x % 10) + 1)
    const outcome = opposedOutcome(sides, Math.max(...faces.slice(0, sides.attackDice)), Math.max(...faces.slice(sides.attackDice)))
    const branch = found.get(outcome)
    if (branch) branch.p += 1 / total
    else found.set(outcome, { p: 1 / total, outcome, faces })
  }
  const branches = [...found.values()]
  opposedMemo.set(key, branches)
  return branches
}

function opposedPreview(state: GameState, attack: number, defence: number, skills: BlockSkills): RollPreview {
  const sides = opposedSides(state, attack, defence, skills)
  const branches = opposedBranches(sides)
  const modifiers: Modifier[] = sides.block ? [{ name: 'Block', value: 1 }] : []
  const chance = branches.find((b) => b.outcome === 'success')?.p ?? 0
  return { test: 'Tackle', target: 0, modifiers, chance, branches }
}

/** Roll the opposed Tackle; `mayReroll` is false for the re-roll itself. */
function rollOpposed(ctx: RuleContext, block: BlockData, mayReroll: boolean): void {
  const sides = opposedSides(ctx.state, block.attack, block.defence, block)
  const attacker = ctx.rollD10s(sides.attackDice)
  const defender = ctx.rollD10s(sides.defenceDice)
  const natural = Math.max(...attacker)
  const outcome = opposedOutcome(sides, natural, Math.max(...defender))
  const event: RolledEvent = {
    type: 'rolled',
    test: 'Tackle',
    target: Math.max(...defender) + sides.brace,
    modifiers: sides.block ? [{ name: 'Block', value: 1 }] : [],
    natural,
    success: outcome === 'success',
    playerId: block.attackerId,
    opposed: { attacker, defender, outcome, defenderId: block.defenderId },
  }
  ctx.emit(event)
  if (event.success) return startPush(ctx, block, true)
  const team = ctx.state.players[block.attackerId]!.team
  if (mayReroll && offerReroll(ctx, { kind: 'blocking.tackle', team, failed: event, data: block })) return
  if (sides.margin) return marginResult(ctx, block, event.opposed!)
  tackleFailed(ctx, block, outcome === 'attackerDown' ? 1 : 0)
}

/**
 * Anything but a success, once no re-roll is taken (v37, #325): the attacker
 * down is a failure, and so is both down; nothing happens isn't, and a
 * Frenzied attacker blocks again; a Shove pushes as one always has; beaten by
 * 2 or more, the defending coach chooses both down or nothing.
 */
function marginResult(ctx: RuleContext, block: BlockData, opposed: NonNullable<RolledEvent['opposed']>): void {
  switch (opposed.outcome) {
    case 'attackerDown':
      return knockDown(ctx, block.attackerId, { kind: 'endActivation', failed: true })
    case 'bothDown':
      return bothDown(ctx, block)
    case 'shove': {
      // Juggernaut (v37): beaten by 2 or more, he still Shoves.
      const margin = Math.max(...opposed.attacker) + (block.attackerBlock ? 1 : 0) - Math.max(...opposed.defender) - (block.braced ? 1 : 0)
      if (margin <= -2) ctx.emit({ type: 'juggernaut', playerId: block.attackerId, defenderId: block.defenderId })
      return startPush(ctx, block, false)
    }
    case 'defenderWins':
      return askMissChoice(ctx, block)
    case 'success':
      return startPush(ctx, block, true)
    default:
      return missedNothing(ctx, block)
  }
}

function tackleModifiers(state: GameState, attack: number, defence: number, skills: BlockSkills): Modifier[] {
  const modifiers: Modifier[] = []
  const diff = attack - defence
  if (diff !== 0) modifiers.push({ name: 'Strength difference', value: diff * state.config.blocking.tackleModifierPerStrengthPoint })
  if (skills.attackerBlock) modifiers.push({ name: 'Block', value: 1 })
  if (skills.defenderBlock) modifiers.push({ name: "Defender's Block", value: -1 })
  return modifiers
}

export function tacklePreview(state: GameState, attack: number, defence: number, skills: BlockSkills = {}): RollPreview {
  if (state.config.blocking.opposedTackle) return opposedPreview(state, attack, defence, skills)
  const target = state.config.blocking.tackleTarget
  const modifiers = tackleModifiers(state, attack, defence, skills)
  return { test: 'Tackle', target, modifiers, chance: successChance(target, modifiers) }
}

function blocker(state: GameState): Player | null {
  const a = state.activation
  if (state.phase !== 'Activation' || !a || state.pending || a.blocked) return null
  if (a.action !== 'block' && a.action !== 'blitz') return null
  const player = state.players[a.playerId]!
  if (player.status !== 'standing' || !player.hex) return null
  if (a.action === 'blitz' && a.maUsed + state.config.blocking.blitzBlockCost > maxMovement(state, player)) return null
  return player
}

function targets(state: GameState, attacker: Player): Player[] {
  return Object.values(state.players).filter(
    (p) => p.team !== attacker.team && p.hex !== null && p.status === 'standing' && distance(p.hex, attacker.hex!) === 1,
  )
}

/** What the block's push hexes allow for this victim, given who is where now. */
function pushChoices(state: GameState, job: PushJob, step: PushStep): DecisionChoice[] {
  const victim = state.players[step.victimId]!
  const hexes = pushHexes(step.pusher, victim.hex!)
  // A hex already chosen for someone earlier in the chain is taken.
  const claimed = job.moves.flatMap((m) => (m.to ? [hexKey(m.to)] : []))
  const free = hexes.filter((h) => onPitch(h) && !playerAt(state, h) && !claimed.includes(hexKey(h)))
  if (free.length > 0) return free.map((h) => ({ id: hexKey(h), label: 'Push here', hex: h }))
  if (job.allowCrowd && hexes.some((h) => !onPitch(h))) return [{ id: 'crowd', label: 'Push into the crowd' }]
  const occupied = hexes.filter((h) => onPitch(h) && playerAt(state, h) && !claimed.includes(hexKey(h)))
  return occupied.map((h) => ({ id: hexKey(h), label: 'Chain-push', hex: h }))
}

/**
 * Juggernaut (#235), only in a Blitz: his Shove may push into the crowd
 * without the margin, and his missed Tackle pushes the defender back as a
 * Shove would. Brace still counts against him.
 */
function juggernaut(state: GameState, block: BlockData): boolean {
  return state.activation?.action === 'blitz' && hasSkill(state.players[block.attackerId]!, 'Juggernaut')
}

/** Juggernaut for the active player's block: he Blitzes and has the skill. */
function juggernautBlitz(state: GameState): boolean {
  const a = state.activation
  return a?.action === 'blitz' && hasSkill(state.players[a.playerId]!, 'Juggernaut')
}

/** The push a Shove or Tackle starts, before any choice. */
function newPushJob(state: GameState, block: BlockData, tackle: boolean): PushJob {
  const attacker = state.players[block.attackerId]!
  return {
    block,
    tackle,
    // v37 (#325): a Shove result may push into the crowd whatever the totals.
    allowCrowd: tackle || juggernaut(state, block) || state.config.blocking.marginTackle === true || block.attack - block.defence >= state.config.blocking.shoveCrowdPushMargin,
    stack: [{ victimId: block.defenderId, pusher: attacker.hex! }],
    moves: [],
  }
}

/** Whether some choice of push hexes moves anyone at all. */
function pushCanGoSomewhere(state: GameState, job: PushJob): boolean {
  const step = job.stack.at(-1)
  if (!step) return true
  return pushChoices(state, job, step).some((choice) => {
    const next = { ...job, stack: [...job.stack], moves: [...job.moves] }
    choosePush(state, next, choice)
    return pushCanGoSomewhere(state, next)
  })
}

/**
 * What a Shove would do, as the prompts put it (#189): 100% (it always
 * pushes), no push (nowhere to push him), or N/A (too weak).
 */
export type ShoveOdds = '100%' | 'no push' | 'N/A'

function shoveOdds(state: GameState, block: BlockData): ShoveOdds {
  if (block.attack < block.defence) return 'N/A'
  return pushCanGoSomewhere(state, newPushJob(state, block, false)) ? '100%' : 'no push'
}

function shoveLabel(state: GameState, block: BlockData): string {
  // Before v11 a Shove too weak to push is still offered, and does nothing.
  if (block.attack < block.defence) return 'Shove (too weak: nothing happens)'
  return `Shove (${shoveOdds(state, block)})`
}

/** Resolve the push chain, asking the attacker where each push goes when there's a choice. */
function continuePush(ctx: RuleContext, job: PushJob): void {
  const { state } = ctx
  while (job.stack.length > 0) {
    const step = job.stack.at(-1)!
    const choices = pushChoices(state, job, step)
    if (choices.length === 0) {
      // The push can't go anywhere: nobody moves.
      job.moves = []
      job.stack = []
      break
    }
    if (choices.length > 1) {
      ctx.ask({
        kind: 'blocking.push',
        team: state.players[job.block.attackerId]!.team,
        prompt: blockResult(job.block, job.tackle),
        choices,
        data: job,
      })
      return
    }
    choosePush(state, job, choices[0]!)
  }
  finishPush(ctx, job)
}

function choosePush(state: GameState, job: PushJob, choice: DecisionChoice): void {
  const step = job.stack.pop()!
  const victim = state.players[step.victimId]!
  if (choice.id === 'crowd') {
    job.moves.push({ playerId: victim.id, from: victim.hex!, to: null, crowd: crowdHex(step.pusher, victim.hex!) })
    return
  }
  const to = choice.hex!
  job.moves.push({ playerId: victim.id, from: victim.hex!, to })
  const occupant = playerAt(state, to)
  if (occupant) job.stack.push({ victimId: occupant.id, pusher: victim.hex! })
}

/** The off-pitch hex a crowd push goes to: straight on if that's off the pitch, else the first push hex that is. */
function crowdHex(pusher: Hex, victim: Hex): Hex {
  const straight = { q: 2 * victim.q - pusher.q, r: 2 * victim.r - pusher.r }
  if (!onPitch(straight)) return straight
  return pushHexes(pusher, victim).find((h) => !onPitch(h))!
}

function finishPush(ctx: RuleContext, job: PushJob): void {
  const { state } = ctx
  const { attackerId, defenderId } = job.block
  const attacker = state.players[attackerId]!

  // Move everyone, innermost of the chain first. Crowd-pushed players wait
  // just off the pitch until their injury roll takes them off.
  for (const move of [...job.moves].reverse()) {
    ctx.emit({ type: 'pushed', playerId: move.playerId, from: move.from, to: move.to })
    const hex = move.to ?? move.crowd
    if (!hex) continue
    const player = state.players[move.playerId]!
    player.hex = hex
    if (state.ball.carrier === player.id) state.ball.hex = hex
  }

  const defenderMove = job.moves.find((m) => m.playerId === defenderId)
  const vacated = defenderMove?.from ?? null
  const canFollow = vacated !== null && attacker.status === 'standing'
  // Frenzy (#213): he must follow up, so he isn't asked; then, once the
  // knock-down, injuries and ball are dealt with, maybe a second block.
  if (hasSkill(attacker, 'Frenzy')) {
    if (canFollow) followUp(ctx, attacker, vacated)
    return resolveAftermath(ctx, job, { kind: 'continue', rule: FRENZY, data: { block: job.block, pushedNobody: !job.tackle && job.moves.length === 0 } })
  }
  // v11: the follow-up comes first; the knock-down, injuries and ball once it's answered.
  if (canFollow && state.config.blocking.followUpBeforeBall) return ctx.ask(followUpDecision(attacker, vacated, job.block, job, job.tackle))
  const then: BallFollowUp = canFollow
    ? { kind: 'ask', decision: followUpDecision(attacker, vacated, job.block, null, job.tackle) }
    : afterBlockFollowUp(state, job)
  resolveAftermath(ctx, job, then)
}

/** After the block: a Block action is over, and so is a Blitz whose Shove moved nobody. */
function afterBlockFollowUp(state: GameState, job: PushJob): BallFollowUp {
  // A Shove that moved nobody isn't a success, so even a Blitz is over.
  const pushedNobody = !job.tackle && job.moves.length === 0
  return state.activation!.action === 'block' || pushedNobody
    ? { kind: 'endActivation', failed: false }
    : { kind: 'endActivationIfDropped' }
}

/** The knock-down, crowd injuries and loose ball after the pushes, then `then`. */
function resolveAftermath(ctx: RuleContext, job: PushJob, then: BallFollowUp): void {
  const { state } = ctx
  const { defenderId } = job.block
  // Injuries without the ball first; whatever moves the ball goes last, with `then`.
  const crowdMoves = job.moves.filter((m) => m.to === null)
  const crowd = crowdMoves.map((m) => m.playerId)
  // The throw-in comes from the edge hex the player was pushed off.
  const edge = (id: string) => crowdMoves.find((m) => m.playerId === id)!.from
  const carrier = state.ball.carrier
  for (const id of crowd) if (id !== carrier) pushedIntoCrowd(ctx, id, edge(id), { kind: 'none' })
  const defenderDown = job.tackle && !crowd.includes(defenderId)
  // A defender falling with the ball, or onto a loose one, makes it bounce: that goes last, with `then`.
  const defenderHex = state.players[defenderId]!.hex
  const onLooseBall = carrier === null && state.ball.hex !== null && defenderHex !== null && hexEquals(defenderHex, state.ball.hex)
  const fallsWithBall = defenderDown && (carrier === defenderId || onLooseBall)
  const attacker = state.players[job.block.attackerId]!
  if (defenderDown && !fallsWithBall) knockDown(ctx, defenderId, { kind: 'none' }, attacker)

  if (carrier && crowd.includes(carrier)) return pushedIntoCrowd(ctx, carrier, edge(carrier), then)
  if (fallsWithBall) return knockDown(ctx, defenderId, then, attacker)
  if (strips(state, job)) {
    ctx.emit({ type: 'ballStripped', playerId: defenderId, attackerId: attacker.id })
    return bounceBall(ctx, defenderHex!, then)
  }
  const loose = state.ball.carrier === null && state.ball.hex
  if (loose && job.moves.some((m) => m.to && hexEquals(m.to, state.ball.hex!))) {
    return bounceBall(ctx, state.ball.hex!, then)
  }
  runFollowUp(ctx, then)
}

/**
 * Strip Ball (#198): a Shove by a player with the skill that moved the
 * carrier he blocked (not one chain-pushed, not into the crowd) makes him
 * drop the ball, unless he has Sure Hands.
 */
function strips(state: GameState, job: PushJob): boolean {
  const { attackerId, defenderId } = job.block
  if (job.tackle || state.ball.carrier !== defenderId) return false
  if (!hasSkill(state.players[attackerId]!, 'Strip Ball') || hasSkill(state.players[defenderId]!, 'Sure Hands')) return false
  return job.moves.some((m) => m.playerId === defenderId && m.to !== null)
}

/** The attacker steps into the hex the defender was pushed from. */
function followUp(ctx: RuleContext, attacker: Player, to: Hex): void {
  attacker.hex = to
  if (ctx.state.ball.carrier === attacker.id) ctx.state.ball.hex = to
  ctx.emit({ type: 'followedUp', playerId: attacker.id, to })
}

/** The continuation that decides on a Frenzy's second block once the first is over and the ball at rest. */
const FRENZY = 'blocking.frenzy'

/**
 * Whether a Frenzied attacker blocks again (#213): it's his first block, he
 * and the defender are both still standing next to each other on the pitch,
 * and in a Blitz he has the MA for another block.
 */
function frenzyAgain(state: GameState, block: BlockData): boolean {
  if (block.second) return false
  const activation = state.activation
  const attacker = state.players[block.attackerId]!
  const defender = state.players[block.defenderId]!
  if (!activation || activation.playerId !== attacker.id || !hasSkill(attacker, 'Frenzy')) return false
  if (attacker.status !== 'standing' || defender.status !== 'standing' || !attacker.hex || !defender.hex) return false
  if (!onPitch(attacker.hex) || !onPitch(defender.hex) || distance(attacker.hex, defender.hex) !== 1) return false
  return activation.action !== 'blitz' || activation.maUsed + state.config.blocking.blitzBlockCost <= maxMovement(state, attacker)
}

/**
 * The second block (#213): the same defender, totals worked out afresh for
 * where they stand now, no Brace, and the first block's choice again. A
 * Shove he's too weak for now is a Tackle.
 */
function secondBlock(ctx: RuleContext, first: BlockData): void {
  const { state } = ctx
  const activation = state.activation!
  const attacker = state.players[first.attackerId]!
  const defender = state.players[first.defenderId]!
  ctx.emit({ type: 'frenzy', playerId: attacker.id, defenderId: defender.id })
  if (activation.action === 'blitz') {
    activation.maUsed += state.config.blocking.blitzBlockCost
    if (state.config.blocking.blitzBlockWinds) windIfSprinted(ctx, attacker)
  }
  const data: BlockData = { ...blockData(state, attacker, defender), second: true }
  ctx.emit({ type: 'blockDeclared', attackerId: attacker.id, defenderId: defender.id, attack: data.attack, defence: data.defence })
  const tooWeak = state.config.blocking.shoveNeedsEqualStrength === true && data.attack < data.defence
  const tackle = first.choice === 'tackle' || tooWeak
  if (!offerDumpOff(ctx, data, tackle)) chooseBlock(ctx, data, tackle)
}

onBallAtRest(FRENZY, (ctx, data) => {
  const { block, pushedNobody } = data as { block: BlockData; pushedNobody: boolean }
  if (frenzyAgain(ctx.state, block)) return secondBlock(ctx, block)
  // As after any block: a Block action is over, and so is a Blitz whose Shove moved nobody.
  if (ctx.state.activation?.action === 'block' || pushedNobody) endActivation(ctx, { failed: false })
})

/** `job` is set when the aftermath still has to be resolved once the follow-up is answered (v11). */
type FollowUpData = { block: BlockData; job: PushJob | null }

/**
 * What the block did (#351), for the push and follow-up prompts, so it's
 * clear at that point: the Tackle put him down, or missed and only pushes
 * (v37's push, Juggernaut); or a Shove (before v37) pushes.
 */
function blockResult(block: BlockData, tackle: boolean): string {
  if (tackle) return 'Tackle succeeded (defender down)!'
  return block.choice === 'shove' ? 'Shove (push)!' : 'Tackle missed (push)!'
}

/** `tackle`: the defender goes down, not just pushed; the prompt says which (#351). */
function followUpDecision(attacker: Player, vacated: Hex, block: BlockData, job: PushJob | null, tackle: boolean): PendingDecision {
  return {
    kind: 'blocking.followUp',
    team: attacker.team,
    prompt: blockResult(block, tackle),
    choices: [
      { id: 'follow', label: 'Follow up', hex: vacated },
      { id: 'stay', label: 'Stay' },
    ],
    data: { block, job } satisfies FollowUpData,
  }
}

/** After the follow-up choice: a Block action is over; a Blitz carries on. */
function afterBlock(ctx: RuleContext): void {
  if (ctx.state.activation?.action === 'block') endActivation(ctx, { failed: false })
}

function startPush(ctx: RuleContext, block: BlockData, tackle: boolean): void {
  const { state } = ctx
  // A successful Shove or Tackle lets a Blitzer keep moving, even from inside a tackle zone.
  state.activation!.stopped = false
  continuePush(ctx, newPushJob(state, block, tackle))
}

/**
 * A natural 1 knocks the attacker down, a failure. Any other miss ends the
 * activation as a failure, unless blocking.missedTackleIsFailure is false
 * (v11): then nothing happens, the opponent gets no double activation, and a
 * Blitzer may keep moving.
 */
function tackleFailed(ctx: RuleContext, block: BlockData, natural: number): void {
  if (natural === 1) return knockDown(ctx, block.attackerId, { kind: 'endActivation', failed: true })
  // Juggernaut (#235): no choice for the defending coach and no failure; the
  // defender is pushed back as by a Shove, however strong he is.
  if (juggernaut(ctx.state, block)) {
    ctx.emit({ type: 'juggernaut', playerId: block.attackerId, defenderId: block.defenderId })
    return startPush(ctx, block, false)
  }
  const { blocking: rules } = ctx.state.config
  if (rules.missedTackleIsFailure !== false) return endActivation(ctx, { failed: true })
  // The opposed Tackle (v33): against an attacker with Block the defender can't choose both down.
  if (rules.opposedTackle && block.attackerBlock) return missedNothing(ctx, block)
  if (rules.missedTackleChoice) return askMissChoice(ctx, block)
  missedNothing(ctx, block)
}

/** The defending coach chooses both down or nothing happens. */
function askMissChoice(ctx: RuleContext, block: BlockData): void {
  ctx.ask({
    kind: 'blocking.missChoice',
    team: ctx.state.players[block.defenderId]!.team,
    prompt: 'Tackle failed',
    choices: [
      { id: 'bothDown', label: 'Both down' },
      { id: 'nothing', label: 'Nothing happens' },
    ],
    data: block,
  })
}

/** The totals and Block skill bonuses of a block about to be declared. */
function blockData(state: GameState, attacker: Player, defender: Player): BlockData {
  const { attack, defence } = blockTotals(state, attacker, defender, { block: true })
  const withAssists = state.config.blocking.blockSkillWithAssists === true
  return {
    attackerId: attacker.id,
    defenderId: defender.id,
    attack,
    defence,
    attackerBlock: hasSkill(attacker, 'Block') && (withAssists || countAssists(state, attacker, defender, { block: true }) === 0),
    defenderBlock:
      state.config.blocking.blockSkillAttackOnly !== true && hasSkill(defender, 'Block') && (withAssists || countAssists(state, defender, attacker, { block: true }) === 0),
  }
}

// ——— Dump-Off (#225) ———

const DUMP_OFF = 'blocking.dumpOff'
/** The continuation once a Dump-Off's ball is at rest: the block goes on. */
const AFTER_DUMP_OFF = 'blocking.afterDumpOff'

/** The block a Dump-Off comes before; `tackle` is a Frenzy second block's forced choice, null for a first block. */
type DumpOffData = { block: BlockData; tackle: boolean | null }

/** Team-mates a blocked carrier with Dump-Off could quick-pass to: standing, within the shortest pass band. */
export function dumpOffTargets(state: GameState, defender: Player): Player[] {
  if (!hasSkill(defender, 'Dump-Off') || state.ball.carrier !== defender.id || defender.status !== 'standing' || !defender.hex) return []
  const range = state.config.ball.passBands[0]!.maxRange
  return Object.values(state.players).filter(
    (p) => p.team === defender.team && p.id !== defender.id && p.status === 'standing' && p.hex !== null && onPitch(p.hex) && distance(p.hex, defender.hex!) <= range,
  )
}

/** Ask the blocked carrier's coach whether he dumps off first. False if he can't. */
function offerDumpOff(ctx: RuleContext, block: BlockData, tackle: boolean | null): boolean {
  const defender = ctx.state.players[block.defenderId]!
  const targets = dumpOffTargets(ctx.state, defender)
  if (targets.length === 0) return false
  ctx.ask({
    kind: DUMP_OFF,
    team: defender.team,
    prompt: 'Select dump-off player',
    choices: [...targets.map((p) => ({ id: p.id, label: p.id, hex: p.hex! })), { id: 'keep', label: 'Cancel' }],
    data: { block, tackle } satisfies DumpOffData,
  })
  return true
}

/** After a Dump-Off, or keeping the ball: Brace if he can, then Shove or Tackle; a second block's choice is already made. */
function blockGoesOn(ctx: RuleContext, { block, tackle }: DumpOffData): void {
  if (tackle !== null) return chooseBlock(ctx, block, tackle)
  offerBraceOrChoose(ctx, block)
}

onBallAtRest(AFTER_DUMP_OFF, (ctx, data) => blockGoesOn(ctx, data as DumpOffData))

/** Ask the defender's coach about Brace if he can, otherwise the attacker for Shove or Tackle. */
function offerBraceOrChoose(ctx: RuleContext, data: BlockData): void {
  const { state } = ctx
  const defender = state.players[data.defenderId]!
  const { attack, defence } = data
  if (!canBrace(defender)) return askShoveOrTackle(ctx, data)
  const pct = (skills: BlockSkills, against: number) => Math.round(tacklePreview(state, attack, against, skills).chance * 100)
  ctx.ask({
    kind: 'blocking.brace',
    team: defender.team,
    prompt: 'Brace?',
    // The chance he goes down, without the Brace and with it (#351).
    choices: [
      { id: 'brace', label: `Brace (${pct(data, defence)}% → ${pct({ ...data, braced: true }, defence + 1)}% down)` },
      { id: 'no', label: 'Cancel' },
    ],
    data,
  })
}

/** A blocked defender may Brace if he has the skill and hasn't activated this round. */
function canBrace(defender: Player): boolean {
  return hasSkill(defender, 'Brace') && !defender.activatedThisRound
}

/** The odds of a block with given totals: the Tackle's chance, and whether a Shove is offered. */
/** `shove`: what a Shove would do (100%, no push or N/A), for the prompt's Shove button. */
export type BlockOdds = { attack: number; defence: number; tackle: RollPreview; canShove: boolean; shove: ShoveOdds }

/**
 * The odds of blocking `targetId` with the active player, before the block is
 * declared (#180), or null if he can't block him. `braced` is the same after
 * the defender Braces, when he still can. Declaring rolls nothing, so the
 * engine's roll preview (which the computer's search reads) stays empty.
 */
export function previewBlock(state: GameState, targetId: string): (BlockOdds & { braced: BlockOdds | null }) | null {
  const attacker = blocker(state)
  const defender = state.players[targetId]
  if (!attacker || !defender || !targets(state, attacker).includes(defender)) return null
  const data = blockData(state, attacker, defender)
  const odds = (defence: number, braced = false): BlockOdds => ({
    attack: data.attack,
    defence,
    tackle: tacklePreview(state, data.attack, defence, { ...data, braced }),
    canShove: !state.config.blocking.marginTackle && !(state.config.blocking.shoveNeedsEqualStrength === true && data.attack < defence),
    shove: state.config.blocking.marginTackle ? 'N/A' : shoveOdds(state, { ...data, defence }),
  })
  return { ...odds(data.defence), braced: canBrace(defender) ? odds(data.defence + 1, true) : null }
}

/** Ask the attacker for Shove or Tackle, with the totals after any Brace. */
function askShoveOrTackle(ctx: RuleContext, data: BlockData): void {
  const { attack, defence } = data
  const chance = Math.round(tacklePreview(ctx.state, attack, defence, data).chance * 100)
  // v37 (#325): no choice, one button that rolls; its chance is the defender knocked down.
  const margin = ctx.state.config.blocking.marginTackle === true
  const tackleChoice = { id: 'tackle', label: margin ? `Block (${chance}% down)` : `Tackle (${chance}%)` }
  // v11: no Shove for a weaker attacker, only the Tackle.
  const noShove = ctx.state.config.blocking.shoveNeedsEqualStrength === true && attack < defence
  ctx.ask({
    kind: 'blocking.shoveOrTackle',
    team: ctx.state.players[data.attackerId]!.team,
    // The buttons say the rest: no Shove button when too weak (#189).
    prompt: `${data.braced ? 'Braced' : 'Block'}: ST ${attack} against ${defence}`,
    choices: noShove || margin ? [tackleChoice] : [{ id: 'shove', label: shoveLabel(ctx.state, data) }, tackleChoice],
    data,
  })
}

/**
 * Both down after a missed Tackle (v12): both players are Knocked Down where
 * they stand, and the attacker's activation ends as a failure. The player
 * with the ball, if either, falls last, so the ball's bounce ends the chain.
 */
function bothDown(ctx: RuleContext, block: BlockData): void {
  const carrierIsAttacker = ctx.state.ball.carrier === block.attackerId
  const [first, last] = carrierIsAttacker ? [block.defenderId, block.attackerId] : [block.attackerId, block.defenderId]
  // Only the defender's fall is the attacker's doing, for Crushing Blow (v22).
  const by = (id: string) => (id === block.defenderId ? ctx.state.players[block.attackerId]! : null)
  knockDown(ctx, first, { kind: 'none' }, by(first))
  knockDown(ctx, last, { kind: 'endActivation', failed: true }, by(last))
}

/** A missed Tackle where nothing happens: a Block is over, a Blitzer may keep moving; a Frenzied attacker blocks again (#213). */
function missedNothing(ctx: RuleContext, block: BlockData): void {
  if (frenzyAgain(ctx.state, block)) return secondBlock(ctx, block)
  if (ctx.state.activation!.action === 'blitz') {
    ctx.state.activation!.stopped = false
    return
  }
  endActivation(ctx, { failed: false })
}

/** Carry out the Shove or Tackle chosen (or, for a Frenzy's second block, repeated). */
function chooseBlock(ctx: RuleContext, chosen: BlockData, tackle: boolean): void {
  const block: BlockData = { ...chosen, choice: tackle ? 'tackle' : 'shove' }
  ctx.emit({ type: 'blockChosen', attackerId: block.attackerId, choice: block.choice! })

  if (!tackle) {
    if (block.attack >= block.defence) return startPush(ctx, block, false)
    // Too weak: nothing happens. That isn't a success, so even a Blitz is over.
    return endActivation(ctx, { failed: false })
  }

  if (ctx.state.config.blocking.opposedTackle) return rollOpposed(ctx, block, true)
  const { target, modifiers } = tacklePreview(ctx.state, block.attack, block.defence, block)
  const event = ctx.test('Tackle', target, modifiers, block.attackerId)
  if (event.success) return startPush(ctx, block, true)
  const team = ctx.state.players[block.attackerId]!.team
  if (!offerReroll(ctx, { kind: 'blocking.tackle', team, failed: event, data: block })) {
    tackleFailed(ctx, block, event.natural)
  }
}

export const blocking: RuleModule = {
  name: 'blocking',

  options(state) {
    const attacker = blocker(state)
    if (!attacker) return []
    return targets(state, attacker).map((p): CommandOption => ({ command: { type: 'block', targetId: p.id }, available: true }))
  },

  commands: {
    block(ctx, { targetId }) {
      const { state } = ctx
      const activation = state.activation!
      const attacker = state.players[activation.playerId]!
      const defender = state.players[targetId]!
      if (activation.action === 'blitz') {
        activation.maUsed += state.config.blocking.blitzBlockCost
        if (state.config.blocking.blitzBlockWinds) windIfSprinted(ctx, attacker)
      }
      activation.blocked = true

      const data = blockData(state, attacker, defender)
      const { attack, defence } = data
      ctx.emit({ type: 'blockDeclared', attackerId: attacker.id, defenderId: defender.id, attack, defence })
      // Dump-Off (#225) is asked first, then Brace.
      if (!offerDumpOff(ctx, data, null)) offerBraceOrChoose(ctx, data)
    },
  },

  decisions: {
    [DUMP_OFF](ctx, pending, choice) {
      const data = pending.data as DumpOffData
      if (choice.id === 'keep') return blockGoesOn(ctx, data)
      const thrower = ctx.state.players[data.block.defenderId]!
      ctx.emit({ type: 'dumpedOff', playerId: thrower.id, toId: choice.id })
      dumpOff(ctx, thrower.id, choice.hex!, { kind: 'continue', rule: AFTER_DUMP_OFF, data })
    },

    'blocking.brace'(ctx, pending, choice) {
      const block = { ...(pending.data as BlockData) }
      if (choice.id === 'brace') {
        ctx.state.players[block.defenderId]!.activatedThisRound = true
        block.defence += 1
        block.braced = true
        ctx.emit({ type: 'braced', playerId: block.defenderId })
      }
      askShoveOrTackle(ctx, block)
    },

    'blocking.missChoice'(ctx, pending, choice) {
      const block = pending.data as BlockData
      const both = choice.id === 'bothDown'
      ctx.emit({ type: 'tackleMissChosen', team: pending.team, choice: both ? 'bothDown' : 'nothing' })
      if (both) bothDown(ctx, block)
      else missedNothing(ctx, block)
    },

    'blocking.shoveOrTackle'(ctx, pending, choice) {
      chooseBlock(ctx, pending.data as BlockData, choice.id === 'tackle')
    },

    'blocking.tackle'(ctx, pending, choice) {
      if (ctx.state.config.blocking.opposedTackle) {
        // The opposed Tackle (v33): the re-roll rolls both sides again.
        const { failed, data } = pending.data as { failed: RolledEvent; data: Json }
        const block = data as BlockData
        if (choice.id === 'reroll') {
          spendReroll(ctx, pending.team)
          return rollOpposed(ctx, block, false)
        }
        if (ctx.state.config.blocking.marginTackle) return marginResult(ctx, block, failed.opposed!)
        return tackleFailed(ctx, block, failed.opposed?.outcome === 'attackerDown' ? 1 : 0)
      }
      const { event, data } = resolveReroll(ctx, pending, choice)
      const block = data as BlockData
      if (event.success) startPush(ctx, block, true)
      else tackleFailed(ctx, block, event.natural)
    },

    'blocking.push'(ctx, pending, choice) {
      const job = pending.data as PushJob
      choosePush(ctx.state, job, choice)
      continuePush(ctx, job)
    },

    'blocking.followUp'(ctx, pending, choice) {
      const { block, job } = pending.data as FollowUpData
      if (choice.id === 'follow') followUp(ctx, ctx.state.players[block.attackerId]!, choice.hex!)
      if (job) return resolveAftermath(ctx, job, afterBlockFollowUp(ctx.state, job))
      afterBlock(ctx)
    },
  },

  // Declaring a block rolls nothing; the Tackle odds belong to the Tackle choice.
  preview(state, command) {
    // A Dump-Off's quick pass: its throw, unless someone may intercept it first.
    if (command.type === 'decide' && state.pending?.kind === DUMP_OFF && command.choice !== 'keep') {
      const thrower = state.players[(state.pending.data as DumpOffData).block.defenderId]!
      const target = state.pending.choices.find((c) => c.id === command.choice)?.hex
      return target ? passPreview(state, thrower, target) : null
    }
    // The opposed Tackle's re-roll (v33), for the computer's search.
    if (command.type === 'decide' && command.choice === 'reroll' && state.pending?.kind === 'blocking.tackle' && state.config.blocking.opposedTackle) {
      const block = (state.pending.data as { data: BlockData }).data
      return tacklePreview(state, block.attack, block.defence, block)
    }
    if (command.type === 'decide' && command.choice === 'tackle' && state.pending?.kind === 'blocking.shoveOrTackle') {
      const block = state.pending.data as BlockData
      return tacklePreview(state, block.attack, block.defence, block)
    }
    return null
  },
}
