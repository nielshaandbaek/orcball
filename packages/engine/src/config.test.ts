import { describe, expect, it } from 'vitest'
import rulesV33Json from '../rules/rules-v33.json' with { type: 'json' }
import { loadRuleConfig, RuleConfigError, ruleConfigHash, rulesV33 } from './config'

// A fresh, mutable copy of the shipped JSON for each test.
const raw = (): Record<string, any> => JSON.parse(JSON.stringify(rulesV33Json))

function problemsOf(input: unknown): string[] {
  try {
    loadRuleConfig(input)
  } catch (e) {
    if (e instanceof RuleConfigError) return e.problems
    throw e
  }
  throw new Error('expected the config to be rejected')
}

describe('rules-v33.json', () => {
  it('is a valid config', () => {
    expect(rulesV33.id).toBe('rules-v33')
  })

  it('matches the numbers in RULES.md', () => {
    const c = rulesV33
    // §1 Basics and §3 Rounds & Activations
    expect(c.match).toEqual({ halves: 2, roundsPerHalf: 6, playersOnPitch: 7, doubleActivationPlayers: 2 })
    expect(c.activations.perRoundPerTeam).toEqual({ blitz: 1, pass: 1, handOff: 1, foul: 1 })
    // §2 Setup & Kick-Off: the lower of 2D6 for the scatter
    expect(c.setup.maxPlayersPerWideZone).toBe(1)
    expect(c.kickOff.scatterDistanceDice).toBe(2)
    // §4 Movement
    expect(c.movement).toEqual({ sprintBonus: 1, standUpMaDivisor: 2, dodgeModifierPerExtraTackleZone: -1, dodgeBonus: 1, strengthDisengage: true })
    // §5 Blocking, with the opposed Tackle
    expect(c.blocking).toEqual({
      assistValue: 1,
      blitzBlockCost: 1,
      shoveCrowdPushMargin: 2,
      opposedTackle: true,
      opposedNatural10: true,
      tackleTarget: 6,
      tackleModifierPerStrengthPoint: 1,
    })
    // §6 Injuries: 1–7 Stunned, 8–9 Out, 10 Casualty
    expect(c.injury).toEqual({ stunnedMax: 7, outMax: 9 })
    // §7 Ball Handling
    expect(c.ball.pickUpCost).toBe(1)
    expect(c.ball.pickUpModifierPerTackleZone).toBe(-1)
    expect(c.ball.catchModifierPerTackleZone).toBe(-1)
    expect(c.ball.passBands.map((b) => [b.name, b.maxRange, b.modifier])).toEqual([
      ['Quick', 3, 0],
      ['Short', 6, -1],
      ['Long', 9, -2],
      ['Long Bomb', 12, -3],
    ])
    expect(c.ball.passModifierPerTackleZone).toBe(-1)
    expect(c.ball.fumbleAtOrBelow).toBe(1)
    expect(c.ball.failedPassScatters).toBe(3)
    expect(c.ball.interceptionModifier).toBe(-3)
    expect(c.ball.interceptionModifierPerTackleZone).toBe(-1)
    expect(c.ball.bounceDistance).toBe(1)
    expect(c.ball.throwInDistanceDice).toBe(2)
    // §8 Fouls
    expect(c.fouls).toEqual({ assistValue: 1, ejectOnNaturals: [1, 10] })
    // §9 Momentum
    expect(c.momentum).toEqual({ perHalf: 2 })
  })
})

describe('loadRuleConfig', () => {
  it('names the field with the wrong type', () => {
    const c = raw()
    c.movement.sprintBonus = 'two'
    expect(problemsOf(c)).toEqual([expect.stringMatching(/^movement\.sprintBonus: /)])
  })

  it('names a missing field', () => {
    const c = raw()
    delete c.momentum.perHalf
    expect(problemsOf(c)).toEqual([expect.stringMatching(/^momentum\.perHalf: /)])
  })

  it('rejects unknown fields, so typos get caught', () => {
    const c = raw()
    c.movement.sprintBonnus = 3
    expect(problemsOf(c)).toEqual([expect.stringMatching(/^movement: .*sprintBonnus/)])
  })

  it('names fields deep inside a roster', () => {
    const c = raw()
    c.rosters.orcs.positions.lineman.ag = 12
    expect(problemsOf(c)).toEqual([expect.stringMatching(/^rosters\.orcs\.positions\.lineman\.ag: /)])
  })

  it('rejects injury bands that leave no room for a result', () => {
    const c = raw()
    c.injury.outMax = 10
    expect(problemsOf(c)).toEqual([expect.stringMatching(/^injury: .*outMax \(10\) < 10/)])
  })

  it('rejects pass bands that are not in order', () => {
    const c = raw()
    c.ball.passBands[2].maxRange = 5
    expect(problemsOf(c)).toEqual([expect.stringMatching(/^ball\.passBands\.2\.maxRange: /)])
  })

  it('rejects a roster that cannot field a full team', () => {
    const c = raw()
    c.rosters.orcs.positions.lineman.max = 1
    expect(problemsOf(c)).toEqual([expect.stringMatching(/^rosters\.orcs\.positions: .*only 6 players/)])
  })

  it('reports every problem at once', () => {
    const c = raw()
    c.match.halves = 0
    c.ball.bounceDistance = -1
    expect(problemsOf(c)).toHaveLength(2)
  })

  it('puts the problems in the error message', () => {
    const c = raw()
    c.match.halves = 0
    expect(() => loadRuleConfig(c)).toThrow(/Invalid rule config:\n- match\.halves: /)
  })
})

describe('ruleConfigHash', () => {
  const hash = (c: unknown) => ruleConfigHash(loadRuleConfig(c))

  it('is the same for the same contents', () => {
    expect(hash(raw())).toBe(hash(raw()))
    expect(hash(raw())).toMatch(/^[0-9a-f]{14}$/)
  })

  it('ignores key order', () => {
    const c = raw()
    const reversed = Object.fromEntries(Object.entries(c).reverse())
    reversed.movement = Object.fromEntries(Object.entries(c.movement).reverse())
    expect(hash(reversed)).toBe(hash(c))
  })

  it('changes when any value changes', () => {
    const base = hash(raw())
    // Walk every leaf value in the config and nudge it.
    const leaves: (string | number)[][] = []
    const walk = (value: unknown, path: (string | number)[]) => {
      if (value !== null && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) walk(v, [...path, Array.isArray(value) ? Number(k) : k])
      } else leaves.push(path)
    }
    walk(raw(), [])
    expect(leaves.length).toBeGreaterThan(40)

    // Change one leaf to a value that is still valid: a skill becomes another
    // skill, another string gets a suffix, a boolean flips, a number goes up
    // by 1, or down by 1 if up would be invalid.
    const nudged = (path: (string | number)[]): string => {
      const skill = path.at(-2) === 'skills' || path.at(-2) === 'traits' || path.at(-1) === 'skill'
      const candidates = (value: unknown): unknown[] =>
        typeof value === 'boolean'
          ? [!value, undefined]
          : typeof value === 'string'
            ? skill
              ? [value === 'Block' ? 'Dodge' : 'Block']
              : [`${value} x`, `${value}-x`]
            : [Number(value) + 1, Number(value) - 1, undefined]
      let original: any = raw()
      for (const key of path) original = original[key]
      for (const candidate of candidates(original)) {
        const c = raw()
        let parent: any = c
        for (const key of path.slice(0, -1)) parent = parent[key]
        parent[path.at(-1)!] = candidate
        try {
          return hash(c)
        } catch {
          // Try the next candidate.
        }
      }
      throw new Error(`no valid change found for ${path.join('.')}`)
    }
    for (const path of leaves) expect(nudged(path), `changing ${path.join('.')}`).not.toBe(base)
  })
})
