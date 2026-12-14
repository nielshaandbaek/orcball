import { describe, expect, it } from 'vitest'
import { rulesV31, rulesV32, rulesV33, traitsFor } from '../config'
import { createMatch } from '../match'

// The rules versions there are: v31, v32 and v33. Each fields 7 of every team,
// each player with his position's skill and his team's traits.

describe('rules v31 config', () => {
  it('has no limit on Momentum per round (#265), and the Amazons field Guards', () => {
    expect(rulesV31.momentum).toEqual({ perHalf: 2 })
    expect(Object.keys(rulesV31.rosters.amazons!.positions)).toEqual(['blitzer', 'guard', 'thrower', 'lineman'])
  })
})

describe('every team', () => {
  it.each([rulesV31, rulesV32, rulesV33])('fields 7 under $id, each with his position’s skill and the team traits', (config) => {
    const teams = Object.keys(config.rosters)
    expect(teams).toEqual(['orcs', 'elves', 'humans', 'dwarves', 'drow', 'undead', 'lizards', 'amazons'])
    for (const team of teams) {
      const roster = config.rosters[team]!
      const state = createMatch(config, [roster, config.rosters.humans!], 1)
      const home = Object.values(state.players).filter((p) => p.team === 'home')
      expect(home.length, team).toBeGreaterThanOrEqual(7)
      for (const p of home) expect(p.skills, `${team} ${p.position}`).toEqual([...roster.positions[p.position]!.skills, ...traitsFor(roster, p.position)])
    }
  })
})
