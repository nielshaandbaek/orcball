import { expect, it } from 'vitest'
import { createMatch } from '../match'
import { rulesV34 } from '../config'
import { maxMovement } from './movement'

it('trial: 3 Blockers and 1 Troll Slayer; the Dwarf Runner with Sprint can spend MA 5 + 2; a Guard MA 4 + 1', () => {
  const state = createMatch(rulesV34, [rulesV34.rosters.dwarves!, rulesV34.rosters.humans!], 1)
  expect(maxMovement(state, state.players['home-runner-1']!)).toBe(7)
  expect(maxMovement(state, state.players['home-guard-1']!)).toBe(5)
  const ids = Object.keys(state.players).filter((id) => id.startsWith('home-'))
  expect(ids.filter((id) => id.includes('blocker'))).toHaveLength(3)
  expect(ids.filter((id) => id.includes('troll-slayer'))).toHaveLength(1)
  expect(state.players['home-blocker-1']!.skills).toEqual(expect.arrayContaining(['Tackle', 'Block']))
})
