import { describe, expect, it } from 'vitest'
import { type RuleConfig, rulesV37, rulesV38 } from '../config'
import { createEngine } from '../engine'
import { fromColRow, type Hex, toColRow } from '../hex'
import type { GameEvent, GameState } from '../state'
import { RULE_MODULES } from '.'
import { throwIn } from './ball'
import { previewBlock } from './blocking'
import { run, runRule, scene } from './test-helpers'

// Rules v38 (#328): a throw-in travels 1D6 hexes instead of 2D6, and a block
// beaten by 2 or more is both down, with no choice for the defending coach.

const h = (col: number, row: number): Hex => fromColRow({ col, row })
const path = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'ballMoved' ? [[...Object.values(toColRow(e.to)), e.how]] : []))

describe('rules v38 config', () => {
  it('is v37 with ball.throwInDistanceDice 1 and blocking.marginBothDown', () => {
    const { id: _a, ball: ball38, blocking: blocking38, ...rest38 } = rulesV38
    const { id: _b, ball: ball37, blocking: blocking37, ...rest37 } = rulesV37
    expect(rulesV38.id).toBe('rules-v38')
    expect(rest38).toEqual(rest37)
    expect(ball38).toEqual({ ...ball37, throwInDistanceDice: 1 })
    expect(blocking38).toEqual({ ...blocking37, marginBothDown: true })
  })
})

describe('a throw-in under v38 (#328)', () => {
  it('travels one D6: E for 3 from the corner, then a bounce', () => {
    // D6 directions: 1 E, 2 SE. From (1,1): E for 3 to (4,1); empty, so it bounces SE to (4,2).
    const state = scene({}, [1, 3, 2])
    state.config = rulesV38
    const { events } = runRule(state, (ctx) => throwIn(ctx, h(1, 1), { kind: 'none' }))
    expect(path(events)).toEqual([
      [2, 1, 'throwIn'],
      [3, 1, 'throwIn'],
      [4, 1, 'throwIn'],
      [4, 2, 'bounce'],
    ])
  })

  it('still rolls 2D6 under v37', () => {
    // E for 3+2 to (6,1), then a bounce SE to (6,2).
    const state = scene({}, [1, 3, 2, 2])
    state.config = rulesV37
    const { events } = runRule(state, (ctx) => throwIn(ctx, h(1, 1), { kind: 'none' }))
    expect(path(events).at(-2)).toEqual([6, 1, 'throwIn'])
    expect(path(events).at(-1)).toEqual([6, 2, 'bounce'])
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

describe('beaten by 2 or more is both down under v38', () => {
  it('knocks both down with no choice, a failure', () => {
    const { state, events } = block(blocking(rulesV38, [3, 5, 2, 2, 2, 2]))
    expect(outcome(events)).toBe('bothDown')
    expect(downs(events).sort()).toEqual([ORC, ELF].sort())
    expect(events.some((e) => e.type === 'activationEnded' && e.failed)).toBe(true)
    expect(state.pending?.kind).not.toBe('blocking.missChoice')
  })

  it('under v37 the defending coach still chooses', () => {
    const { state, events } = block(blocking(rulesV37, [3, 5]))
    expect(outcome(events)).toBe('defenderWins')
    expect(state.pending?.kind).toBe('blocking.missChoice')
  })

  it('Juggernaut in a Blitz still turns it into a Shove', () => {
    const { events } = block(blocking(rulesV38, [3, 6], { skills: ['Juggernaut'], action: 'blitz' }), decide(`${h(7, 5).q},${h(7, 5).r}`))
    expect(outcome(events)).toBe('shove')
    expect(events).toContainEqual({ type: 'juggernaut', playerId: ORC, defenderId: ELF })
  })

  it('previews five outcomes, 22% both down at equal strength', () => {
    const branches = previewBlock(blocking(rulesV38, []), ELF)!.tackle.branches!
    expect(branches.map((b) => b.outcome).sort()).toEqual(['attackerDown', 'bothDown', 'nothing', 'shove', 'success'])
    expect(branches.find((b) => b.outcome === 'bothDown')!.p).toBeCloseTo(0.22)
  })
})
