import { type RolledEvent, successChance } from '../dice'
import type { RuleContext, RuleModule } from '../engine'
import type { Json } from '../json'
import type { DecisionChoice, GameState, PendingDecision, TeamId } from '../state'
import { atStartOfGo } from './round'

// Momentum (RULES.md §9). Each team gets a few tokens per half, up to v30 at
// most one per round (from v31 no limit, #265). A token buys either a double activation at the start of a go,
// or a re-roll of one of the team's own rolls. Armour, injury and scatter
// rolls can't be re-rolled, so those rules never offer one, and no roll is
// re-rolled more than once.
//
// Re-rolls are pending decisions owned by the rule that rolled: it calls
// offerReroll after a failure and, in its own decision handler, resolveReroll
// to get the final result. That keeps each rule's follow-up in one place.

/** The tokens a team gets for each drive: its roster's own number (#278), or the rules'. */
export function momentumPerDrive(state: GameState, team: TeamId): number {
  return state.teams[team].ownMomentum ?? state.config.momentum.perHalf
}

/** Why the team can't spend Momentum now, or null if it can. */
export function momentumBlocked(state: GameState, team: TeamId): string | null {
  const t = state.teams[team]
  if (t.momentum <= 0) return 'No Momentum left this half'
  if (t.momentumUsedThisRound && state.config.momentum.maxPerRound !== undefined) return 'Momentum already used this round'
  return null
}

function spend(ctx: RuleContext, team: TeamId, use: 'reroll' | 'double'): void {
  const t = ctx.state.teams[team]
  t.momentum--
  t.momentumUsedThisRound = true
  ctx.emit({ type: 'momentumSpent', team, use })
}

/** Spend a token on a re-roll a rule rolls itself (the opposed Tackle, v33). */
export function spendReroll(ctx: RuleContext, team: TeamId): void {
  spend(ctx, team, 'reroll')
}

const REROLL_CHOICES: DecisionChoice[] = [
  { id: 'reroll', label: 'Re-roll (1 Momentum)' },
  { id: 'accept', label: 'Cancel' },
]

/** The natural roll a test needed (#302): a 1 always fails and a 10 always passes, so 2+ at best and 10 at worst. */
export function needed(event: RolledEvent): string {
  const face = event.target - event.modifiers.reduce((sum, m) => sum + m.value, 0)
  return face >= 10 ? '10' : `${Math.max(2, face)}+`
}

type RerollData = { failed: RolledEvent; data: Json }

/** What a failed Tackle comes to (#351), by its outcome. */
const TACKLE_RESULTS: Record<string, string> = {
  nothing: 'nothing happens',
  defenderWins: 'defender chooses',
  bothDown: 'both down',
  attackerDown: 'attacker down',
}

/**
 * A Tackle that didn't succeed, by its outcome (#351), for the re-roll offer
 * and the board's flash: "Tackle missed (push)", since a push is no turnover,
 * else "Tackle failed (both down)" and so on; null for an outcome it doesn't name.
 */
export function tackleOutcomeText(outcome: string): string | null {
  if (outcome === 'shove') return 'Tackle missed (push)'
  const result = TACKLE_RESULTS[outcome]
  return result ? `Tackle failed (${result})` : null
}

/** The re-roll offer's question (#351): "Dodge failed!", or for a Tackle what it stands at, e.g. "Tackle missed (push)!". */
function failedText(failed: RolledEvent): string {
  const tackle = failed.opposed ? tackleOutcomeText(failed.opposed.outcome) : null
  return tackle ? `${tackle}!` : `${failed.test} failed!`
}

/**
 * After a failed roll, offer the team a Momentum re-roll as a pending
 * decision of the calling rule's own `kind`. Returns false when the team
 * can't spend Momentum, in which case the caller goes on with the failure.
 */
export function offerReroll(
  ctx: RuleContext,
  offer: { kind: string; team: TeamId; failed: RolledEvent; data: Json },
): boolean {
  if (offer.failed.success) throw new Error('offerReroll: the roll succeeded')
  if (momentumBlocked(ctx.state, offer.team)) return false
  const payload: RerollData = { failed: offer.failed, data: offer.data }
  ctx.ask({
    kind: offer.kind,
    team: offer.team,
    // What failed, not the dice (#351); a Tackle says what it comes to if he doesn't re-roll.
    prompt: failedText(offer.failed),
    choices: REROLL_CHOICES,
    data: payload,
  })
  return true
}

/**
 * Answer a re-roll offer from offerReroll. Returns the final rolled event (the
 * re-roll, or the original failure if the coach accepted it) and the caller's
 * own data.
 */
export function resolveReroll(
  ctx: RuleContext,
  pending: PendingDecision,
  choice: DecisionChoice,
): { event: RolledEvent; data: Json } {
  const { failed, data } = pending.data as RerollData
  if (choice.id !== 'reroll') return { event: failed, data }
  spend(ctx, pending.team, 'reroll')
  return { event: ctx.test(failed.test, failed.target, failed.modifiers, failed.playerId!), data }
}

export const momentum: RuleModule = {
  name: 'momentum',

  options(state) {
    if (!atStartOfGo(state)) return []
    const team = state.turnOwner
    const command = { type: 'spendMomentum', use: 'double' } as const
    if (state.doubleActivation?.team === team) {
      return [{ command, available: false, reason: 'You already have a double activation' }]
    }
    const blocked = momentumBlocked(state, team)
    return [blocked ? { command, available: false, reason: blocked } : { command, available: true }]
  },

  // A re-roll is the same test again, so its odds are the original's.
  preview(state, command) {
    if (command.type !== 'decide' || command.choice !== 'reroll') return null
    const failed = (state.pending?.data as Partial<RerollData> | null)?.failed
    if (!failed) return null
    return { test: `${failed.test} re-roll`, target: failed.target, modifiers: failed.modifiers, chance: successChance(failed.target, failed.modifiers) }
  },

  commands: {
    spendMomentum(ctx) {
      const team = ctx.state.turnOwner
      spend(ctx, team, 'double')
      ctx.state.doubleActivation = { team, left: 2 }
      ctx.emit({ type: 'doubleActivationGained', team, source: 'momentum' })
    },
  },
}
