import { describe, expect, it } from 'vitest'
import { type RuleConfig, rulesV33, rulesV34 } from '../config'
import { createEngine } from '../engine'
import { fromColRow, type Hex } from '../hex'
import { type Command, type GameState } from '../state'
import { RULE_MODULES } from '.'
import { reachableHexes } from './movement'
import { type Placement, run, scene } from './test-helpers'

// Rules v34 (#313): v33 without the Strength Disengage. A marked player gets
// out of a tackle zone with a Dodge or a Leap, or by knocking his marker away.

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })

const BLITZER = 'home-blitzer-1'
const ORC = 'home-lineman-1'
const ELF = 'away-lineman-1'

function at(config: RuleConfig, placements: Record<string, Placement>): GameState {
  const state = scene(placements)
  state.config = config
  state.teams.home.momentum = 0
  state.teams.away.momentum = 0
  return state
}

describe('rules v34 config', () => {
  it('is v33 with the Strength Disengage switched off', () => {
    const { id: _a, movement: m34, ...rest34 } = rulesV34
    const { id: _b, movement: m33, ...rest33 } = rulesV33
    expect(rulesV34.id).toBe('rules-v34')
    expect(rest34).toEqual(rest33)
    expect(m34).toEqual({ ...m33, strengthDisengage: false })
  })
})

describe('no Strength Disengage (#313)', () => {
  // The Blitzer (ST 3) marked by an Elf Lineman (ST 3): as strong, so in v33 he may Disengage to (5,5).
  const marked = (config: RuleConfig) =>
    run(engine, at(config, { [BLITZER]: { col: 6, row: 5 }, [ELF]: { col: 7, row: 5 }, [ORC]: { col: 2, row: 9 } }), { type: 'activate', playerId: BLITZER, action: 'move' }).state
  const disengage: Command = { type: 'move', to: h(5, 5), disengage: true }
  const dodge: Command = { type: 'move', to: h(5, 5), dodge: true }

  it('is gone in v34: a marked player as strong as his marker has to Dodge', () => {
    const legal = engine.legalCommands(marked(rulesV34))
    expect(legal).not.toContainEqual(disengage)
    expect(legal).toContainEqual(dodge)
  })

  it('no reachable hex is marked as a Disengage in v34', () => {
    const reach = reachableHexes(marked(rulesV34), BLITZER, { action: 'move' })
    expect(reach.length).toBeGreaterThan(0)
    expect(reach.every((r) => r.disengages === 0)).toBe(true)
  })

  it('is still there in v33', () => {
    expect(engine.legalCommands(marked(rulesV33))).toContainEqual(disengage)
  })
})
