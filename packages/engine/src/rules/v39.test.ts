import { describe, expect, it } from 'vitest'
import { type RuleConfig, rulesV38, rulesV39 } from '../config'
import { createEngine } from '../engine'
import { fromColRow, type Hex } from '../hex'
import type { GameEvent, GameState } from '../state'
import { RULE_MODULES } from '.'
import { previewBlock } from './blocking'
import { run, scene } from './test-helpers'

// Rules v39: the defender's natural 10 is a critical success. If the attacker
// is beaten by 2 or more, he goes down alone (Juggernaut doesn't help);
// otherwise nothing happens, as in v38.

const h = (col: number, row: number): Hex => fromColRow({ col, row })

describe('rules v39 config', () => {
  it('is v38 with blocking.marginNatural10Falls', () => {
    const { id: _a, blocking: blocking39, ...rest39 } = rulesV39
    const { id: _b, blocking: blocking38, ...rest38 } = rulesV38
    expect(rulesV39.id).toBe('rules-v39')
    expect(rest39).toEqual(rest38)
    expect(blocking39).toEqual({ ...blocking38, marginNatural10Falls: true })
  })
})

const engine = createEngine(RULE_MODULES)
const ORC = 'home-black-orc-1'
const ELF = 'away-lineman-1'
const decide = (choice: string) => ({ type: 'decide' as const, choice })
const downs = (events: GameEvent[]) => events.filter((e) => e.type === 'knockedDown').map((e) => e.type === 'knockedDown' && e.playerId)
const outcome = (events: GameEvent[]) => {
  const roll = events.find((e) => e.type === 'rolled' && e.opposed)
  return roll?.type === 'rolled' ? roll.opposed!.outcome : null
}

/** The Orc about to block the Elf next to him, both ST 3; `faces` are the dice in order. */
function blocking(config: RuleConfig, faces: number[], { skills = [] as string[], action = 'block' as 'block' | 'blitz' } = {}): GameState {
  const state = scene({ [ORC]: { col: 5, row: 5 }, [ELF]: { col: 6, row: 5 }, 'away-thrower-1': { col: 16, row: 8 } }, faces)
  state.config = config
  state.teams.home.momentum = 0
  state.teams.away.momentum = 0
  Object.assign(state.players[ORC]!, { st: 3, skills })
  Object.assign(state.players[ELF]!, { st: 3, skills: [] })
  return run(engine, state, { type: 'activate', playerId: ORC, action }).state
}
const block = (state: GameState, ...more: ReturnType<typeof decide>[]) => run(engine, state, { type: 'block', targetId: ELF }, decide('tackle'), ...more)

describe("the defender's natural 10 under v39", () => {
  it('knocks the attacker down alone when he is beaten by 2 or more, a failure', () => {
    const { state, events } = block(blocking(rulesV39, [3, 10, 2, 2, 2, 2]))
    expect(outcome(events)).toBe('attackerDown')
    expect(downs(events)).toEqual([ORC])
    expect(events.some((e) => e.type === 'activationEnded' && e.failed)).toBe(true)
    expect(state.pending?.kind).not.toBe('blocking.missChoice')
  })

  it('is still nothing when the attacker is within 1', () => {
    const { events } = block(blocking(rulesV39, [9, 10]))
    expect(outcome(events)).toBe('nothing')
    expect(downs(events)).toEqual([])
  })

  it('counts Block in the margin: 8 with Block against 10 is within 1', () => {
    const { events } = block(blocking(rulesV39, [8, 10], { skills: ['Block'] }))
    expect(outcome(events)).toBe('nothing')
  })

  it('is not turned into a Shove by Juggernaut in a Blitz', () => {
    const { events } = block(blocking(rulesV39, [3, 10, 2, 2, 2, 2], { skills: ['Juggernaut'], action: 'blitz' }))
    expect(outcome(events)).toBe('attackerDown')
    expect(downs(events)).toEqual([ORC])
    expect(events.some((e) => e.type === 'juggernaut')).toBe(false)
  })

  it('is nothing under v38', () => {
    const { events } = block(blocking(rulesV38, [3, 10]))
    expect(outcome(events)).toBe('nothing')
    expect(downs(events)).toEqual([])
  })

  it('previews 16% attacker down and 2% nothing at equal strength', () => {
    const branches = previewBlock(blocking(rulesV39, []), ELF)!.tackle.branches!
    expect(branches.find((b) => b.outcome === 'attackerDown')!.p).toBeCloseTo(0.16)
    expect(branches.find((b) => b.outcome === 'nothing')!.p).toBeCloseTo(0.02)
    expect(branches.find((b) => b.outcome === 'bothDown')!.p).toBeCloseTo(0.22)
  })
})
