import { createMatch, type GameEvent, type GameState, rulesV40 } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import { beats, blockOpen, type SceneStep, splitEvents } from './scene'
import { ONCE_MS, RUNNING_MS } from './sprites'

const state = (): GameState => createMatch(rulesV40, [rulesV40.rosters.orcs!, rulesV40.rosters.elves!], 1)
const step = (events: GameEvent[]): SceneStep => ({ before: state(), command: { type: 'endActivation' }, events, after: state() })
const chosen: GameEvent = { type: 'blockChosen', attackerId: 'a', choice: 'tackle' }
const pushed: GameEvent = { type: 'pushed', playerId: 'd', from: { q: 0, r: 0 }, to: { q: 1, r: 0 } } as GameEvent
const followed: GameEvent = { type: 'followedUp', playerId: 'a', to: { q: 0, r: 0 } } as GameEvent
const down: GameEvent = { type: 'knockedDown', playerId: 'd' } as GameEvent

describe('a staged block (#336)', () => {
  it('swings first, then pushes once the swing is over, then follows up once the stumble is', () => {
    const list = beats([step([chosen]), step([pushed]), step([followed, down])])
    expect(list.map((b) => [b.at, b.events.map((e) => e.type)])).toEqual([
      [0, ['blockChosen']],
      [ONCE_MS, ['pushed']],
      [2 * ONCE_MS, ['followedUp', 'knockedDown']],
    ])
  })

  it('splits a command at the swing: what the block does comes after it, with the players as they were for the swing', () => {
    const s = step([chosen, pushed, down])
    const [swing, rest] = beats([s])
    expect(swing).toMatchObject({ at: 0, events: [chosen], after: s.before })
    expect(rest).toMatchObject({ at: ONCE_MS, events: [pushed, down], after: s.after })
  })

  it('takes no time for a step with nothing to show, such as a Brace', () => {
    const list = beats([step([]), step([chosen, pushed])])
    expect(list.map((b) => b.at)).toEqual([0, ONCE_MS])
  })

  it('runs a Frenzy follow-up before the second swing', () => {
    const list = beats([step([chosen, pushed]), step([followed, chosen])])
    expect(list.map((b) => [b.at, b.events.map((e) => e.type)])).toEqual([
      [0, ['blockChosen']],
      [ONCE_MS, ['pushed']],
      [2 * ONCE_MS, ['followedUp']],
      [2 * ONCE_MS + RUNNING_MS, ['blockChosen']],
    ])
  })

  it('keeps the armour and injury dice for after the block', () => {
    const armour = { type: 'armourRolled', playerId: 'd' } as GameEvent
    expect(splitEvents([chosen, armour, down])).toEqual({ now: [chosen, down], later: [armour] })
  })

  it('is open while a block decision or a re-roll waits', () => {
    const s = state()
    expect(blockOpen({ ...s, pending: null })).toBe(false)
    expect(blockOpen({ ...s, pending: { ...s.pending!, kind: 'blocking.followUp' } })).toBe(true)
    expect(blockOpen({ ...s, pending: { ...s.pending!, kind: 'gamble.reroll' } })).toBe(true)
    expect(blockOpen({ ...s, pending: { ...s.pending!, kind: 'ball.catch' } })).toBe(false)
  })
})
