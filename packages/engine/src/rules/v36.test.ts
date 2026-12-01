import { describe, expect, it } from 'vitest'
import { type RuleConfig, rulesV35, rulesV36 } from '../config'
import { createEngine } from '../engine'
import { fromColRow, type Hex } from '../hex'
import type { Command, GameEvent } from '../state'
import { RULE_MODULES } from '.'
import { run, scene } from './test-helpers'

// Rules v36 (#324): v35 with a Blitz block paid for with Sprint MA leaving
// the player Winded, as a Sprint step does; a Frenzy second block too.

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })

describe('rules v36 config', () => {
  it('is v35 with blocking.blitzBlockWinds switched on', () => {
    const { id: _a, blocking: b36, ...rest36 } = rulesV36
    const { id: _b, blocking: b35, ...rest35 } = rulesV35
    expect(rulesV36.id).toBe('rules-v36')
    expect(rest36).toEqual(rest35)
    expect(b36).toEqual({ ...b35, blitzBlockWinds: true })
  })
})

describe('a Blitz block paid for with Sprint MA (#324)', () => {
  //   row 4      (5,4) (6,4) (7,4) (8,4)
  //   row 5   (5,5) (6,5) (7,5) (8,5) (9,5)
  //   row 6      (5,6) (6,6) (7,6) (8,6)
  const BLITZER = 'home-lineman-1' // ST 3
  const ELF = 'away-lineman-1' // ST 3
  const decide = (choice: string): Command => ({ type: 'decide', choice })
  const at = (col: number, row: number) => decide(`${h(col, row).q},${h(col, row).r}`)
  const types = (events: GameEvent[]) => events.map((e) => e.type)

  /** He is Blitzing the Elf next to him, with `maUsed(ma)` MA already spent. */
  function blitzing(config: RuleConfig, maUsed: (ma: number) => number, frenzy = false) {
    const state = scene({ [BLITZER]: { col: 5, row: 5 }, [ELF]: { col: 6, row: 5 } })
    state.config = config
    for (const p of Object.values(state.players)) p.skills = p.id === BLITZER && frenzy ? ['Frenzy'] : []
    state.teams.home.momentum = 0
    state.teams.away.momentum = 0
    const active = run(engine, state, { type: 'activate', playerId: BLITZER, action: 'blitz' }).state
    active.activation!.maUsed = maUsed(active.players[BLITZER]!.ma)
    return active
  }
  const block: Command = { type: 'block', targetId: ELF }

  it('leaves him Winded when the block needs Sprint MA', () => {
    const { state, events } = run(engine, blitzing(rulesV36, (ma) => ma), block)
    expect(state.players[BLITZER]!.winded).toBe(true)
    expect(events).toContainEqual({ type: 'winded', playerId: BLITZER })
  })

  it('does not when the block is within his MA', () => {
    const { state, events } = run(engine, blitzing(rulesV36, (ma) => ma - 1), block)
    expect(state.players[BLITZER]!.winded).toBe(false)
    expect(types(events)).not.toContain('winded')
  })

  it('leaves him Winded on a Frenzy second block that needs Sprint MA', () => {
    // The first block spends his last hex of MA; the second one Sprints.
    const first = run(engine, blitzing(rulesV36, (ma) => ma - 1, true), block, decide('shove'))
    expect(first.state.players[BLITZER]!.winded).toBe(false)
    const second = run(engine, first.state, at(7, 5))
    expect(types(second.events)).toContain('frenzy')
    expect(second.state.players[BLITZER]!.winded).toBe(true)
    expect(second.events).toContainEqual({ type: 'winded', playerId: BLITZER })
  })

  it('in v35 the block never Winds him, so old matches replay as played', () => {
    const { state, events } = run(engine, blitzing(rulesV35, (ma) => ma), block)
    expect(state.players[BLITZER]!.winded).toBe(false)
    expect(types(events)).not.toContain('winded')
  })
})
