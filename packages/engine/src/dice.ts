import { rollDie, type RngState } from './rng'

// Dice rules (RULES.md §1): every test is a D10 plus modifiers, succeeding if
// the total reaches the target. A natural 1 always fails and a natural 10
// always succeeds, so every test sits between 10% and 90%. Direction and
// distance rolls stay on a D6.

/**
 * How an opposed Tackle came out. Up to v36: success, the defender wins (his
 * coach chooses), or the attacker down. With blocking.marginTackle (v37, #325)
 * also a Shove, nothing happens, and both down (two natural 1s); the defender
 * wins when he beats the attacker by 2 or more.
 */
export type OpposedOutcome = 'success' | 'defenderWins' | 'attackerDown' | 'shove' | 'nothing' | 'bothDown'

export type Modifier = { name: string; value: number }

export type RolledEvent = {
  type: 'rolled'
  test: string
  target: number
  modifiers: Modifier[]
  natural: number
  success: boolean
  /** Whose roll it is (#307), so the board can show the die by him; absent in events from before. */
  playerId?: string
  /**
   * An opposed Tackle (v33, #297): `natural` is the attacker's kept die and
   * `target` the defender's total; the faces are each side's dice, and
   * `defenderId` whose the defender's are.
   */
  opposed?: { attacker: number[]; defender: number[]; outcome: OpposedOutcome; defenderId?: string }
}

export function rollD10(rng: RngState): { value: number; rng: RngState } {
  return rollDie(rng, 10)
}

export function rollD6(rng: RngState): { value: number; rng: RngState } {
  return rollDie(rng, 6)
}

export function modifierTotal(modifiers: readonly Modifier[]): number {
  return modifiers.reduce((sum, m) => sum + m.value, 0)
}

/** Whether a D10 face passes a test, given the modifier total. */
export function succeeds(natural: number, target: number, total: number): boolean {
  if (natural === 1) return false
  if (natural === 10) return true
  return natural + total >= target
}

/** Roll a D10 test. Every test in the rules goes through here. */
export function resolveTest(
  rng: RngState,
  test: string,
  target: number,
  modifiers: readonly Modifier[],
  playerId?: string,
): { event: RolledEvent; rng: RngState } {
  const roll = rollD10(rng)
  const success = succeeds(roll.value, target, modifierTotal(modifiers))
  return {
    event: { type: 'rolled', test, target, modifiers: [...modifiers], natural: roll.value, success, ...(playerId ? { playerId } : {}) },
    rng: roll.rng,
  }
}

/** Exact chance a test succeeds, from 0.1 to 0.9, for the roll preview. */
export function successChance(target: number, modifiers: readonly Modifier[]): number {
  const total = modifierTotal(modifiers)
  let wins = 0
  for (let natural = 1; natural <= 10; natural++) if (succeeds(natural, target, total)) wins++
  return wins / 10
}
