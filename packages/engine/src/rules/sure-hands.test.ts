import { describe, expect, it } from 'vitest'
import { createEngine } from '../engine'
import { fromColRow, type Hex } from '../hex'
import type { Command, GameState } from '../state'
import { RULE_MODULES } from '.'
import { run, scene } from './test-helpers'

// Sure Hands (#196): +1 on pick-ups.

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })

const RUNNER = 'home-thrower-1' // the position keeps its id, so its icons and formation slots too
const ELF = 'away-lineman-1'

describe('Sure Hands (#196)', () => {
  /** The Runner next to a loose ball an Elf marks, his Move started. */
  function nextToBall(faces: number[] = []): GameState {
    const state = scene({ [RUNNER]: { col: 5, row: 5 }, [ELF]: { col: 7, row: 5 } }, faces)
    state.players[RUNNER]!.skills = ['Sure Hands']
    state.teams.home.momentum = 0
    state.ball = { hex: h(6, 5), carrier: null }
    return run(engine, state, { type: 'activate', playerId: RUNNER, action: 'move' }).state
  }
  const step: Command = { type: 'move', to: h(6, 5) }

  it('gives +1 on a marked pick-up, in the preview and the roll', () => {
    const state = nextToBall([5])
    expect(engine.previewRoll(state, step)?.modifiers).toEqual([
      { name: '1 tackle zone', value: -1 },
      { name: 'Sure Hands', value: 1 },
    ])
    // AG 6+: a 6, −1 for the tackle zone, +1 for Sure Hands, picks up.
    expect(run(engine, nextToBall([6]), step).state.ball.carrier).toBe(RUNNER)
  })

  it('without it, the same 6 fails', () => {
    const without = nextToBall([6, 2])
    without.players[RUNNER]!.skills = []
    expect(run(engine, without, step).state.ball.carrier).toBeNull()
  })

  it('changes nothing unmarked: the pick-up needs no roll', () => {
    const state = nextToBall()
    state.players[ELF]!.hex = h(12, 9)
    expect(engine.previewRoll(state, step)).toBeNull()
    expect(run(engine, state, step).state.ball.carrier).toBe(RUNNER)
  })
})
