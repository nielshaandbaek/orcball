import { apply, availableCommands, createMatch, type GameState, rulesV40, toColRow } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import { choicesFor, formationCommands, rosterOf, type SavedFormation, sideOf, slotsOf } from './formations'

/** A v40 match, Orcs against Elves, at the Elves' (the kicking team's) setup. */
function setup(): GameState {
  return createMatch(rulesV40, [rulesV40.rosters.orcs!, rulesV40.rosters.elves!], 1)
}

/** Send the commands the engine allows by then, as the store does; how many were placed. */
function play(state: GameState, commands: ReturnType<typeof formationCommands>): { state: GameState; placed: number } {
  let placed = 0
  for (const command of commands) {
    try {
      state = apply(state, command).state
      if (command.type === 'place') placed++
    } catch {
      // Not allowed by then: skipped.
    }
  }
  return { state, placed }
}

describe('formations (#360)', () => {
  it('a team setting up is a roster on one side of the kick-off', () => {
    const state = setup()
    expect(state.turnOwner).toBe('away')
    expect(rosterOf(state, 'away')).toBe('elves')
    expect(sideOf(state, 'away')).toBe('kick')
    expect(sideOf(state, 'home')).toBe('receive')
  })

  it('a setup saved and used again puts the players back where they stood, on the away side too', () => {
    const state = setup()
    const placed = play(state, formationCommands(state, 'away', choicesFor([], 'elves', 'kick')[0]!.slots)).state
    const slots = slotsOf(placed, 'away')
    expect(slots.length).toBeGreaterThan(0)
    // Laid out for the home side: the left half.
    expect(slots.every((s) => s.col <= 14)).toBe(true)
    const again = play(placed, formationCommands(placed, 'away', slots))
    const where = (s: GameState) =>
      Object.values(s.players)
        .filter((p) => p.team === 'away' && p.hex)
        .map((p) => `${p.position}@${toColRow(p.hex!).col},${toColRow(p.hex!).row}`)
        .sort()
    expect(again.placed).toBe(slots.length)
    expect(where(again.state)).toEqual(where(placed))
  })

  it('a slot whose position has no one left is skipped', () => {
    const state = setup()
    const slots = [
      { position: 'lineman', col: 10, row: 5 },
      { position: 'no-such-position', col: 10, row: 7 },
    ]
    const commands = formationCommands(state, 'away', slots)
    expect(commands.filter((c) => c.type === 'place')).toHaveLength(1)
  })

  it("lists the coach's own for the roster and side first, then the computer's as presets", () => {
    const own: SavedFormation[] = [
      { id: 'a', name: 'Mine', roster: 'elves', side: 'kick', slots: [] },
      { id: 'b', name: 'Other side', roster: 'elves', side: 'receive', slots: [] },
      { id: 'c', name: 'Other team', roster: 'orcs', side: 'kick', slots: [] },
    ]
    const list = choicesFor(own, 'elves', 'kick')
    expect(list[0]).toMatchObject({ name: 'Mine', preset: false })
    expect(list.slice(1).length).toBeGreaterThan(0)
    expect(list.slice(1).every((c) => c.preset)).toBe(true)
    expect(choicesFor(own, null, 'kick')).toEqual([])
  })

  it('everyone on the pitch goes back to the bench first', () => {
    const state = setup()
    const place = availableCommands(state).find((o) => o.available && o.command.type === 'place')!.command
    const placed = apply(state, place).state
    expect(formationCommands(placed, 'away', [])).toEqual([{ type: 'unplace', playerId: (place as { playerId: string }).playerId }])
  })
})
