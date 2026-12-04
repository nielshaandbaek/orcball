import { describe, expect, it } from 'vitest'
import { rulesV39, rulesV40 } from '../config'
import { createMatch } from '../match'

// Rules v40: v39 with a ninth team, the Ratmen (#276).

describe('rules v40 config', () => {
  it('is v39 with the Ratmen, and v39 is unchanged', () => {
    const { id: _a, rosters: r40, ...rest40 } = rulesV40
    const { id: _b, rosters: r39, ...rest39 } = rulesV39
    expect(rulesV40.id).toBe('rules-v40')
    expect(rest40).toEqual(rest39)
    const { ratmen, ...others40 } = r40
    expect(others40).toEqual(r39)
    expect(r39.ratmen).toBeUndefined()
    expect(ratmen!.name).toBe('Ratmen')
    expect(ratmen!.traits).toBeUndefined()
    expect(ratmen!.positions).toEqual({
      lineman: { name: 'Lineman', max: 3, ma: 6, st: 3, ag: 6, to: 7, skills: ['Brace'] },
      thrower: { name: 'Thrower', max: 1, ma: 6, st: 3, ag: 6, to: 7, skills: ['Pass'] },
      runner: { name: 'Runner', max: 1, ma: 8, st: 2, ag: 4, to: 7, skills: ['Dodge'] },
      blitzer: { name: 'Blitzer', max: 2, ma: 7, st: 3, ag: 6, to: 8, skills: ['Block'] },
    })
  })

  it('fields 7 Ratmen: 3 Linemen, 1 Thrower, 1 Runner and 2 Blitzers', () => {
    const state = createMatch(rulesV40, [rulesV40.rosters.ratmen!, rulesV40.rosters.humans!], 1)
    const ratmen = Object.values(state.players).filter((p) => p.team === 'home')
    expect(ratmen.map((p) => p.position).sort()).toEqual(['blitzer', 'blitzer', 'lineman', 'lineman', 'lineman', 'runner', 'thrower'])
    expect(ratmen.filter((p) => p.position === 'runner').map((p) => p.ma)).toEqual([8])
  })
})
