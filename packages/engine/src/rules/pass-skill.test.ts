import { describe, expect, it } from 'vitest'
import { createEngine } from '../engine'
import { fromColRow, type Hex } from '../hex'
import type { Command, GameState, TeamId } from '../state'
import { RULE_MODULES } from '.'
import { type Placement, run, scene } from './test-helpers'

// The Pass skill: +1 on pass rolls (#100).

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })

const THROWER = 'home-thrower-1' // AG 6+, Pass
const BLITZER = 'home-blitzer-1'
const ELF = 'away-lineman-1'

/** A scene with Pass for the Orc Thrower (unless `pass` is false); no Momentum, so misses aren't re-rolled. */
function v17(placements: Record<string, Placement>, faces: number[] = [], { pass = true, turn = 'home' as TeamId } = {}): GameState {
  const state = scene(placements, faces)
  if (pass) state.players[THROWER]!.skills = ['Pass']
  state.teams.home.momentum = 0
  state.teams.away.momentum = 0
  state.turnOwner = turn
  state.firstGo = turn
  return state
}

/** The Orc Thrower at (3,5) with the ball, activated to pass; the Blitzer at (8,5), a Short pass (−1) away. */
function passing(faces: number[] = [], pass = true): GameState {
  const state = v17({ [THROWER]: { col: 3, row: 5 }, [BLITZER]: { col: 8, row: 5 } }, faces, { pass })
  state.ball = { hex: h(3, 5), carrier: THROWER }
  return run(engine, state, { type: 'activate', playerId: THROWER, action: 'pass' }).state
}
const pass: Command = { type: 'pass', target: h(8, 5) }

describe('Pass (#100)', () => {
  it('is +1 on a pass roll, shown in the preview', () => {
    expect(engine.previewRoll(passing(), pass)).toMatchObject({
      test: 'Pass',
      target: 6,
      modifiers: [
        { name: 'Short', value: -1 },
        { name: 'Pass', value: 1 },
      ],
      chance: 0.5,
    })
    // A 6 is accurate: AG 6+ with −1 +1.
    const after = run(engine, passing([6]), pass)
    expect(after.events.find((e) => e.type === 'rolled')).toMatchObject({ test: 'Pass', natural: 6, success: true })
  })

  it('counts against a fumble too: a natural 2 at −1 +1 is inaccurate, not a fumble', () => {
    const after = run(engine, passing([2, 1, 1, 1, 1, 1]), pass)
    expect(after.events.some((e) => e.type === 'fumbled')).toBe(false)
    // Without Pass the same roll is 2 − 1 = 1: a fumble.
    const before = run(engine, passing([2, 1, 1, 1, 1, 1], false), pass)
    expect(before.events.some((e) => e.type === 'fumbled')).toBe(true)
  })

  it('isn’t there for a Thrower without it', () => {
    expect(engine.previewRoll(passing([], false), pass)).toMatchObject({ modifiers: [{ name: 'Short', value: -1 }], chance: 0.4 })
  })

  it('isn’t on a hand-off catch: Pass is the thrower’s, not the receiver’s', () => {
    const state = v17({ [THROWER]: { col: 7, row: 5 }, [BLITZER]: { col: 8, row: 5 }, [ELF]: { col: 9, row: 5 } })
    state.ball = { hex: h(7, 5), carrier: THROWER }
    const handing = run(engine, state, { type: 'activate', playerId: THROWER, action: 'handOff' }).state
    const preview = engine.previewRoll(handing, { type: 'handOff', targetId: BLITZER })
    expect(preview?.modifiers.map((m) => m.name)).not.toContain('Pass')
  })
})
