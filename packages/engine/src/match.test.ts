import { describe, expect, it } from 'vitest'
import { loadRuleConfig, RuleConfigError, ruleConfigHash, rulesV31, traitsFor } from './config'
import { legalCommands } from './index'
import { createMatch } from './match'
import { seededRng } from './rng'
import { TEST_CONFIG } from './rules/test-helpers'

const { orcs, elves } = TEST_CONFIG.rosters as Record<'orcs' | 'elves', (typeof TEST_CONFIG.rosters)[string]>
const start = () => createMatch(TEST_CONFIG, [orcs, elves], 42)

describe('createMatch', () => {
  it('starts in Setup with no coin toss: the away team sets up to kick off, and the home team receives (#194)', () => {
    const state = start()
    expect(state).toMatchObject({ phase: 'Setup', half: 1, round: 0, pending: null, kickingTeam: 'away', openingKicker: 'away', turnOwner: 'away', firstGo: 'home' })
    expect(state.ball).toEqual({ hex: null, carrier: null })
    expect(legalCommands(state).every((c) => c.type === 'place')).toBe(true)
    expect(createMatch(TEST_CONFIG, [orcs, elves], 42)).toEqual(start())
  })

  it('creates every rostered player, off the pitch, with their position stats', () => {
    const players = Object.values(start().players)
    expect(players).toHaveLength(14)
    expect(players.filter((p) => p.team === 'home')).toHaveLength(7)
    expect(players.every((p) => p.hex === null && p.status === 'standing' && !p.activatedThisRound)).toBe(true)
    expect(start().players['home-black-orc-2']).toMatchObject({ team: 'home', position: 'black-orc', ma: 4, st: 4, ag: 8, to: 9 })
    expect(start().players['away-catcher-1']).toMatchObject({ team: 'away', position: 'catcher', ma: 8, st: 2, ag: 4, to: 7 })
  })

  it('sets up both teams with no score and a half of Momentum', () => {
    const { teams } = start()
    expect(teams.home).toEqual({
      name: 'Orcs',
      score: 0,
      momentum: 2,
      usedThisRound: { blitz: 0, pass: 0, handOff: 0, foul: 0 },
    })
    expect(teams.away.name).toBe('Elves')
  })

  it('carries the config, its id and hash, and a seeded RNG', () => {
    const state = start()
    expect(state.config).toEqual(TEST_CONFIG)
    expect(state.configId).toBe('rules-test')
    expect(state.configHash).toBe(ruleConfigHash(TEST_CONFIG))
    // One die rolled as the coin toss was, so a seed's dice stay as they were.
    expect(state.rng).not.toEqual(seededRng(42))
    expect(state.rng.kind).toBe('seeded')
  })

  it('gives a team trait to every position it doesn\'t skip (#211, #231)', () => {
    // The plain form goes to everyone; the object form skips the positions it names.
    const config = loadRuleConfig({
      ...JSON.parse(JSON.stringify(rulesV31)),
      rosters: { ...rulesV31.rosters, orcs: { ...rulesV31.rosters.orcs!, traits: ['Thick Skull', { skill: 'Regeneration', except: ['thrower'] }] } },
    })
    const orcRoster = config.rosters.orcs!
    expect(traitsFor(orcRoster, 'lineman')).toEqual(['Thick Skull', 'Regeneration'])
    expect(traitsFor(orcRoster, 'thrower')).toEqual(['Thick Skull'])
    const state = createMatch(config, [orcRoster, config.rosters.elves!], 1)
    expect(state.players['home-lineman-1']!.skills).toEqual(['Brace', 'Thick Skull', 'Regeneration'])
    expect(state.players['home-thrower-1']!.skills).toEqual(['Sure Hands', 'Thick Skull'])
    expect(state.players['away-lineman-1']!.skills).toEqual(['Brace'])
  })

  it('refuses an invalid config', () => {
    const broken = { ...TEST_CONFIG, match: { ...TEST_CONFIG.match, halves: 0 } }
    expect(() => createMatch(broken, [orcs, elves], 1)).toThrow(RuleConfigError)
  })

  it('refuses a roster that cannot field a full team', () => {
    const short = { ...orcs, positions: { lineman: { ...orcs.positions.lineman!, max: 3 } } }
    expect(() => createMatch(TEST_CONFIG, [short, elves], 1)).toThrow(/fields 3 players but a team needs 7/)
  })

  it('survives a JSON round trip unchanged', () => {
    const state = start()
    expect(JSON.parse(JSON.stringify(state))).toEqual(state)
  })

})
