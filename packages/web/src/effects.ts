import { type Command, type GameEvent, type GameState, type Hex, hexEquals, type InjuryResult, onPitch } from '@orcball/engine'

// Event icons (art/icons/events): a symbol shown over a player for a moment
// when something happens to him: POW! over a tackled defender, a skull over an
// attacker who rolled a natural 1, and so on. Worked out from one command:
// the state before it, its events and the state after, since the events alone
// don't always say who was acting (a Tackle's knock-down comes a decision or
// two after the Tackle itself). When the armour breaks, the injury (Stunned,
// Out or Casualty) shows in place of the knock-down (#147).

export type EventIcon = 'sent-off' | 'pow' | 'skull' | 'both-down' | 'fumble' | 'shove' | 'stumble' | 'stunned' | 'knocked-out' | 'injured'
/**
 * `hex` is where it happened: a player hurt badly enough leaves the pitch in
 * the same command. Then `leaving` is where he was shown before it, where the
 * board keeps him until his fall and icon are over (#303). `crowd`: he left
 * into the crowd, so no stretcher comes for him (#317).
 */
export type EventIconAt = { playerId: string; icon: EventIcon; hex: Hex; leaving?: Hex; crowd?: true }

/** How long an event icon shows. */
export const EVENT_ICON_MS = 1_500

/** Where a player has more than one, the one that shows. */
const PRIORITY: readonly EventIcon[] = ['sent-off', 'injured', 'knocked-out', 'stunned', 'both-down', 'skull', 'pow', 'stumble', 'fumble', 'shove']

/** What the engine keeps in a follow-up decision: the pushes, `to` null for the crowd. */
type FollowUpData = { job: { moves: { playerId: string; from: Hex; to: Hex | null }[] } | null }

/** The icon for each injury result (art/icons/events). */
const INJURY_ICON: Record<InjuryResult, EventIcon> = { stunned: 'stunned', out: 'knocked-out', casualty: 'injured' }

/** A failed roll that waits on a Momentum re-roll hasn't failed yet. */
function rerollOffered(after: GameState): boolean {
  return (after.pending?.data as { failed?: unknown } | null | undefined)?.failed !== undefined
}

export function eventIconsOf(before: GameState, command: Command, events: readonly GameEvent[], after: GameState): EventIconAt[] {
  const found = new Map<string, EventIcon>()
  const add = (playerId: string, icon: EventIcon) => {
    const now = found.get(playerId)
    if (!now || PRIORITY.indexOf(icon) < PRIORITY.indexOf(now)) found.set(playerId, icon)
  }
  const actor = before.activation?.playerId ?? null
  const rolled = (test: string) => events.filter((e): e is Extract<GameEvent, { type: 'rolled' }> => e.type === 'rolled' && e.test === test)
  // A Tackle rolled now, or (#140) one rolled earlier whose Momentum re-roll the coach just turned down.
  const declined =
    command.type === 'decide' && command.choice !== 'reroll' && before.pending?.kind === 'blocking.tackle'
      ? (before.pending.data as { failed?: { natural: number; opposed?: { outcome: string } } }).failed
      : undefined
  // Both down: chosen by the defending coach, or (v37, #325) the margin's result, now or after a declined re-roll.
  const marginOutcome = (rolled('Tackle').find((e) => e.opposed)?.opposed?.outcome ?? declined?.opposed?.outcome) as string | undefined
  const bothDown = events.some((e) => e.type === 'tackleMissChosen' && e.choice === 'bothDown') || (marginOutcome === 'bothDown' && events.some((e) => e.type === 'knockedDown'))
  const naturalOne = rolled('Tackle').some((e) => e.natural === 1) || declined?.natural === 1

  events.forEach((e, i) => {
    if (e.type === 'knockedDown') {
      if (bothDown) add(e.playerId, 'both-down')
      else if (e.playerId !== actor) add(e.playerId, 'pow')
      else add(e.playerId, naturalOne ? 'skull' : 'stumble')
    }
    if (e.type === 'injured') add(e.playerId, INJURY_ICON[e.result])
    // Pushed into the crowd and only Stunned: the engine sends him to the reserves instead.
    if (e.type === 'toReserves') add(e.playerId, 'stunned')
    if (e.type === 'fumbled') add(e.playerId, 'fumble')
    // Sent off: no icon is drawn (none in art), but he stays where he stood, slumped, until he fades (see sprites.ts).
    if (e.type === 'ejected') add(e.playerId, 'sent-off')
    if (e.type === 'rolled' && !e.success && !rerollOffered(after)) {
      // A dropped ball bounces from the catcher's hex; a pick-up is the mover's.
      if (e.test === 'Catch') {
        const bounce = events.slice(i + 1).find((b) => b.type === 'ballMoved')
        const catcher = bounce?.type === 'ballMoved' ? Object.values(after.players).find((p) => p.hex && hexEquals(p.hex, bounce.from)) : undefined
        if (catcher) add(catcher.id, 'fumble')
      }
      if (e.test === 'Pick-up' && actor) add(actor, 'fumble')
    }
  })

  // A Shove that moves the defender: he's pushed now, or the attacker picks where next.
  if (command.type === 'decide' && command.choice === 'shove' && before.pending?.kind === 'blocking.shoveOrTackle') {
    const pushes = events.some((e) => e.type === 'pushed') || after.pending?.kind === 'blocking.push'
    if (pushes) add((before.pending.data as { defenderId: string }).defenderId, 'shove')
  }
  // v37 (#325): a Shove the roll's margin gave.
  if (marginOutcome === 'shove' && (events.some((e) => e.type === 'pushed') || after.pending?.kind === 'blocking.push')) {
    const roll = rolled('Tackle').find((e) => e.opposed)
    const defenderId = roll?.opposed?.defenderId
    if (defenderId) add(defenderId, 'shove')
  }
  // A player pushed into the crowd waits just off the pitch until the follow-up is
  // decided, and is hurt after it: his icon goes on the edge hex he was pushed from.
  const waiting = before.pending?.kind === 'blocking.followUp' ? (before.pending.data as FollowUpData).job?.moves : undefined
  const crowdEdge = (playerId: string): Hex | null => {
    const pushed = events.findLast((e) => e.type === 'pushed' && e.playerId === playerId && e.to === null)
    if (pushed?.type === 'pushed') return pushed.from
    return waiting?.find((m) => m.playerId === playerId && m.to === null)?.from ?? null
  }
  // The crowd edge, else where he is now, else where the command last pushed him, else where he was.
  const hexOf = (playerId: string): Hex | null => {
    const pushed = events.findLast((e) => e.type === 'pushed' && e.playerId === playerId && e.to !== null)
    return (
      crowdEdge(playerId) ?? after.players[playerId]?.hex ?? (pushed?.type === 'pushed' ? pushed.to : null) ?? before.players[playerId]?.hex ?? null
    )
  }
  return [...found].flatMap(([playerId, icon]) => {
    const hex = hexOf(playerId)
    // Where he lay; one waiting in the crowd, just off the pitch where he was shown.
    const was = before.players[playerId]?.hex ?? null
    const leaving = after.players[playerId]?.hex === null ? (was && !onPitch(was) ? was : hex) : null
    const crowd = leaving !== null && ((was !== null && !onPitch(was)) || crowdEdge(playerId) !== null)
    return hex ? [{ playerId, icon, hex, ...(leaving ? { leaving } : {}), ...(crowd ? { crowd: true as const } : {}) }] : []
  })
}
