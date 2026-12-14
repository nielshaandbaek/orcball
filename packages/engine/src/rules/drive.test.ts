import { describe, expect, it } from 'vitest'

import { createEngine } from '../engine'
import { fromColRow, type Hex, hexKey } from '../hex'
import type { Command, GameEvent, GameState } from '../state'
import { RULE_MODULES } from '.'
import { run, scene } from './test-helpers'

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })

// Home (Orcs) scores in the right end zone (the last hex of each row), away
// (Elves) in the left one.
const BLITZER = 'home-blitzer-1'
const THROWER = 'home-thrower-1'
const ELF = 'away-lineman-1'
const CATCHER = 'away-catcher-1'

const activate = (playerId: string, action: 'move' | 'pass' | 'blitz' = 'move'): Command => ({ type: 'activate', playerId, action })
const step = (col: number, row: number): Command => ({ type: 'move', to: h(col, row) })
const wait: Command = { type: 'wait' }
const types = (events: GameEvent[]) => events.map((e) => e.type)

/** The Orc Blitzer carrying the ball at (16,5), two hexes from the end zone, an Elf far off. */
function nearlyThere(faces: number[] = []): GameState {
  const state = scene({ [BLITZER]: { col: 16, row: 5 }, [ELF]: { col: 12, row: 9 } }, faces)
  state.ball = { hex: h(16, 5), carrier: BLITZER }
  return state
}

describe('touchdowns', () => {
  it('are scored by carrying the ball into the opponent’s end zone', () => {
    const after = run(engine, nearlyThere(), activate(BLITZER), step(17, 5), step(18, 5))
    expect(after.events).toContainEqual({ type: 'touchdown', playerId: BLITZER, team: 'home' })
    expect(after.state.teams.home.score).toBe(1)
  })

  it('end the activation, the round and the half: each half is one drive (#194)', () => {
    const after = run(engine, nearlyThere(), activate(BLITZER), step(17, 5), step(18, 5))
    const tail = types(after.events).slice(types(after.events).indexOf('touchdown'))
    expect(tail.slice(0, 4)).toEqual(['touchdown', 'activationEnded', 'roundEnded', 'halfEnded'])
    expect(after.state).toMatchObject({
      phase: 'Setup',
      round: 0,
      half: 2,
      kickingTeam: 'home',
      turnOwner: 'home',
      activation: null,
      ball: { hex: null, carrier: null },
    })
    expect(Object.values(after.state.players).every((p) => p.hex === null)).toBe(true)
  })

  it("don't count in a team's own end zone", () => {
    const state = scene({ [BLITZER]: { col: 3, row: 5 }, [ELF]: { col: 12, row: 9 } })
    state.ball = { hex: h(3, 5), carrier: BLITZER }
    const after = run(engine, state, activate(BLITZER), step(2, 5), step(1, 5))
    expect(after.state.teams.home.score).toBe(0)
    expect(after.state.phase).toBe('Activation')
  })

  it('count when the ball is caught in the end zone', () => {
    // The Thrower at (14,5) passes 4 hexes (Short) to the Blitzer at (18,5): 8 − 1 is accurate.
    const state = scene({ [THROWER]: { col: 14, row: 5 }, [BLITZER]: { col: 18, row: 5 }, [ELF]: { col: 12, row: 9 } }, [8])
    state.ball = { hex: h(14, 5), carrier: THROWER }
    const after = run(engine, state, activate(THROWER, 'pass'), { type: 'pass', target: h(18, 5) })
    expect(after.events).toContainEqual({ type: 'touchdown', playerId: BLITZER, team: 'home' })
  })

  it("count on the other team's go, e.g. when a carrier is pushed in", () => {
    // On away's go, an Elf shoves the Orc carrier from (17,5) into (18,5).
    const state = scene({ [BLITZER]: { col: 17, row: 5 }, [ELF]: { col: 16, row: 5 }, [CATCHER]: { col: 17, row: 6 } })
    state.ball = { hex: h(17, 5), carrier: BLITZER }
    state.turnOwner = 'away'
    const asked = run(engine, state, { type: 'activate', playerId: ELF, action: 'block' }, { type: 'block', targetId: BLITZER }, { type: 'decide', choice: 'shove' }).state
    const pushed = run(engine, asked, { type: 'decide', choice: hexKey(h(18, 5)) })
    // The follow-up question comes first; the touchdown once it's answered.
    const after = run(engine, pushed.state, { type: 'decide', choice: 'stay' })
    expect(after.events).toContainEqual({ type: 'touchdown', playerId: BLITZER, team: 'home' })
    expect(after.state).toMatchObject({ phase: 'Setup', kickingTeam: 'home' })
  })

  it('need the carrier standing', () => {
    const state = nearlyThere()
    state.players[BLITZER]!.hex = h(18, 5)
    state.players[BLITZER]!.status = 'prone'
    state.ball = { hex: h(18, 5), carrier: BLITZER }
    expect(run(engine, state, wait).state.teams.home.score).toBe(0)
  })

})

describe('a new drive', () => {
  it('brings Out players back, stands up the fallen, and keeps Casualties and ejections out', () => {
    const state = nearlyThere()
    const status = { 'home-black-orc-1': 'out', 'home-black-orc-2': 'casualty', 'away-catcher-2': 'ejected', 'away-wardancer-1': 'stunned' } as const
    for (const [id, s] of Object.entries(status)) state.players[id]!.status = s
    state.players['away-wardancer-1']!.hex = h(12, 3)
    const after = run(engine, state, activate(BLITZER), step(17, 5), step(18, 5)).state
    expect(after.players['home-black-orc-1']!.status).toBe('standing')
    expect(after.players['home-black-orc-2']!.status).toBe('casualty')
    expect(after.players['away-catcher-2']!.status).toBe('ejected')
    expect(after.players['away-wardancer-1']).toMatchObject({ status: 'standing', hex: null })
    // Out players can be set up again; Casualties can't.
    const setups = engine.legalCommands(after).filter((c) => c.type === 'place').map((c) => (c.type === 'place' ? c.playerId : ''))
    expect(setups).toContain('home-black-orc-1')
    expect(setups).not.toContain('home-black-orc-2')
  })
})

describe('half time and full time', () => {
  it('resets Momentum and gives the second-half kick to the team that received first', () => {
    const state = scene({ [BLITZER]: { col: 5, row: 5 }, [ELF]: { col: 12, row: 9 } })
    state.round = 6
    state.teams.home.momentum = 0
    state.teams.away.momentum = 1
    const after = run(engine, state, wait, wait).state
    expect(after).toMatchObject({ phase: 'Setup', half: 2, round: 0, kickingTeam: 'home', turnOwner: 'home' })
    expect(after.teams.home.momentum).toBe(2)
    expect(after.teams.away.momentum).toBe(2)
  })

  it("refills a team's own Momentum, not the rules', when its roster sets one (#278)", () => {
    const state = scene({ [BLITZER]: { col: 5, row: 5 }, [ELF]: { col: 12, row: 9 } })
    state.round = 6
    Object.assign(state.teams.home, { momentum: 0, ownMomentum: 0 })
    Object.assign(state.teams.away, { momentum: 0, ownMomentum: 1 })
    const after = run(engine, state, wait, wait).state
    expect(after).toMatchObject({ phase: 'Setup', half: 2 })
    expect(after.teams.home.momentum).toBe(0)
    expect(after.teams.away.momentum).toBe(1)
  })

  it.each([
    [2, 1, 'home'],
    [0, 1, 'away'],
    [1, 1, 'draw'],
  ] as const)('ends the match after the second half: %i–%i is %s', (home, away, winner) => {
    const state = scene({ [BLITZER]: { col: 5, row: 5 }, [ELF]: { col: 12, row: 9 } })
    state.half = 2
    state.round = 6
    state.teams.home.score = home
    state.teams.away.score = away
    const after = run(engine, state, wait, wait)
    expect(after.state).toMatchObject({ phase: 'FullTime', winner })
    expect(after.events).toContainEqual({ type: 'matchEnded', score: { home, away }, winner })
    expect(engine.legalCommands(after.state)).toEqual([])
  })
})
