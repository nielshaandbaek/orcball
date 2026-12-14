import { rulesV31, rulesV32, rulesV33, rulesV34, rulesV35, rulesV36, rulesV37, rulesV38, rulesV39, rulesV40 } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import { playRandomMatch } from './bot'
import { formatReport, summarise } from './report'

// Plays random matches and fails on any crash, illegal state or stuck state.
// RANDOM_MATCHES sets how many (50 by default, 1,000 in CI's random-play job);
// RANDOM_SEED replays a single seed, e.g. one that failed. Every ruleset is
// played; RANDOM_RULES (e.g. rules-v33) picks one.

const single = process.env.RANDOM_SEED ? Number(process.env.RANDOM_SEED) : null
const count = Number(process.env.RANDOM_MATCHES ?? 50)
const seeds = single !== null ? [single] : Array.from({ length: count }, (_, i) => i + 1)
const configs = [rulesV31, rulesV32, rulesV33, rulesV34, rulesV35, rulesV36, rulesV37, rulesV38, rulesV39, rulesV40].filter((c) => !process.env.RANDOM_RULES || c.id === process.env.RANDOM_RULES)

describe.each(configs)('random play, $id', (config) => {
  it(`plays ${seeds.length} match${seeds.length === 1 ? '' : 'es'} to full time without a problem`, () => {
    const events = []
    for (const seed of seeds) {
      const result = playRandomMatch(seed, { config })
      if (result.problem) {
        throw new Error(
          `Seed ${seed} (${config.id}): ${result.problem}\n` +
            `Reproduce with: RANDOM_RULES=${config.id} RANDOM_SEED=${seed} pnpm --filter @orcball/tools random-play`,
        )
      }
      expect(result.state.phase).toBe('FullTime')
      events.push(result.events)
    }
    console.log(formatReport(summarise(events)))
  }, 600_000)
})

// Every team against the Humans and in a mirror match under the newest rules, a few seeds each.
const TEAMS = ['orcs', 'elves', 'humans', 'dwarves', 'drow', 'undead', 'lizards', 'amazons'] as const
describe.each(TEAMS.flatMap((team) => [[team, 'humans'] as const, [team, team] as const]))('random play, rules-v33, %s against %s', (home, away) => {
  it.skipIf(process.env.RANDOM_RULES !== undefined && process.env.RANDOM_RULES !== 'rules-v33')('plays to full time without a problem', () => {
    for (const seed of seeds.slice(0, 10)) {
      const result = playRandomMatch(seed, { config: rulesV33, rosters: [home, away] })
      if (result.problem) throw new Error(`Seed ${seed} (rules-v33, ${home} against ${away}): ${result.problem}`)
      expect(result.state.phase).toBe('FullTime')
    }
  }, 600_000)
})

// The Lizards with Stunty and three Warriors, and the Mummy at AG 10+ (v32, #269, #270).
describe.each([
  ['lizards', 'undead'],
  ['dwarves', 'lizards'],
  ['lizards', 'humans'],
] as const)('random play, rules-v40, %s against %s', (home, away) => {
  it.skipIf(process.env.RANDOM_RULES !== undefined && process.env.RANDOM_RULES !== 'rules-v40')('plays to full time without a problem', () => {
    for (const seed of seeds.slice(0, 20)) {
      const result = playRandomMatch(seed, { config: rulesV40, rosters: [home, away] })
      if (result.problem) throw new Error(`Seed ${seed} (rules-v40, ${home} against ${away}): ${result.problem}`)
      expect(result.state.phase).toBe('FullTime')
    }
  }, 600_000)
})

// A team's own Momentum (#278): the Drow with none play whole matches without
// ever spending a token; the Humans, with the rules' 2 a drive, still do.
describe('random play, rules-v40, the Drow with 0 Momentum against the Humans', () => {
  const config = { ...rulesV40, rosters: { ...rulesV40.rosters, drow: { ...rulesV40.rosters.drow!, momentum: 0 } } }
  it.skipIf(process.env.RANDOM_RULES !== undefined && process.env.RANDOM_RULES !== 'rules-v40')('never spends Momentum it has not got', () => {
    let humansSpent = 0
    for (const seed of seeds.slice(0, 10)) {
      for (const rosters of [['drow', 'humans'], ['humans', 'drow']] as const) {
        const result = playRandomMatch(seed, { config, rosters })
        if (result.problem) throw new Error(`Seed ${seed} (${rosters.join(' against ')}): ${result.problem}`)
        expect(result.state.phase).toBe('FullTime')
        const drow = rosters[0] === 'drow' ? 'home' : 'away'
        const spent = result.events.filter((e) => e.type === 'momentumSpent')
        expect(spent.filter((e) => e.type === 'momentumSpent' && e.team === drow)).toEqual([])
        expect(result.state.teams[drow].momentum).toBe(0)
        humansSpent += spent.length
      }
    }
    expect(humansSpent).toBeGreaterThan(0)
  }, 600_000)
})

// The Ratmen (v40, #276), with an MA 8 Runner, against each team.
describe.each([
  ['ratmen', 'orcs'],
  ['elves', 'ratmen'],
  ['ratmen', 'humans'],
  ['dwarves', 'ratmen'],
  ['ratmen', 'drow'],
  ['undead', 'ratmen'],
  ['ratmen', 'lizards'],
  ['amazons', 'ratmen'],
  ['ratmen', 'ratmen'],
] as const)('random play, rules-v40, %s against %s', (home, away) => {
  it.skipIf(process.env.RANDOM_RULES !== undefined && process.env.RANDOM_RULES !== 'rules-v40')('plays to full time without a problem', () => {
    for (const seed of seeds.slice(0, 20)) {
      const result = playRandomMatch(seed, { config: rulesV40, rosters: [home, away] })
      if (result.problem) throw new Error(`Seed ${seed} (rules-v40, ${home} against ${away}): ${result.problem}`)
      expect(result.state.phase).toBe('FullTime')
    }
  }, 600_000)
})
