import { describe, expect, it } from 'vitest'
import { rulesV34, rulesV35 } from '../config'
import { createEngine } from '../engine'
import { createMatch } from '../match'
import { RULE_MODULES } from '.'
import { maxMovement, reachableHexes } from './movement'
import { run, scene } from './test-helpers'

// Rules v35: v34 with stronger Dwarves. Block for the Blockers, Guards and
// Troll Slayer, 3 Blockers and 1 Troll Slayer, and the Sprint skill for the
// Runner: he Sprints 1 hex further than anyone else.

const engine = createEngine(RULE_MODULES)
const BLITZER = 'home-blitzer-1'

describe('rules v35 config', () => {
  it('is v34 with only the Dwarves changed', () => {
    const { id: _a, rosters: r35, ...rest35 } = rulesV35
    const { id: _b, rosters: r34, ...rest34 } = rulesV34
    expect(rulesV35.id).toBe('rules-v35')
    expect(rest35).toEqual(rest34)
    const { dwarves: d35, ...others35 } = r35
    const { dwarves: d34, ...others34 } = r34
    expect(others35).toEqual(others34)
    expect(d35).not.toEqual(d34)
  })

  it('gives the Dwarves 3 Blockers, 2 Guards, a Runner and 1 Troll Slayer, with Block on all but the Runner, who Sprints', () => {
    const positions = rulesV35.rosters.dwarves!.positions
    expect(Object.fromEntries(Object.entries(positions).map(([id, p]) => [id, { max: p.max, skills: p.skills }]))).toEqual({
      blocker: { max: 3, skills: ['Tackle', 'Block'] },
      guard: { max: 2, skills: ['Guard', 'Block'] },
      runner: { max: 1, skills: ['Sure Hands', 'Sprint'] },
      'troll-slayer': { max: 1, skills: ['Frenzy', 'Block'] },
    })
  })
})

describe('the Sprint skill', () => {
  it('lets the Dwarf Runner spend MA 5 + 2 in v35; a Guard still MA 4 + 1, and the v34 Runner MA 5 + 1', () => {
    const v35 = createMatch(rulesV35, [rulesV35.rosters.dwarves!, rulesV35.rosters.humans!], 1)
    expect(maxMovement(v35, v35.players['home-runner-1']!)).toBe(7)
    expect(maxMovement(v35, v35.players['home-guard-1']!)).toBe(5)
    const v34 = createMatch(rulesV34, [rulesV34.rosters.dwarves!, rulesV34.rosters.humans!], 1)
    expect(maxMovement(v34, v34.players['home-runner-1']!)).toBe(6)
  })

  it('reaches 1 hex further, every hex beyond his MA a Sprint, and leaves him Winded', () => {
    const at = (sprinter: boolean) => {
      const state = scene({ [BLITZER]: { col: 3, row: 5 } })
      if (sprinter) state.players[BLITZER]!.skills.push('Sprint')
      return run(engine, state, { type: 'activate', playerId: BLITZER, action: 'move' }).state
    }
    const plain = at(false)
    const ma = plain.players[BLITZER]!.ma
    const bonus = plain.config.movement.sprintBonus
    const furthest = (state: ReturnType<typeof at>) => Math.max(...reachableHexes(state, BLITZER, { action: 'move' }).map((r) => r.cost))
    expect(furthest(plain)).toBe(ma + bonus)

    const sprinter = at(true)
    const reach = reachableHexes(sprinter, BLITZER, { action: 'move' })
    expect(furthest(sprinter)).toBe(ma + bonus + 1)
    expect(reach.filter((r) => r.cost > ma).every((r) => r.sprint)).toBe(true)
    expect(reach.filter((r) => r.cost <= ma).some((r) => r.sprint)).toBe(false)

    const far = reach.find((r) => r.cost === ma + bonus + 1)!
    const { state, events } = run(engine, sprinter, ...far.path.map((to) => ({ type: 'move' as const, to })))
    expect(state.players[BLITZER]!.hex).toEqual(far.hex)
    expect(state.players[BLITZER]!.winded).toBe(true)
    expect(events.some((e) => e.type === 'winded')).toBe(true)
  })
})
