import { type GameEvent, type GameState, type TeamId } from '@orcball/engine'

// Dice (#307): each D10 a command rolls tumbles, large, in the middle of the
// rolling team's half, in its colour (art/dice: red for home, blue for away).
// The face rolled then shows on top of it as the die fades, and fades itself
// 1.5 s later. Tests are the rolling player's team's; armour and injury rolls
// the player hit's. Several rolls in one command follow one another, each
// replacing that team's die before.

/**
 * One die to show: whose roll, his team, and the face rolled (the kept one
 * when he rolls several). `together`: it rolls at the same time as the die
 * before, as the defender's does in an opposed Tackle (v33), one in each half.
 */
export type DieRoll = { playerId: string; team: TeamId; face: number; together?: true }

/** Frames in a sheet: a row of square frames. Only the first DIE_FRAMES play, while it's still tumbling (the rest settle on a 7). */
export const DIE_SHEET_FRAMES = 10
export const DIE_FRAMES = 5
export const DIE_FRAME_MS = 90
/** The tumble, then the die fades as the face rolled shows on top of it. */
export const DIE_TUMBLE_MS = DIE_FRAMES * DIE_FRAME_MS
export const DIE_FADE_MS = 300
/** The face rolled shows this long, then fades over DIE_FACE_FADE_MS. */
export const DIE_FACE_MS = 1_500
export const DIE_FACE_FADE_MS = 400
/** Between one roll of a command and the next: its face has shown for a moment before the next die replaces it. */
export const DIE_STEP_MS = DIE_TUMBLE_MS + 500

/** When each die starts, after the command: one after another, but a die rolled together with the one before starts with it. */
export function diceStarts(dice: readonly DieRoll[]): number[] {
  let step = -1
  return dice.map((d) => (d.together && step >= 0 ? step : ++step) * DIE_STEP_MS)
}

/** How long after a command its last face rolled is on show, which the computer waits for before its next command. */
export function diceShownMs(dice: readonly DieRoll[]): number {
  return dice.length === 0 ? 0 : Math.max(...diceStarts(dice)) + DIE_TUMBLE_MS + 200
}

/** The dice a command rolled, in order. */
export function diceOf(before: GameState, events: readonly GameEvent[], after: GameState): DieRoll[] {
  const dice: DieRoll[] = []
  const add = (playerId: string | undefined, face: number, together = false) => {
    if (!playerId) return
    const player = after.players[playerId] ?? before.players[playerId]
    if (player) dice.push({ playerId, team: player.team, face, ...(together ? { together: true as const } : {}) })
  }
  for (const e of events) {
    // The opposed Tackle (v33): the attacker's die in his half and the defender's in his, at once, each the face kept.
    if (e.type === 'rolled' && e.opposed) {
      add(e.playerId, Math.max(...e.opposed.attacker))
      add(e.opposed.defenderId, Math.max(...e.opposed.defender), true)
    } else if (e.type === 'rolled') add(e.playerId, e.natural)
    // The armour die, and the injury die if the armour broke.
    if (e.type === 'armourRolled') {
      add(e.playerId, e.red)
      if (e.broken) add(e.playerId, e.white)
    }
    if (e.type === 'injuryRolled') add(e.playerId, e.white)
  }
  return dice
}
