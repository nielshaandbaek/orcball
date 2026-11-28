import { type GameEvent, type GameState, type Hex, type TeamId } from '@orcball/engine'

// Dice (#307): each D10 a command rolls tumbles by the player it's for, in his
// team's colour (art/dice: red for home, blue for away), then the face rolled
// shows under him in white. Tests are the rolling player's; armour and injury
// rolls the player hit's. Several rolls in one command show one after another.

/** One die to show: whose, the face rolled, and where he is. */
export type DieRoll = { playerId: string; team: TeamId; face: number; hex: Hex }

/** Frames in a sheet: a row of square frames. Only the first DIE_FRAMES play, while it's still tumbling (the rest settle on a 7). */
export const DIE_SHEET_FRAMES = 10
export const DIE_FRAMES = 5
export const DIE_FRAME_MS = 90
/** The tumble, then the die fades as the face rolled shows. */
export const DIE_TUMBLE_MS = DIE_FRAMES * DIE_FRAME_MS
export const DIE_FADE_MS = 250
/** How long the face rolled shows under the player, fading at the end. */
export const DIE_FACE_MS = 1_400
/** Between one roll of a command and the next. */
export const DIE_STEP_MS = 600

/** The dice a command rolled, in order. */
export function diceOf(before: GameState, events: readonly GameEvent[], after: GameState): DieRoll[] {
  const dice: DieRoll[] = []
  const add = (playerId: string | undefined, face: number) => {
    if (!playerId) return
    const player = after.players[playerId] ?? before.players[playerId]
    const hex = after.players[playerId]?.hex ?? before.players[playerId]?.hex ?? null
    if (player && hex) dice.push({ playerId, team: player.team, face, hex })
  }
  for (const e of events) {
    if (e.type === 'rolled') add(e.playerId, e.natural)
    // The armour die, and the injury die if the armour broke.
    if (e.type === 'armourRolled') {
      add(e.playerId, e.red)
      if (e.broken) add(e.playerId, e.white)
    }
    if (e.type === 'injuryRolled') add(e.playerId, e.white)
  }
  return dice
}
