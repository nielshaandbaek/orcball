import { createMatch, type MatchFile, newMatchFile, rulesV31, rulesV40 } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import { positionLetters, skillsText, tokenLabel } from './labels'

describe('skillsText', () => {
  it('marks a team trait, and leaves it out for a position the trait skips (#211, #231)', () => {
    const orcs = { ...rulesV31.rosters.orcs!, traits: ['Thick Skull', { skill: 'Regeneration', except: ['thrower'] }] } as typeof rulesV31.rosters.orcs
    const rosters = [orcs!, rulesV31.rosters.elves!] as const
    const state = createMatch(rulesV31, [...rosters], 1)
    const file: MatchFile = newMatchFile(rulesV31, [...rosters], 1)
    expect(skillsText(file, state.players['home-lineman-1']!)).toBe('Brace, Thick Skull (team), Regeneration (team)')
    expect(skillsText(file, state.players['home-thrower-1']!)).toBe('Sure Hands, Thick Skull (team)')
  })
})

describe('tokenLabel (#332)', () => {
  const rosters = [rulesV40.rosters.orcs!, rulesV40.rosters.elves!] as const
  const state = createMatch(rulesV40, [...rosters], 1)
  const file: MatchFile = newMatchFile(rulesV40, [...rosters], 1)

  it('tells the Orc Blitzer and Brute apart by their first two letters', () => {
    expect(tokenLabel(file, state.players['home-blitzer-1']!)).toBe('BL1')
    expect(tokenLabel(file, state.players['home-brute-1']!)).toBe('BR1')
  })

  it('keeps the initials where nothing clashes', () => {
    expect(tokenLabel(file, state.players['home-lineman-1']!)).toBe('L1')
    expect(tokenLabel(file, state.players['away-catcher-1']!)).toBe('C1')
  })

  it('takes more letters when two are not enough', () => {
    expect(positionLetters(['Blitzer', 'Blocker', 'Lineman'], 'Blitzer')).toBe('BLI')
    expect(positionLetters(['Blitzer', 'Blocker', 'Lineman'], 'Blocker')).toBe('BLO')
  })

  it('gives no two positions on any team the same letters, under the newest rules', () => {
    for (const [id, roster] of Object.entries(rulesV40.rosters)) {
      const names = Object.values(roster.positions).map((p) => p.name)
      const letters = names.map((name) => positionLetters(names, name))
      expect(new Set(letters).size, `${id}: ${letters.join(', ')}`).toBe(names.length)
    }
  })
})
