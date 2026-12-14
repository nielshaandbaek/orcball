import { describe, expect, it } from 'vitest'
import { createEngine } from '../engine'
import { fromColRow, toColRow } from '../hex'
import type { GameState } from '../state'
import { RULE_MODULES } from '.'
import { reachableHexes } from './movement'
import { run, scene, TEST_CONFIG } from './test-helpers'

// Sprint is +1 MA (#106), and a natural 10 on a pass is always accurate (#104).

const engine = createEngine(RULE_MODULES)
const THROWER = 'home-thrower-1' // AG 6+
const BLITZER = 'home-blitzer-1' // MA 6

describe('Sprint', () => {
  const reach = (col: number) => {
    const state = scene({ [BLITZER]: { col: 5, row: 5 } })
    return reachableHexes(state, BLITZER).find((r) => toColRow(r.hex).col === col && toColRow(r.hex).row === 5)
  }

  it('takes a player 1 hex past his MA, not 2', () => {
    expect(reach(11)).toMatchObject({ cost: 6, sprint: false })
    expect(reach(12)).toMatchObject({ cost: 7, sprint: true })
    expect(reach(13)).toBeUndefined()
  })
})

describe('a natural 10 on a pass', () => {
  /**
   * The Orc Thrower at (3,5) passes to the Blitzer at (8,5) (Short) with 9 against him in all,
   * so only a natural 10 can succeed, and it comes out at 1.
   */
  function throwing(face: number): GameState {
    const config = TEST_CONFIG
    const state = scene({ [THROWER]: { col: 3, row: 5 }, [BLITZER]: { col: 8, row: 5 } }, [face, 1, 1, 1, 1, 1, 1, 1, 1])
    state.config = { ...config, ball: { ...config.ball, passBands: config.ball.passBands.map((b) => ({ ...b, modifier: b.modifier - 8 })) } }
    state.teams.home.momentum = 0
    state.teams.away.momentum = 0
    state.ball = { hex: fromColRow({ col: 3, row: 5 }), carrier: THROWER }
    return run(engine, state, { type: 'activate', playerId: THROWER, action: 'pass' }).state
  }
  const pass = { type: 'pass' as const, target: fromColRow({ col: 8, row: 5 }) }

  it('is accurate however much is against it', () => {
    const after = run(engine, throwing(10), pass)
    expect(after.events.some((e) => e.type === 'fumbled')).toBe(false)
    expect(after.state.ball.carrier).toBe(BLITZER)
  })


  it('is what the preview counts on: its chance is the share of faces that pass accurately', () => {
    const [preview] = engine.previewRolls(throwing(10), pass)
    let accurate = 0
    for (let face = 1; face <= 10; face++) {
      const { events } = run(engine, throwing(face), pass)
      const roll = events.find((e) => e.type === 'rolled' && e.test === 'Pass')
      if (roll?.type === 'rolled' && roll.success && !events.some((e) => e.type === 'fumbled')) accurate++
    }
    expect(preview!.chance).toBeCloseTo(accurate / 10)
    expect(accurate).toBe(1)
  })
})
