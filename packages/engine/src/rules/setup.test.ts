import { describe, expect, it } from 'vitest'

import { createEngine } from '../engine'
import { fromColRow, type Hex, toColRow } from '../hex'
import { createMatch } from '../match'
import { forcedRng } from '../rng'
import type { Command, GameEvent, GameState, TeamId } from '../state'
import { RULE_MODULES } from '.'
import { run, TEST_CONFIG } from './test-helpers'

const engine = createEngine(RULE_MODULES)
const h = (col: number, row: number): Hex => fromColRow({ col, row })
const cr = (hex: Hex | null) => (hex ? Object.values(toColRow(hex)) : null)
const { orcs, elves } = TEST_CONFIG.rosters as Record<'orcs' | 'elves', (typeof TEST_CONFIG.rosters)[string]>

// Home (Orcs) defends the left half, away (Elves) the right. In these tests
// away kicks off, so home receives in the left half.

/** A new match: no coin toss, the away team sets up to kick off (#194). */
function afterToss(rosters: [typeof orcs, typeof elves] = [orcs, elves]): GameState {
  return createMatch(TEST_CONFIG, rosters, 1)
}

const place = (playerId: string, col: number, row: number): Command => ({ type: 'place', playerId, hex: h(col, row) })
const endSetup: Command = { type: 'endSetup' }

/** Every player of a team placed, clear of the wide zones: away at the back of its half, home at the back of its own. */
function placeAll(state: GameState, team: TeamId): Command[] {
  const ids = Object.values(state.players).filter((p) => p.team === team).map((p) => p.id)
  const spots: [number, number][] = team === 'away' ? [[16, 3], [16, 4], [16, 5], [16, 6], [16, 7], [14, 4], [14, 6]] : [[3, 3], [3, 4], [3, 5], [3, 6], [3, 7], [5, 4], [5, 6]]
  return ids.map((id, i) => place(id, ...spots[i]!))
}

function option(state: GameState, command: Command) {
  return engine.availableCommands(state).find((o) => JSON.stringify(o.command) === JSON.stringify(command))
}

/** Ready to kick: away kicks, home has players at these hexes. Dice come from `faces`. */
function readyToKick(home: Record<string, [number, number]>, faces: number[]): GameState {
  const state = afterToss()
  for (const [id, [col, row]] of Object.entries(home)) state.players[id]!.hex = h(col, row)
  state.players['away-lineman-1']!.hex = h(14, 5)
  state.phase = 'KickOff'
  state.turnOwner = 'away'
  state.rng = forcedRng(faces)
  return state
}

const kick = (col: number, row: number): Command => ({ type: 'kick', hex: h(col, row) })
const ballPath = (events: GameEvent[]) =>
  events.flatMap((e) => (e.type === 'ballMoved' ? [[...cr(e.to)!, e.how]] : []))

describe('setup', () => {
  it('starts with the kicking team, placing its own players only', () => {
    const state = afterToss()
    const legal = engine.legalCommands(state)
    expect(legal.length).toBeGreaterThan(0)
    expect(legal.every((c) => c.type !== 'place' || c.playerId.startsWith('away-'))).toBe(true)
  })

  it('only allows hexes in the team’s own half', () => {
    const state = afterToss()
    expect(option(state, place('away-lineman-1', 12, 5))).toMatchObject({ available: true })
    expect(option(state, place('away-lineman-1', 5, 5))).toMatchObject({ available: false, reason: 'Set up in your own half' })
    // The right half starts at column 10 in every row.
    expect(option(state, place('away-lineman-1', 10, 5))).toMatchObject({ available: true })
    expect(option(state, place('away-lineman-1', 10, 4))).toMatchObject({ available: true })
  })

  it('never allows a halfway hex', () => {
    const state = afterToss()
    for (const row of [2, 4, 6, 8]) {
      expect(option(state, place('away-lineman-1', 9, row))).toMatchObject({
        available: false,
        reason: "Halfway hexes can't be used at setup",
      })
    }
  })

  it('gives every hex on the pitch to each player, legal or with a reason', () => {
    const state = afterToss()
    const forOne = engine.availableCommands(state).filter((o) => o.command.type === 'place' && o.command.playerId === 'away-lineman-1')
    expect(forOne).toHaveLength(158)
    expect(forOne.filter((o) => o.available)).toHaveLength(77)
  })

  it("doesn't allow two players on one hex", () => {
    const state = run(engine, afterToss(), place('away-lineman-1', 12, 5)).state
    expect(option(state, place('away-lineman-2', 12, 5))).toMatchObject({ available: false, reason: 'There is already a player there' })
  })

  it('allows at most one player per wide zone', () => {
    const state = run(engine, afterToss(), place('away-lineman-1', 12, 1)).state
    expect(option(state, place('away-lineman-2', 13, 2))).toMatchObject({
      available: false,
      reason: 'At most 1 player per wide zone',
    })
    // The other wide zone is separate, and the same player can move within it.
    expect(option(state, place('away-lineman-2', 13, 9))).toMatchObject({ available: true })
    expect(option(state, place('away-lineman-1', 13, 2))).toMatchObject({ available: true })
  })

  it('allows at most 7 players on the pitch', () => {
    const big = { ...orcs, positions: { lineman: { ...orcs.positions.lineman!, max: 9 } } }
    let state = afterToss([elves, big])
    state = run(engine, state, ...[1, 2, 3, 4, 5, 6, 7].map((n) => place(`away-lineman-${n}`, 14, n + 1))).state
    expect(option(state, place('away-lineman-8', 16, 5))).toMatchObject({
      available: false,
      reason: 'Already 7 players on the pitch',
    })
    // Someone already on the pitch can still move.
    expect(option(state, place('away-lineman-1', 16, 5))).toMatchObject({ available: true })
  })

  it('needs no minimum on the Line of Scrimmage', () => {
    const state = run(engine, afterToss(), ...placeAll(afterToss(), 'away')).state
    expect(option(state, endSetup)).toMatchObject({ available: true })
  })

  it('lets a player be moved or taken off again', () => {
    const placed = run(engine, afterToss(), place('away-lineman-1', 12, 5), place('away-lineman-1', 13, 5))
    expect(placed.state.players['away-lineman-1']!.hex).toEqual(h(13, 5))
    const off = run(engine, placed.state, { type: 'unplace', playerId: 'away-lineman-1' })
    expect(off.state.players['away-lineman-1']!.hex).toBeNull()
    expect(off.events).toEqual([{ type: 'unplaced', playerId: 'away-lineman-1' }])
  })

  it('needs all 7 on the pitch to finish (#200)', () => {
    expect(option(afterToss(), endSetup)).toMatchObject({ available: false, reason: 'Set up 7 more players' })
    expect(option(run(engine, afterToss(), place('away-lineman-1', 12, 5)).state, endSetup)).toMatchObject({ available: false, reason: 'Set up 6 more players' })
  })

  it('hands over to the receiving team, then to the kick', () => {
    const kicked = run(engine, afterToss(), ...placeAll(afterToss(), 'away'), endSetup)
    expect(kicked.state).toMatchObject({ phase: 'Setup', turnOwner: 'home' })
    const ready = run(engine, kicked.state, ...placeAll(kicked.state, 'home'), endSetup)
    expect(ready.state).toMatchObject({ phase: 'KickOff', turnOwner: 'away' })
    expect(ready.events).toContainEqual({ type: 'phaseChanged', from: 'Setup', to: 'KickOff' })
  })
})

describe('kick-off', () => {
  it("offers every hex in the receiver's half", () => {
    const state = readyToKick({ 'home-lineman-1': [5, 5] }, [])
    const kicks = engine.legalCommands(state).filter((c) => c.type === 'kick')
    expect(kicks).toHaveLength(77)
    expect(kicks.every((c) => c.type === 'kick' && toColRow(c.hex).col <= 9)).toBe(true)
    expect(kicks).not.toContainEqual(kick(9, 4))
  })

  it('deviates D6 direction × D6 hexes and is caught: round 1, receiving team first', () => {
    // Kick at (3,5), E for 2 → (5,5): the Orc lineman (AG 6+) catches on a 6.
    const state = readyToKick({ 'home-lineman-1': [5, 5] }, [1, 2, 2, 6])
    // His coach may let it bounce instead; he catches it.
    const { state: after, events } = run(engine, state, kick(3, 5), { type: 'decide', choice: 'catch' })
    expect(ballPath(events)).toEqual([
      [4, 5, 'kick'],
      [5, 5, 'kick'],
    ])
    expect(events).toContainEqual(expect.objectContaining({ type: 'rolled', test: 'Catch', natural: 6, success: true }))
    expect(after.ball.carrier).toBe('home-lineman-1')
    expect(after).toMatchObject({ phase: 'Round', round: 1, firstGo: 'home', turnOwner: 'home' })
  })

  it('bounces once from an empty hex and starts the round', () => {
    // Kick at (3,5), W for 1 → (2,5): empty, bounces SE to (2,6).
    const state = readyToKick({ 'home-lineman-1': [5, 5] }, [4, 1, 1, 2])
    const { state: after, events } = run(engine, state, kick(3, 5))
    expect(ballPath(events)).toEqual([
      [2, 5, 'kick'],
      [2, 6, 'bounce'],
    ])
    expect(after.ball).toEqual({ hex: h(2, 6), carrier: null })
    expect(after.phase).toBe('Round')
  })

  it('is a touchback if it lands on a halfway hex', () => {
    // Kick at (8,4), E for 1 → (9,4).
    const state = readyToKick({ 'home-lineman-1': [5, 5], 'home-thrower-1': [3, 3] }, [1, 1, 1])
    const { state: after, events } = run(engine, state, kick(8, 4))
    expect(events).toContainEqual({ type: 'touchback', team: 'home' })
    expect(after.pending).toMatchObject({ kind: 'kickOff.touchback', team: 'home' })
    expect(engine.legalCommands(after)).toEqual([
      { type: 'decide', choice: 'home-thrower-1' },
      { type: 'decide', choice: 'home-lineman-1' },
    ])
    const given = run(engine, after, { type: 'decide', choice: 'home-thrower-1' })
    expect(given.events).toContainEqual({ type: 'ballGiven', playerId: 'home-thrower-1' })
    expect(given.state.ball).toEqual({ hex: h(3, 3), carrier: 'home-thrower-1' })
    expect(given.state).toMatchObject({ phase: 'Round', round: 1, turnOwner: 'home' })
  })

  it('is a touchback if it goes out of bounds', () => {
    // Kick at (2,5), W for 3: off the pitch after (1,5).
    const state = readyToKick({ 'home-lineman-1': [5, 5] }, [4, 3, 3])
    const { state: after, events } = run(engine, state, kick(2, 5))
    expect(events).toContainEqual({ type: 'touchback', team: 'home' })
    expect(after.pending?.kind).toBe('kickOff.touchback')
  })

  it("is a touchback if it ends in the kicker's half", () => {
    // Kick at (9,5), E for 1 → (10,5); bounces E to (11,5).
    const state = readyToKick({ 'home-lineman-1': [5, 5] }, [1, 1, 1, 1])
    expect(run(engine, state, kick(9, 5)).state.pending?.kind).toBe('kickOff.touchback')
  })

  it("is fine if it lands in the kicker's half but bounces back", () => {
    // Kick at (9,5), E for 1 → (10,5); bounces W to (9,5), the receiver's half.
    const state = readyToKick({ 'home-lineman-1': [5, 5] }, [1, 1, 1, 4])
    const after = run(engine, state, kick(9, 5)).state
    expect(after.pending).toBeNull()
    expect(after.ball).toEqual({ hex: h(9, 5), carrier: null })
    expect(after.phase).toBe('Round')
  })

  it('is a touchback if a bounce goes out of bounds', () => {
    // Kick at (2,5), W for 1 → (1,5); bounces W, off the pitch.
    const state = readyToKick({ 'home-lineman-1': [5, 5] }, [4, 1, 1, 4])
    expect(run(engine, state, kick(2, 5)).state.pending?.kind).toBe('kickOff.touchback')
  })
})
