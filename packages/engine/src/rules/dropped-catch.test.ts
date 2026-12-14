import { describe, expect, it } from 'vitest'
import { createEngine } from '../engine'
import { fromColRow, type Hex } from '../hex'
import { forcedRng } from '../rng'
import type { GameEvent, GameState } from '../state'
import { RULE_MODULES } from '.'
import { bounceBall } from './ball'
import { run, runRule, scene } from './test-helpers'

// A dropped catch is forgiven when the active team ends up holding the ball
// (#162); a failed pick-up isn't.

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })

const ORC = 'home-lineman-1' // AG 6+
const ORC2 = 'home-lineman-2'
const ELF = 'away-lineman-1'
const catchIt = { type: 'decide', choice: 'catch' } as const

describe('a dropped catch, then caught by the active team (#162)', () => {
  // Home's Blitzer at (5,5) is active; an Elf Thrower waits far off so away has
  // someone to activate. The ball bounces from (9,5), E onto the Orc at (10,5).
  function active(placements: Parameters<typeof scene>[0], faces: number[]): GameState {
    const state = scene({ 'home-blitzer-1': { col: 5, row: 5 }, 'away-thrower-1': { col: 16, row: 8 }, ...placements }, faces)
    state.teams.home.momentum = 0
    state.teams.away.momentum = 0
    return run(engine, state, { type: 'activate', playerId: 'home-blitzer-1', action: 'move' }).state
  }
  /** Bounce from (9,5), the activation carrying on unless a drop ends it; each catch is tried. */
  function bounce(state: GameState): { state: GameState; events: GameEvent[] } {
    let { state: current, events } = runRule(state, (ctx) => bounceBall(ctx, h(9, 5), { kind: 'endActivationIfDropped' }))
    while (current.pending?.kind === 'ball.catchOrLeave') {
      const step = run(engine, current, catchIt)
      current = step.state
      events = [...events, ...step.events]
    }
    return { state: current, events }
  }
  // E onto the Orc (10,5), who drops it (2); E again onto his team-mate at (11,5), who catches it (9).
  const teamMateCatches = () => active({ [ORC]: { col: 10, row: 5 }, [ORC2]: { col: 11, row: 5 } }, [1, 2, 1, 9])

  it('is not a failure: the activation carries on and the opponent gets no double', () => {
    const { state, events } = bounce(teamMateCatches())
    expect(state.ball.carrier).toBe(ORC2)
    expect(events.some((e) => e.type === 'activationEnded')).toBe(false)
    expect(state.activation?.playerId).toBe('home-blitzer-1')
    expect(state.doubleActivation).toBeNull()
  })


  it('is still a failure when the opponent ends up with it', () => {
    const state = active({ [ORC]: { col: 10, row: 5 }, [ELF]: { col: 11, row: 5 } }, [1, 2, 1, 9])
    const { state: after, events } = bounce(state)
    expect(after.ball.carrier).toBe(ELF)
    expect(events).toContainEqual({ type: 'activationEnded', playerId: 'home-blitzer-1', failed: true })
  })

  it('is still a failure when the ball ends on the ground', () => {
    // The Orc drops it (2); it bounces E to (11,5), empty, and settles.
    const { state, events } = bounce(active({ [ORC]: { col: 10, row: 5 } }, [1, 2, 1]))
    expect(state.ball).toEqual({ hex: h(11, 5), carrier: null })
    expect(events).toContainEqual({ type: 'activationEnded', playerId: 'home-blitzer-1', failed: true })
  })
})

describe('a failed pick-up, then caught by the active team (#162)', () => {
  it('is still a failure', () => {
    // The Blitzer steps from (5,5) onto the ball at (6,5), marked by the Elf at (7,5): the pick-up rolls 2 and fails.
    // The ball bounces SE to (6,6), onto the Orc there, who catches it (9).
    const state = scene({ 'home-blitzer-1': { col: 5, row: 5 }, [ELF]: { col: 7, row: 5 }, [ORC]: { col: 6, row: 6 } }, [2, 2, 9])
    state.teams.home.momentum = 0
    state.teams.away.momentum = 0
    state.ball = { hex: h(6, 5), carrier: null }
    state.rng = forcedRng([2, 2, 9])
    let { state: current, events } = run(engine, state, { type: 'activate', playerId: 'home-blitzer-1', action: 'move' }, { type: 'move', to: h(6, 5) })
    while (current.pending?.kind === 'ball.catchOrLeave') {
      const step = run(engine, current, catchIt)
      current = step.state
      events = [...events, ...step.events]
    }
    expect(events).toContainEqual(expect.objectContaining({ type: 'rolled', test: 'Pick-up', success: false }))
    expect(current.ball.carrier).toBe(ORC)
    expect(events).toContainEqual({ type: 'activationEnded', playerId: 'home-blitzer-1', failed: true })
    expect(current.doubleActivation).toEqual({ team: 'away', left: 2 })
  })
})
