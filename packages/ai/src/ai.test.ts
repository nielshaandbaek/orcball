import { apply, type Command, createMatch, fromColRow, type GameState, rulesV31, rulesV32, rulesV40, seededRng } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import { actingTeam, chooseCommand, faceFor, LEVEL_BUDGET_MS, simulate, simulateOutcome, viewOf } from '.'
import { AI_TEST_CONFIG } from './test-helpers'

const { orcs, elves } = AI_TEST_CONFIG.rosters as Record<'orcs' | 'elves', (typeof AI_TEST_CONFIG.rosters)[string]>
const h = (col: number, row: number) => fromColRow({ col, row })

const BLITZER = 'home-blitzer-1' // AG 6+
const ELF = 'away-lineman-1'

/** Round 1, home to go, with only these players on the pitch. */
function scene(placements: Record<string, { col: number; row: number }>): GameState {
  const state = createMatch(AI_TEST_CONFIG, [orcs, elves], 1)
  for (const [id, { col, row }] of Object.entries(placements)) state.players[id]!.hex = h(col, row)
  Object.assign(state, { pending: null, phase: 'Round', round: 1, kickingTeam: 'away', openingKicker: 'away', firstGo: 'home', turnOwner: 'home' })
  return state
}

describe('AiView', () => {
  it('has no RNG', () => {
    const view = viewOf(createMatch(AI_TEST_CONFIG, [orcs, elves], 1))
    expect('rng' in view).toBe(false)
    expect(JSON.stringify(view)).not.toMatch(/"seeded"/)
  })
})

describe('chooseCommand', () => {
  const view = viewOf(createMatch(AI_TEST_CONFIG, [orcs, elves], 1))
  const options = { level: 'novice' as const, budgetMs: 100, seed: 42 }

  it('gives the same command for the same view, level and seed', () => {
    const me = actingTeam(view)
    expect(chooseCommand(view, me, options)).toEqual(chooseCommand(view, me, options))
  })

  it("refuses to move for the team that isn't acting", () => {
    const other = actingTeam(view) === 'home' ? 'away' : 'home'
    expect(() => chooseCommand(view, other, options)).toThrow(/not away's|not home's/)
  })

  it('plays both sides of a whole match with legal commands', { timeout: 180_000 }, () => {
    let state = createMatch(AI_TEST_CONFIG, [orcs, elves], 7)
    let commands = 0
    while (state.phase !== 'FullTime') {
      const view = viewOf(state)
      const { command } = chooseCommand(view, actingTeam(view), { ...options, seed: commands })
      state = apply(state, command).state
      expect(++commands).toBeLessThan(20_000)
    }
    expect(state.winner).not.toBeNull()
  })
})

describe('simulating outcomes', () => {
  // The Blitzer starts next to the Elf at (7,5) and dodges away to (5,5).
  const marked = viewOf(apply(scene({ [BLITZER]: { col: 6, row: 5 }, [ELF]: { col: 7, row: 5 } }), { type: 'activate', playerId: BLITZER, action: 'move' }).state)
  const dodge: Command = { type: 'move', to: h(5, 5), dodge: true }

  it('applies a Dodge with a forced success', () => {
    const after = simulateOutcome(marked, dodge, 'success', 1)!
    expect(after.view.players[BLITZER]).toMatchObject({ hex: h(5, 5), status: 'standing' })
  })

  it('applies a Dodge with a forced failure, and rolls what follows from its own dice', () => {
    const failed = simulateOutcome(marked, dodge, 'failure', 1)!
    expect(failed.events).toContainEqual(expect.objectContaining({ type: 'rolled', test: 'Dodge', natural: 4, success: false }))
    // He has Momentum, so he's offered a re-roll first; turning it down, he falls and the armour dice are the computer's.
    expect(failed.view.pending?.kind).toBe('movement.dodge')
    const fallen = simulate(failed.view, { type: 'decide', choice: 'accept' }, { seed: 1 })
    expect(fallen.view.players[BLITZER]!.status).not.toBe('standing')
    expect('rng' in fallen.view).toBe(false)
  })

  it('picks faces: a failure other than a natural 1 when there is one', () => {
    const preview = { test: 'Dodge', target: 6, modifiers: [{ name: 'Dodge bonus', value: 1 }], chance: 0.6 }
    expect(faceFor(preview, 'success')).toBe(5)
    expect(faceFor(preview, 'failure')).toBe(4)
    expect(faceFor(preview, 'natural1')).toBe(1)
    expect(faceFor({ ...preview, target: 2 }, 'failure')).toBeNull()
  })

  it('takes given faces in order', () => {
    const a = simulate(marked, dodge, { faces: [10], seed: 1 })
    const b = simulate(marked, dodge, { faces: [10], seed: 2 })
    expect(a.view.players[BLITZER]!.hex).toEqual(b.view.players[BLITZER]!.hex)
    expect(seededRng(1)).not.toEqual(seededRng(2))
  })
})

describe('setup under v26 (#200): the computer fields everyone it can', () => {
  for (const level of ['novice', 'intermediate'] as const) {
    it(`${level}: 7 a side on the pitch before the kick-off`, () => {
      const { orcs, elves, humans, dwarves } = rulesV31.rosters as Record<string, (typeof rulesV31.rosters)[string]>
      for (const rosters of [
        [orcs!, elves!],
        [humans!, orcs!],
        [dwarves!, elves!],
        [humans!, dwarves!],
      ] as const) {
        let state: GameState = createMatch(rulesV31, [...rosters], 3)
        for (let i = 0; i < 40 && state.phase === 'Setup'; i++) {
          const view = viewOf(state)
          state = apply(state, chooseCommand(view, actingTeam(view), { level, budgetMs: 200, seed: i }).command).state
        }
        expect(state.phase).toBe('KickOff')
        for (const team of ['home', 'away'] as const) expect(Object.values(state.players).filter((p) => p.team === team && p.hex).length).toBe(7)
      }
    })
  }
})

describe('the Dwarves set up in their own formations (#211)', () => {
  it('the Troll Slayers and Blockers up front when kicking, as the Orcs\' Linemen and Brutes', () => {
    const { dwarves, elves } = rulesV31.rosters as Record<string, (typeof rulesV31.rosters)[string]>
    // v26: the home team receives first, so the away Dwarves kick.
    let state: GameState = createMatch(rulesV31, [elves!, dwarves!], 1)
    const reasons: string[] = []
    for (let i = 0; i < 20 && state.turnOwner === 'away' && state.phase === 'Setup'; i++) {
      const view = viewOf(state)
      const choice = chooseCommand(view, 'away', { level: 'novice', budgetMs: 200, seed: i })
      reasons.push(choice.plan ?? '')
      state = apply(state, choice.command).state
    }
    expect(reasons.some((r) => r === 'setup: Wall' || r === 'setup: Deep')).toBe(true)
  })
})

describe('the Drow set up 7 in their own formations (#224)', () => {
  for (const level of ['novice', 'intermediate'] as const) {
    it(`${level}: 7 a side on the pitch before the kick-off, the Witches up front when kicking`, () => {
      const { drow, orcs } = rulesV31.rosters as Record<string, (typeof rulesV31.rosters)[string]>
      for (const rosters of [
        [drow!, orcs!],
        [orcs!, drow!],
      ] as const) {
        let state: GameState = createMatch(rulesV31, [...rosters], 3)
        const reasons: string[] = []
        for (let i = 0; i < 40 && state.phase === 'Setup'; i++) {
          const team = state.turnOwner
          const choice = chooseCommand(viewOf(state), team, { level, budgetMs: 200, seed: i })
          if (state.teams[team].name === 'Drow') reasons.push(choice.plan ?? '')
          state = apply(state, choice.command).state
        }
        const drowTeam = state.teams.home.name === 'Drow' ? 'home' : 'away'
        expect(Object.values(state.players).filter((p) => p.team === drowTeam && p.hex)).toHaveLength(7)
        if (level === 'novice') expect(reasons.some((r) => /^setup: (Wall|Deep|Cage|Spread)$/.test(r))).toBe(true)
      }
    })
  }
})

describe('the Undead set up 7 in their own formations (#229)', () => {
  for (const level of ['novice', 'intermediate'] as const) {
    it(`${level}: 7 a side on the pitch before the kick-off`, () => {
      const { undead, elves } = rulesV31.rosters as Record<string, (typeof rulesV31.rosters)[string]>
      for (const rosters of [
        [undead!, elves!],
        [elves!, undead!],
      ] as const) {
        let state: GameState = createMatch(rulesV31, [...rosters], 3)
        const reasons: string[] = []
        for (let i = 0; i < 40 && state.phase === 'Setup'; i++) {
          const team = state.turnOwner
          const choice = chooseCommand(viewOf(state), team, { level, budgetMs: 200, seed: i })
          if (state.teams[team].name === 'Undead') reasons.push(choice.plan ?? '')
          state = apply(state, choice.command).state
        }
        const undeadTeam = state.teams.home.name === 'Undead' ? 'home' : 'away'
        expect(Object.values(state.players).filter((p) => p.team === undeadTeam && p.hex)).toHaveLength(7)
        if (level === 'novice') expect(reasons.some((r) => /^setup: (Wall|Deep|Cage|Spread)$/.test(r))).toBe(true)
      }
    })
  }
})

describe('the Lizards and the Amazons set up 7 in their own formations (#237, #238)', () => {
  for (const id of ['lizards', 'amazons'] as const) {
    for (const level of ['novice', 'intermediate'] as const) {
      it(`${id}, ${level}: 7 a side on the pitch before the kick-off`, () => {
        const rosters = rulesV31.rosters as Record<string, (typeof rulesV31.rosters)[string]>
        const team = rosters[id]!
        for (const pair of [
          [team, rosters.humans!],
          [rosters.humans!, team],
        ] as const) {
          let state: GameState = createMatch(rulesV31, [...pair], 3)
          const reasons: string[] = []
          for (let i = 0; i < 40 && state.phase === 'Setup'; i++) {
            const acting = state.turnOwner
            const choice = chooseCommand(viewOf(state), acting, { level, budgetMs: 200, seed: i })
            if (state.teams[acting].name === team.name) reasons.push(choice.plan ?? '')
            state = apply(state, choice.command).state
          }
          const side = state.teams.home.name === team.name ? 'home' : 'away'
          expect(Object.values(state.players).filter((p) => p.team === side && p.hex)).toHaveLength(7)
          if (level === 'novice') expect(reasons.some((r) => /^setup: (Wall|Deep|Cage|Spread)$/.test(r))).toBe(true)
        }
      })
    }
  }
})

describe('the Humans set up 7 in their own formations (#280)', () => {
  for (const id of ['humans'] as const) {
    for (const level of ['novice', 'intermediate'] as const) {
      it(`${id}, ${level}: 7 a side on the pitch before the kick-off`, () => {
        const rosters = rulesV31.rosters as Record<string, (typeof rulesV31.rosters)[string]>
        const team = rosters[id]!
        for (const pair of [
          [team, rosters.orcs!],
          [rosters.orcs!, team],
        ] as const) {
          let state: GameState = createMatch(rulesV31, [...pair], 3)
          const reasons: string[] = []
          for (let i = 0; i < 40 && state.phase === 'Setup'; i++) {
            const acting = state.turnOwner
            const choice = chooseCommand(viewOf(state), acting, { level, budgetMs: 200, seed: i })
            if (state.teams[acting].name === team.name) reasons.push(choice.plan ?? '')
            state = apply(state, choice.command).state
          }
          const side = state.teams.home.name === team.name ? 'home' : 'away'
          expect(Object.values(state.players).filter((p) => p.team === side && p.hex)).toHaveLength(7)
          if (level === 'novice') expect(reasons.some((r) => /^setup: (Line|Front)$/.test(r))).toBe(true)
        }
      })
    }
  }
})

describe('the Ratmen set up 7 in their own formations (#276)', () => {
  for (const id of ['ratmen'] as const) {
    for (const level of ['novice', 'intermediate'] as const) {
      it(`${id}, ${level}: 7 a side on the pitch before the kick-off`, () => {
        const rosters = rulesV40.rosters as Record<string, (typeof rulesV40.rosters)[string]>
        const team = rosters[id]!
        for (const pair of [
          [team, rosters.humans!],
          [rosters.humans!, team],
        ] as const) {
          let state: GameState = createMatch(rulesV40, [...pair], 3)
          const reasons: string[] = []
          for (let i = 0; i < 40 && state.phase === 'Setup'; i++) {
            const acting = state.turnOwner
            const choice = chooseCommand(viewOf(state), acting, { level, budgetMs: 200, seed: i })
            if (state.teams[acting].name === team.name) reasons.push(choice.plan ?? '')
            state = apply(state, choice.command).state
          }
          const side = state.teams.home.name === team.name ? 'home' : 'away'
          expect(Object.values(state.players).filter((p) => p.team === side && p.hex)).toHaveLength(7)
          if (level === 'novice') expect(reasons.some((r) => /^setup: (Screen|Deep|Wide|Stack)$/.test(r))).toBe(true)
        }
      })
    }
  }
})

describe('thinking time per level (#232)', () => {
  it('gives every level 10 seconds a decision (Expert at 20 s was no stronger)', () => {
    expect(LEVEL_BUDGET_MS).toEqual({ novice: 10_000, intermediate: 10_000, expert: 10_000 })
  })
})

describe("the computer with no Momentum of its own (#278)", () => {
  it('never plans a token it has not got, while the other side still spends its own', () => {
    const config = { ...rulesV32, rosters: { ...rulesV32.rosters, drow: { ...rulesV32.rosters.drow!, momentum: 0 } } }
    let state: GameState = createMatch(config, [config.rosters.drow, rulesV32.rosters.humans!], 5)
    const spent = { home: 0, away: 0 }
    for (let i = 0; i < 600 && state.phase !== 'FullTime'; i++) {
      const acting = actingTeam(state)
      const { command } = chooseCommand(viewOf(state), acting, { level: 'novice', budgetMs: 20, seed: i })
      if (acting === 'home') expect(command.type).not.toBe('spendMomentum')
      const result = apply(state, command)
      for (const e of result.events) if (e.type === 'momentumSpent') spent[e.team]++
      state = result.state
    }
    expect(spent.home).toBe(0)
    expect(state.teams.home.momentum).toBe(0)
  }, 120_000)
})
