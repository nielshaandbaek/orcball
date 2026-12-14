import { describe, expect, it } from 'vitest'
import { rulesV31 } from '../config'
import { createEngine } from '../engine'
import { fromColRow, type Hex } from '../hex'
import { createMatch } from '../match'
import type { Command, GameState } from '../state'
import { RULE_MODULES } from '.'
import { run, scene } from './test-helpers'

// Two fixed drives of up to 6 rounds, one on offence for each team (#194).
// The home team receives first, with no coin toss; any touchdown ends the
// half; 2 Momentum per drive.

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })
const { orcs, elves } = rulesV31.rosters as Record<'orcs' | 'elves', (typeof rulesV31.rosters)[string]>

// Home (Orcs) scores in the right end zone, away (Elves) in the left one.
const BLITZER = 'home-blitzer-1'
const ELF = 'away-lineman-1'

const activate = (playerId: string): Command => ({ type: 'activate', playerId, action: 'move' })
const step = (col: number, row: number): Command => ({ type: 'move', to: h(col, row) })

/** The Orc Blitzer carrying the ball two hexes from the end zone in round 2 of a half. */
function nearlyThere(half: number): GameState {
  const state = scene({ [BLITZER]: { col: 16, row: 5 }, [ELF]: { col: 12, row: 9 } })
  state.half = half
  state.round = 2
  state.ball = { hex: h(16, 5), carrier: BLITZER }
  state.teams.home.momentum = 0
  state.teams.away.momentum = 1
  return state
}

const score = (state: GameState) => run(engine, state, activate(BLITZER), step(17, 5), step(18, 5))

describe('the home team receives first (#194)', () => {
  it('needs no coin toss: the away team sets up to kick off', () => {
    for (const seed of [1, 2, 3]) {
      const state = createMatch(rulesV31, [orcs, elves], seed)
      expect(state).toMatchObject({ phase: 'Setup', pending: null, kickingTeam: 'away', openingKicker: 'away', turnOwner: 'away', firstGo: 'home' })
      expect(state.teams.home.momentum).toBe(2)
    }
  })

  it('fields two Elf Dancers and two Linemen (#193)', () => {
    const ids = Object.keys(createMatch(rulesV31, [orcs, elves], 1).players).filter((id) => id.startsWith('away-'))
    expect(ids.filter((id) => id.includes('dancer'))).toEqual(['away-dancer-1', 'away-dancer-2'])
    expect(ids.filter((id) => id.includes('lineman'))).toHaveLength(2)
  })

})

describe('a touchdown ends the drive and the half (#194)', () => {
  it('goes to half time in round 2, and the away team receives the second drive', () => {
    const after = score(nearlyThere(1))
    expect(after.state.teams.home.score).toBe(1)
    expect(after.events.map((e) => e.type)).toContain('halfEnded')
    expect(after.state).toMatchObject({ phase: 'Setup', half: 2, round: 0, kickingTeam: 'home', turnOwner: 'home' })
    // A fresh 2 Momentum each, unused ones lost.
    expect(after.state.teams.home.momentum).toBe(2)
    expect(after.state.teams.away.momentum).toBe(2)
  })

  it('ends the match in the second drive', () => {
    const after = score(nearlyThere(2))
    expect(after.state).toMatchObject({ phase: 'FullTime', winner: 'home' })
  })

})
