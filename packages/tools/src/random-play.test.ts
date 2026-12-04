import { rulesV10, rulesV11, rulesV12, rulesV13, rulesV14, rulesV15, rulesV16, rulesV17, rulesV18, rulesV19, rulesV20, rulesV21, rulesV22, rulesV23, rulesV24, rulesV25, rulesV26, rulesV27, rulesV28, rulesV29, rulesV30, rulesV31, rulesV32, rulesV33, rulesV34, rulesV35, rulesV36, rulesV37, rulesV38, rulesV39, rulesV40 } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import { playRandomMatch } from './bot'
import { formatReport, summarise } from './report'

// Plays random matches and fails on any crash, illegal state or stuck state.
// RANDOM_MATCHES sets how many (50 by default, 1,000 in CI's random-play job);
// RANDOM_SEED replays a single seed, e.g. one that failed. Every ruleset is
// played; RANDOM_RULES (e.g. rules-v11) picks one.

const single = process.env.RANDOM_SEED ? Number(process.env.RANDOM_SEED) : null
const count = Number(process.env.RANDOM_MATCHES ?? 50)
const seeds = single !== null ? [single] : Array.from({ length: count }, (_, i) => i + 1)
const configs = [rulesV10, rulesV11, rulesV12, rulesV13, rulesV14, rulesV15, rulesV16, rulesV17, rulesV18, rulesV19, rulesV20, rulesV21, rulesV22, rulesV23, rulesV24, rulesV25, rulesV26, rulesV27, rulesV28, rulesV29, rulesV30, rulesV31, rulesV32, rulesV33, rulesV34, rulesV35, rulesV36, rulesV37, rulesV38, rulesV39, rulesV40].filter((c) => !process.env.RANDOM_RULES || c.id === process.env.RANDOM_RULES)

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

// The Humans (v24, #192) against each team and themselves, a few seeds each.
describe.each([
  ['humans', 'orcs'],
  ['elves', 'humans'],
  ['humans', 'humans'],
] as const)('random play, rules-v24, %s against %s', (home, away) => {
  it.skipIf(process.env.RANDOM_RULES !== undefined && process.env.RANDOM_RULES !== 'rules-v24')('plays to full time without a problem', () => {
    for (const seed of seeds.slice(0, 10)) {
      const result = playRandomMatch(seed, { config: rulesV24, rosters: [home, away] })
      if (result.problem) throw new Error(`Seed ${seed} (rules-v24, ${home} against ${away}): ${result.problem}`)
      expect(result.state.phase).toBe('FullTime')
    }
  }, 600_000)
})

// The Dwarves (v26, #211), with Thick Skull, Tackle and Frenzy, against each team and themselves.
describe.each([
  ['dwarves', 'orcs'],
  ['elves', 'dwarves'],
  ['dwarves', 'humans'],
  ['dwarves', 'dwarves'],
] as const)('random play, rules-v26, %s against %s', (home, away) => {
  it.skipIf(process.env.RANDOM_RULES !== undefined && process.env.RANDOM_RULES !== 'rules-v26')('plays to full time without a problem', () => {
    for (const seed of seeds.slice(0, 20)) {
      const result = playRandomMatch(seed, { config: rulesV26, rosters: [home, away] })
      if (result.problem) throw new Error(`Seed ${seed} (rules-v26, ${home} against ${away}): ${result.problem}`)
      expect(result.state.phase).toBe('FullTime')
    }
  }, 600_000)
})

// The Drow (v27, #224), with Strip Ball, Dump-Off and Frenzy, against each team and themselves.
describe.each([
  ['drow', 'orcs'],
  ['elves', 'drow'],
  ['drow', 'humans'],
  ['dwarves', 'drow'],
  ['drow', 'drow'],
] as const)('random play, rules-v27, %s against %s', (home, away) => {
  it.skipIf(process.env.RANDOM_RULES !== undefined && process.env.RANDOM_RULES !== 'rules-v27')('plays to full time without a problem', () => {
    for (const seed of seeds.slice(0, 20)) {
      const result = playRandomMatch(seed, { config: rulesV27, rosters: [home, away] })
      if (result.problem) throw new Error(`Seed ${seed} (rules-v27, ${home} against ${away}): ${result.problem}`)
      expect(result.state.phase).toBe('FullTime')
    }
  }, 600_000)
})

// The Undead (v28, #229), with Regeneration for all but the Ghouls, against each team and themselves.
describe.each([
  ['undead', 'orcs'],
  ['elves', 'undead'],
  ['undead', 'humans'],
  ['dwarves', 'undead'],
  ['undead', 'drow'],
  ['undead', 'undead'],
] as const)('random play, rules-v28, %s against %s', (home, away) => {
  it.skipIf(process.env.RANDOM_RULES !== undefined && process.env.RANDOM_RULES !== 'rules-v28')('plays to full time without a problem', () => {
    for (const seed of seeds.slice(0, 20)) {
      const result = playRandomMatch(seed, { config: rulesV28, rosters: [home, away] })
      if (result.problem) throw new Error(`Seed ${seed} (rules-v28, ${home} against ${away}): ${result.problem}`)
      expect(result.state.phase).toBe('FullTime')
    }
  }, 600_000)
})

// The Lizards and the Amazons (v30, #237, #238), with Juggernaut and Jump Up, against each team and each other.
describe.each([
  ['lizards', 'orcs'],
  ['elves', 'lizards'],
  ['lizards', 'humans'],
  ['dwarves', 'amazons'],
  ['amazons', 'drow'],
  ['undead', 'amazons'],
  ['amazons', 'humans'],
  ['lizards', 'amazons'],
  ['amazons', 'lizards'],
] as const)('random play, rules-v30, %s against %s', (home, away) => {
  it.skipIf(process.env.RANDOM_RULES !== undefined && process.env.RANDOM_RULES !== 'rules-v30')('plays to full time without a problem', () => {
    for (const seed of seeds.slice(0, 20)) {
      const result = playRandomMatch(seed, { config: rulesV30, rosters: [home, away] })
      if (result.problem) throw new Error(`Seed ${seed} (rules-v30, ${home} against ${away}): ${result.problem}`)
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
