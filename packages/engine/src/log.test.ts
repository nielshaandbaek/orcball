import { describe, expect, it } from 'vitest'
import { EARLIER_CONFIG_HASHES, rulesV39, rulesV40 } from './config'
import { engine } from './default-engine'
import { fromColRow, toColRow } from './hex'
import { exportMatch, importMatch, type MatchFile, MatchFileError, newMatchFile, record, replay, replaySteps, undo, undoBlocked } from './log'
import { createMatch } from './match'
import type { Command, GameState } from './state'
import { TEST_CONFIG } from './rules/test-helpers'

const { orcs, elves } = TEST_CONFIG.rosters as Record<'orcs' | 'elves', (typeof TEST_CONFIG.rosters)[string]>
const SEED = 7

function start(): { file: MatchFile; state: GameState } {
  return { file: newMatchFile(TEST_CONFIG, [orcs, elves], SEED), state: createMatch(TEST_CONFIG, [orcs, elves], SEED) }
}

function play(log: { file: MatchFile; state: GameState }, ...commands: Command[]) {
  let { file, state } = log
  for (const command of commands) ({ file, state } = record(file, state, command, 1_000 + file.entries.length))
  return { file, state }
}

/**
 * A deterministic but busy match: set up a side (all seven) near the
 * halfway line, then pick spread-out legal commands, so moves, blocks, Dodges
 * and rolls all turn up.
 */
function pickCommand(state: GameState, i: number): Command | undefined {
  const legal = engine.legalCommands(state).filter((c) => c.type !== 'unplace')
  if (state.phase === 'Setup' && !state.pending) {
    const team = state.turnOwner
    const placed = Object.values(state.players).filter((p) => p.team === team && p.hex).length
    const end = legal.find((c) => c.type === 'endSetup')
    if (placed >= 3 && end) return end
    // Set up close to the halfway line, so the teams run into each other.
    const places = legal.filter((c) => c.type === 'place' && !state.players[c.playerId]!.hex)
    const fromHalfway = (c: Command) => (c.type === 'place' ? Math.abs(toColRow(c.hex).col - 9.5) : 99)
    return places.sort((a, b) => fromHalfway(a) - fromHalfway(b))[0]
  }
  return legal[(i * 7919) % legal.length]
}

function busyMatch(n: number) {
  let log = start()
  for (let i = 0; i < n; i++) {
    const command = pickCommand(log.state, i)
    if (!command) break
    log = play(log, command)
  }
  return log
}

const place = (playerId: string, col: number, row: number): Command => ({ type: 'place', playerId, hex: fromColRow({ col, row }) })
/** Both sides set up, the away team first, each with all seven: next is the kick. */
function setUpBoth(log: { file: MatchFile; state: GameState }) {
  for (;;) {
    const legal = engine.legalCommands(log.state)
    if (legal.some((c) => c.type === 'kick')) return log
    const next = legal.find((c) => c.type === 'endSetup') ?? legal.find((c) => c.type === 'place' && !log.state.players[c.playerId]!.hex)!
    log = play(log, next)
  }
}
const kickOff = (log: { file: MatchFile; state: GameState }) => play(setUpBoth(log), { type: 'kick', hex: fromColRow({ col: 5, row: 5 }) })

describe('match files', () => {
  it('hold the seed, the config id and hash, the rosters and every command with its events and time', () => {
    const log = play(start(), place('away-lineman-1', 12, 5))
    expect(log.file).toMatchObject({
      format: 'orcball-match/1',
      seed: SEED,
      configId: 'rules-test',
      configHash: log.state.configHash,
      rosters: [orcs, elves],
    })
    expect(log.file.entries).toEqual([
      { command: place('away-lineman-1', 12, 5), events: [expect.objectContaining({ type: 'placed' })], at: 1_000 },
    ])
  })

  it('load under a kept version’s hash from before #309 dropped the old switches, and no other', () => {
    const file = newMatchFile(rulesV40, [rulesV40.rosters.orcs!, rulesV40.rosters.humans!], SEED)
    const earlier = { ...file, configHash: EARLIER_CONFIG_HASHES['rules-v40']! }
    expect(importMatch(exportMatch(earlier), rulesV40).configHash).toBe(EARLIER_CONFIG_HASHES['rules-v40'])
    expect(() => importMatch(exportMatch(earlier), rulesV39)).toThrow(MatchFileError)
    expect(() => importMatch(exportMatch({ ...file, configHash: '00000000000000' }), rulesV40)).toThrow(MatchFileError)
  })

  it('refuse to record an illegal command', () => {
    expect(() => play(start(), { type: 'wait' })).toThrow(/Illegal command/)
  })
})

describe('replay', () => {
  it('rebuilds a state deep-equal to the live one', () => {
    const log = busyMatch(1500)
    const events = log.file.entries.flatMap((e) => e.events)
    // A whole match, with blocks, armour rolls and plenty of D10 tests on the way.
    expect(log.state.phase).toBe('FullTime')
    expect(events.filter((e) => e.type === 'blockDeclared').length).toBeGreaterThan(0)
    expect(events.filter((e) => e.type === 'armourRolled').length).toBeGreaterThan(0)
    expect(events.filter((e) => e.type === 'rolled').length).toBeGreaterThan(5)
    expect(replay(log.file, TEST_CONFIG)).toEqual(log.state)
  })

  it('can stop at any step', () => {
    let log = start()
    const states = [log.state]
    for (let i = 0; i < 40; i++) {
      log = play(log, pickCommand(log.state, i)!)
      states.push(log.state)
    }
    states.forEach((state, step) => expect(replay(log.file, TEST_CONFIG, step)).toEqual(state))
  })

  it('works from an exported and re-imported file', () => {
    const log = busyMatch(150)
    const again = importMatch(exportMatch(log.file), TEST_CONFIG)
    expect(again).toEqual(log.file)
    expect(replay(again, TEST_CONFIG)).toEqual(log.state)
  })

  it('refuses a config that does not match the hash', () => {
    const other = { ...TEST_CONFIG, movement: { ...TEST_CONFIG.movement, sprintBonus: 3 } }
    expect(() => replay(busyMatch(5).file, other)).toThrow(MatchFileError)
  })
})

describe('replaySteps (#188)', () => {
  it('keeps the state after every command, the same as replay stopped there', () => {
    const log = busyMatch(60)
    const steps = replaySteps(log.file, TEST_CONFIG)
    expect(steps.commands).toEqual(log.file.entries.map((e) => e.command))
    expect(steps.states).toHaveLength(log.file.entries.length + 1)
    for (const n of [0, 1, 30, log.file.entries.length]) expect(steps.states[n]).toEqual(replay(log.file, TEST_CONFIG, n))
    expect(steps.states.at(-1)).toEqual(log.state)
    expect(steps.events).toEqual(log.file.entries.map((e) => e.events))
  })

  it('skips undone commands', () => {
    const first = play(start(), place('away-lineman-1', 12, 5))
    const undone = undo(play(first, place('away-lineman-2', 13, 5)).file, TEST_CONFIG)
    const steps = replaySteps(undone.file, TEST_CONFIG)
    expect(steps.commands).toEqual([place('away-lineman-1', 12, 5)])
    expect(steps.states.at(-1)).toEqual(first.state)
  })

  it('refuses a config that does not match the hash', () => {
    const other = { ...TEST_CONFIG, movement: { ...TEST_CONFIG.movement, sprintBonus: 3 } }
    expect(() => replaySteps(busyMatch(5).file, other)).toThrow(MatchFileError)
  })
})

describe('undo', () => {
  // Away places two players: no dice used.
  const placed = () => {
    const first = play(start(), place('away-lineman-2', 13, 4))
    return { before: first, after: play(first, place('away-lineman-1', 12, 5)) }
  }

  it('drops the last command and rebuilds the state without it', () => {
    const { before, after } = placed()
    const undone = undo(after.file, TEST_CONFIG)
    expect(undone.state).toEqual(before.state)
    expect(undone.file.entries.at(-1)).toMatchObject({ command: place('away-lineman-1', 12, 5), undone: true })
  })

  it('keeps the undone command in the export, and replay skips it', () => {
    const { before, after } = placed()
    const undone = undo(after.file, TEST_CONFIG)
    const exported = importMatch(exportMatch(undone.file), TEST_CONFIG)
    expect(exported.entries).toHaveLength(2)
    expect(exported.entries[1]!.undone).toBe(true)
    expect(replay(exported, TEST_CONFIG)).toEqual(before.state)
  })

  it('is refused once the command has used the dice', () => {
    // Set up both sides and kick: the kick rolls its direction and distance.
    const log = kickOff(start())
    expect(undoBlocked(log.file, TEST_CONFIG)).toBe('Dice have been rolled, so this can’t be undone')
    expect(() => undo(log.file, TEST_CONFIG)).toThrow('Dice have been rolled, so this can’t be undone')
  })

  it('only goes back one action', () => {
    const { after } = placed()
    const once = undo(after.file, TEST_CONFIG)
    expect(undoBlocked(once.file, TEST_CONFIG)).toBe('Only the last action can be undone')
    // After a new action, that one can be undone.
    const next = play({ file: once.file, state: once.state }, place('away-lineman-1', 13, 5))
    expect(undoBlocked(next.file, TEST_CONFIG)).toBeNull()
  })

  it('can take back the last two commands together (#294)', () => {
    const first = play(start(), place('away-lineman-2', 13, 4))
    const two = play(first, place('away-lineman-1', 12, 5), place('away-thrower-1', 13, 6))
    expect(undoBlocked(two.file, TEST_CONFIG, 2)).toBeNull()
    const undone = undo(two.file, TEST_CONFIG, 2)
    expect(undone.state).toEqual(first.state)
    expect(undone.file.entries.slice(-2).every((e) => e.undone)).toBe(true)
    expect(undoBlocked(undone.file, TEST_CONFIG)).toBe('Only the last action can be undone')
    // Not when either of them rolled dice.
    const log = kickOff(start())
    expect(undoBlocked(log.file, TEST_CONFIG, 2)).toBe('Dice have been rolled, so this can’t be undone')
  })

  it('has nothing to undo at the start', () => {
    expect(undoBlocked(start().file, TEST_CONFIG)).toBe('Nothing to undo yet')
  })
})

describe('import', () => {
  it('rejects a file played with a different config, saying so', () => {
    const other = { ...TEST_CONFIG, movement: { ...TEST_CONFIG.movement, sprintBonus: 3 } }
    const json = exportMatch(busyMatch(5).file)
    expect(() => importMatch(json, other)).toThrow(/played with rule config rules-test \(hash [0-9a-f]+\), but the loaded config is rules-test \(hash [0-9a-f]+\)/)
  })

  it('rejects files that are not match files', () => {
    expect(() => importMatch('not json', TEST_CONFIG)).toThrow('This file is not valid JSON, so it is not a match file')
    expect(() => importMatch('{"format":"something-else"}', TEST_CONFIG)).toThrow(/This is not an OrcBall match file \(format: /)
    const missing = JSON.parse(exportMatch(start().file))
    delete missing.seed
    expect(() => importMatch(JSON.stringify(missing), TEST_CONFIG)).toThrow(/\(seed: /)
  })
})
