import { describe, expect, it } from 'vitest'
import { rulesV36, rulesV37 } from '../config'
import { createEngine } from '../engine'
import { fromColRow, type Hex } from '../hex'
import type { Command, GameEvent, GameState } from '../state'
import { RULE_MODULES } from '.'
import { previewBlock } from './blocking'
import { run, scene } from './test-helpers'

// Rules v37 (#325): no Shove or Tackle choice. Every block is the opposed
// roll. The attacker's natural 1 knocks him down (both down against a natural
// 1); the defender's natural 10 is nothing happens. Otherwise the margin, with
// Block and Brace +1: +2 or more knocks the defender down, −1 to +1 is a
// Shove, −2 or less the defender's choice of both down or nothing (Juggernaut
// in a Blitz: a Shove).

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })
const ORC = 'home-black-orc-1'
const ELF = 'away-lineman-1'
const FAR_ELF = 'away-thrower-1'

type Options = { st?: number; elfSt?: number; skills?: string[]; momentum?: number; action?: 'block' | 'blitz'; at?: [number, number]; elfAt?: [number, number] }

/** The Orc about to block the Elf next to him, both ST 3 unless given; `faces` are the dice in order. */
function blocking(faces: number[], { st = 3, elfSt = 3, skills = [], momentum = 0, action = 'block', at = [5, 5], elfAt = [6, 5] }: Options = {}): GameState {
  const state = scene({ [ORC]: { col: at[0], row: at[1] }, [ELF]: { col: elfAt[0], row: elfAt[1] }, [FAR_ELF]: { col: 16, row: 8 } }, faces)
  state.config = rulesV37
  state.teams.home.momentum = momentum
  state.teams.away.momentum = 0
  Object.assign(state.players[ORC]!, { st, skills })
  Object.assign(state.players[ELF]!, { st: elfSt, skills: [] })
  return run(engine, state, { type: 'activate', playerId: ORC, action }).state
}
const decide = (choice: string): Command => ({ type: 'decide', choice })
const at = (col: number, row: number) => decide(`${h(col, row).q},${h(col, row).r}`)
/** Declare the block and roll it. */
const block = (state: GameState, ...more: Command[]) => run(engine, state, { type: 'block', targetId: ELF }, decide('tackle'), ...more)
const outcome = (events: GameEvent[]) => {
  const roll = events.find((e) => e.type === 'rolled' && e.opposed)
  return roll?.type === 'rolled' ? roll.opposed!.outcome : null
}
const downs = (events: GameEvent[]) => events.filter((e) => e.type === 'knockedDown').map((e) => e.type === 'knockedDown' && e.playerId)
const failed = (events: GameEvent[]) => events.some((e) => e.type === 'activationEnded' && e.failed)

describe('rules v37 config', () => {
  it('is v36 with blocking.marginTackle switched on', () => {
    const { id: _a, blocking: b37, ...rest37 } = rulesV37
    const { id: _b, blocking: b36, ...rest36 } = rulesV36
    expect(rulesV37.id).toBe('rules-v37')
    expect(rest37).toEqual(rest36)
    expect(b37).toEqual({ ...b36, marginTackle: true })
  })
})

describe('one roll, the margin decides (#325)', () => {
  it('offers no Shove: one button that rolls, with the chance of knocking him down', () => {
    const { state } = run(engine, blocking([]), { type: 'block', targetId: ELF })
    expect(state.pending?.kind).toBe('blocking.shoveOrTackle')
    expect(state.pending?.choices).toEqual([{ id: 'tackle', label: 'Block (36% down)' }])
  })

  it('+2 or more knocks the defender down', () => {
    const { state, events } = block(blocking([7, 5, 2, 2]), at(7, 5))
    expect(outcome(events)).toBe('success')
    expect(downs([...events])).toEqual([])
    expect(state.pending?.kind).toBe('blocking.followUp')
    const after = run(engine, state, decide('stay'))
    expect(downs(after.events)).toEqual([ELF])
  })

  it('−1 to +1 is a Shove: pushed, nobody down, no failure', () => {
    for (const faces of [[6, 5], [5, 5], [4, 5]]) {
      const { state, events } = block(blocking(faces), at(7, 5))
      expect(outcome(events)).toBe('shove')
      expect(events).toContainEqual({ type: 'pushed', playerId: ELF, from: h(6, 5), to: h(7, 5) })
      // The follow-up says what the block did (#351).
      expect(state.pending).toMatchObject({ kind: 'blocking.followUp', prompt: 'Tackle missed (push)!' })
      const after = run(engine, state, decide('stay'))
      expect(downs([...events, ...after.events])).toEqual([])
      expect(failed(after.events)).toBe(false)
    }
  })

  it('−2 or less: the defending coach chooses both down (a failure) or nothing', () => {
    const beaten = block(blocking([3, 5, 2, 2, 2, 2]))
    expect(outcome(beaten.events)).toBe('defenderWins')
    expect(beaten.state.pending).toMatchObject({ kind: 'blocking.missChoice', team: 'away' })
    const both = run(engine, beaten.state, decide('bothDown'))
    expect(downs(both.events).sort()).toEqual([ORC, ELF].sort())
    expect(failed(both.events)).toBe(true)
    const nothing = run(engine, beaten.state, decide('nothing'))
    expect(downs(nothing.events)).toEqual([])
    expect(failed(nothing.events)).toBe(false)
  })

  it('Block is only +1: at −2 the defender still chooses', () => {
    const { state, events } = block(blocking([2, 5], { skills: ['Block'] }))
    expect(outcome(events)).toBe('defenderWins')
    expect(state.pending?.kind).toBe('blocking.missChoice')
    expect(outcome(block(blocking([3, 5, 2, 2], { skills: ['Block'] }), at(7, 5)).events)).toBe('shove')
  })

  it("the attacker's natural 1 knocks him down, Block or not", () => {
    for (const skills of [[], ['Block']]) {
      const { events } = block(blocking([1, 5, 2, 2], { skills }))
      expect(outcome(events)).toBe('attackerDown')
      expect(downs(events)).toEqual([ORC])
      expect(failed(events)).toBe(true)
    }
  })

  it('a natural 1 against a natural 1 is both down, with no choice', () => {
    const { state, events } = block(blocking([1, 1, 2, 2, 2, 2]))
    expect(outcome(events)).toBe('bothDown')
    expect(downs(events).sort()).toEqual([ORC, ELF].sort())
    expect(failed(events)).toBe(true)
    expect(state.pending).toBeNull()
  })

  it("the defender's natural 10 is nothing happens, even against a 10 or Block; a Block action is over, not failed", () => {
    for (const [faces, skills] of [[[9, 10], []], [[10, 10], []], [[10, 10], ['Block']]] as [number[], string[]][]) {
      const { state, events } = block(blocking(faces, { skills }))
      expect(outcome(events)).toBe('nothing')
      expect(downs(events)).toEqual([])
      expect(state.activation).toBeNull()
      expect(failed(events)).toBe(false)
    }
  })

  it('a Shove result may push into the crowd at equal strength', () => {
    const { events } = block(blocking([5, 5, 3, 3, 3], { at: [17, 5], elfAt: [18, 5] }), decide('stay'))
    expect(outcome(events)).toBe('shove')
    expect(events).toContainEqual(expect.objectContaining({ type: 'pushed', playerId: ELF, to: null }))
  })

  it('a Momentum re-roll rolls both sides again, and turning it down stands by the result', () => {
    const missed = block(blocking([3, 5, 7, 5], { momentum: 1 }))
    expect(missed.state.pending?.kind).toBe('blocking.tackle')
    expect(outcome(run(engine, missed.state, decide('reroll')).events)).toBe('success')
    const accepted = run(engine, blocking([3, 5, 2, 2, 2, 2], { momentum: 1 }), { type: 'block', targetId: ELF }, decide('tackle'), decide('accept'))
    expect(accepted.state.pending?.kind).toBe('blocking.missChoice')
    expect(downs(run(engine, accepted.state, decide('bothDown')).events).sort()).toEqual([ORC, ELF].sort())
  })

  it('previews six outcomes that add up, 36% down at equal strength', () => {
    const state = blocking([])
    const odds = previewBlock(state, ELF)!
    const branches = odds.tackle.branches!
    expect(branches.map((b) => b.outcome).sort()).toEqual(['attackerDown', 'bothDown', 'defenderWins', 'nothing', 'shove', 'success'])
    expect(branches.find((b) => b.outcome === 'defenderWins')!.p).toBeCloseTo(0.21)
    expect(branches.find((b) => b.outcome === 'bothDown')!.p).toBeCloseTo(0.01)
    expect(branches.reduce((s, b) => s + b.p, 0)).toBeCloseTo(1)
    expect(odds.tackle.chance).toBeCloseTo(0.36)
    expect(odds.canShove).toBe(false)
  })
})

describe('skills with the margin roll (#325)', () => {
  it("Juggernaut in a Blitz: beaten by 2 or more is a Shove instead of the defender's choice; in a Block action it isn't", () => {
    const blitz = block(blocking([3, 6], { skills: ['Juggernaut'], action: 'blitz' }), at(7, 5))
    expect(outcome(blitz.events)).toBe('shove')
    expect(blitz.events).toContainEqual({ type: 'juggernaut', playerId: ORC, defenderId: ELF })
    expect(blitz.events).toContainEqual(expect.objectContaining({ type: 'pushed', playerId: ELF }))
    const plain = block(blocking([3, 6], { skills: ['Juggernaut'] }))
    expect(outcome(plain.events)).toBe('defenderWins')
  })

  it("Juggernaut doesn't change the natural 1, two natural 1s or the defender's natural 10", () => {
    const juggernaut = { skills: ['Juggernaut'], action: 'blitz' as const }
    expect(outcome(block(blocking([1, 5, 2, 2], juggernaut)).events)).toBe('attackerDown')
    expect(outcome(block(blocking([1, 1, 2, 2, 2, 2], juggernaut)).events)).toBe('bothDown')
    const ten = block(blocking([9, 10], juggernaut))
    expect(outcome(ten.events)).toBe('nothing')
    expect(ten.events.some((e) => e.type === 'juggernaut')).toBe(false)
  })

  it('Strip Ball: a Shove result that moves the carrier knocks the ball loose', () => {
    const state = blocking([5, 5, 3], { skills: ['Strip Ball'] })
    state.ball = { ...state.ball, carrier: ELF, hex: h(6, 5) }
    const { events } = block(state, at(7, 5), decide('stay'))
    expect(outcome(events)).toBe('shove')
    expect(events).toContainEqual({ type: 'ballStripped', playerId: ELF, attackerId: ORC })
  })

  it('Frenzy: after a Shove result he follows up and rolls again', () => {
    const { events } = block(blocking([5, 5, 7, 5, 2, 2], { skills: ['Frenzy'] }), at(7, 5), at(8, 5))
    expect(events.filter((e) => e.type === 'rolled' && e.opposed)).toHaveLength(2)
    expect(events).toContainEqual({ type: 'frenzy', playerId: ORC, defenderId: ELF })
    expect(downs(events)).toEqual([ELF])
  })
})
