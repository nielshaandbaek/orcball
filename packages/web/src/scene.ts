import type { Command, GameEvent, GameState } from '@orcball/engine'
import { ONCE_MS, RUNNING_MS } from './sprites'

// A block staged as one scene (#336). While a block's dice and decisions are
// being settled (the roll, a re-roll, the push, the follow-up), the board
// keeps the players where they stood before it, in their poses then. Once
// nothing about the block is left to decide, it plays in order: the attacker
// blocks, then whoever is pushed stumbles back (and falls, if knocked down),
// then the attacker follows up. The armour and injury dice, the event icons
// and the bouncing ball come once that is over. A Frenzy's second block plays
// after the first.

/** One command sent during a block: the position before and after it, and its events. */
export type SceneStep = { before: GameState; command: Command; events: readonly GameEvent[]; after: GameState }

/**
 * One beat of the scene: events to animate as one, at `at` milliseconds
 * after the scene starts, with the players where `after` has them. `before`
 * is the position the events were rolled in, for the cues (who faces whom).
 */
export type Beat = { at: number; before: GameState; events: readonly GameEvent[]; after: GameState }

/** Whether the block is still open after a command: one of its decisions (or a re-roll of its roll) waits. */
export function blockOpen(after: GameState): boolean {
  const kind = after.pending?.kind ?? ''
  return kind.startsWith('blocking.') || kind === 'gamble.reroll'
}

/** The events that wait until the block has played: the armour and injury dice (#336). */
const AFTER_THE_FALL: ReadonlySet<GameEvent['type']> = new Set(['armourRolled', 'injuryRolled'])

/** A command's events split into those shown at once (the block's own roll) and those that wait for the scene. */
export function splitEvents(events: readonly GameEvent[]): { now: GameEvent[]; later: GameEvent[] } {
  return { now: events.filter((e) => !AFTER_THE_FALL.has(e.type)), later: events.filter((e) => AFTER_THE_FALL.has(e.type)) }
}

/**
 * The scene's beats, in order. A step whose block is chosen splits there: the
 * swing first, with everyone still where they stood, and what it does
 * (pushes, falls) once the swing is over. A push takes a stumble's time
 * before what comes next (the follow-up). Steps with nothing to animate (a
 * Brace, a re-roll asked for) take no time.
 */
export function beats(steps: readonly SceneStep[]): Beat[] {
  const out: Beat[] = []
  let at = 0
  const add = (before: GameState, events: readonly GameEvent[], after: GameState) => {
    if (events.length === 0) return
    out.push({ at, before, events, after })
    if (events.some((e) => e.type === 'pushed')) at += ONCE_MS
  }
  for (const step of steps) {
    const swing = step.events.findIndex((e) => e.type === 'blockChosen')
    if (swing < 0) {
      add(step.before, step.events, step.after)
      continue
    }
    // A Frenzy's second block comes in the step that follows up after the first: the follow-up runs first.
    const lead = step.events.slice(0, swing)
    if (lead.some((e) => e.type === 'followedUp')) {
      add(step.before, lead, step.after)
      at += RUNNING_MS
      add(step.before, step.events.slice(swing, swing + 1), step.after)
    } else add(step.before, step.events.slice(0, swing + 1), step.before)
    at += ONCE_MS
    add(step.before, step.events.slice(swing + 1), step.after)
  }
  return out
}
