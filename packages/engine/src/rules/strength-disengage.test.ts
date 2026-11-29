import { describe, expect, it } from 'vitest'
import { createEngine } from '../engine'
import { fromColRow, type Hex } from '../hex'
import type { ActionType, Command, GameState } from '../state'
import { RULE_MODULES } from '.'
import { type Placement, run, scene } from './test-helpers'

// A Strength Disengage only in a Move action (#181).

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })

const BLITZER = 'home-blitzer-1'
const ORC = 'home-lineman-1'
const ELF = 'away-lineman-1'

function at(placements: Record<string, Placement>, faces: number[] = []): GameState {
  const state = scene(placements, faces)
  state.teams.home.momentum = 0
  state.teams.away.momentum = 0
  return state
}

describe('Strength Disengage only in a Move (#181)', () => {
  // The Blitzer (ST 3) marked by an Elf Lineman (ST 3): as strong, so he may Disengage to (5,5).
  const marked = (action: ActionType) =>
    run(engine, at({ [BLITZER]: { col: 6, row: 5 }, [ELF]: { col: 7, row: 5 }, [ORC]: { col: 2, row: 9 } }), { type: 'activate', playerId: BLITZER, action }).state
  const disengage: Command = { type: 'move', to: h(5, 5), disengage: true }

  it('is allowed in a Move', () => {
    expect(engine.legalCommands(marked('move'))).toContainEqual(disengage)
  })

  it('is not allowed in a Blitz, Pass or Foul: only the Dodge', () => {
    for (const action of ['blitz', 'pass', 'foul'] as const) {
      const legal = engine.legalCommands(marked(action))
      expect(legal).not.toContainEqual(disengage)
      expect(legal).toContainEqual({ type: 'move', to: h(5, 5), dodge: true })
    }
  })

})
