import { apply, type Command, createMatch, fromColRow, type GameEvent, rulesV10, rulesV23, rulesV24, rulesV33, forcedRng, type GameState } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import { ANIMS, bySheet, CELEBRATIONS, cuesOf, finaleOf, FRAME_MS, FRAMES, frameId, HOLD_MS, ONCE_MS, phaseOf, RUNNING_MS, sheetFor, spriteFrame, withCues } from './sprites'

const standing = { status: 'standing', winded: false } as const
/** A moment that's the start of a loop: 60 frames in. */
const NOW = 60 * FRAME_MS

describe('sheetFor: a player draws from art/sprites/<team>/<colour>/<position>.png', () => {
  const sheets = bySheet({
    '../../../art/sprites/orcs/blue/brute.png': 'orc-brute-blue',
    '../../../art/sprites/orcs/blue/lineman.png': 'orc-lineman-blue',
    '../../../art/sprites/orcs/red/lineman.png': 'orc-lineman-red',
    '../../../art/sprites/orcs/source/lineman.png': 'not a colour',
  })
  const { orcs, humans } = rulesV24.rosters as Record<'orcs' | 'humans', (typeof rulesV24.rosters)[string]>
  const file = { rosters: [orcs!, orcs!] as const }
  const player = (id: string) => createMatch(rulesV24, [orcs!, orcs!], 1).players[id]!

  it('home in red, away in blue', () => {
    expect(sheetFor(file, player('home-lineman-1'), sheets)).toBe('orc-lineman-red')
    expect(sheetFor(file, player('away-lineman-1'), sheets)).toBe('orc-lineman-blue')
  })

  it('home in blue while the team has no red sheet for him', () => {
    expect(sheetFor(file, player('home-brute-1'), sheets)).toBe('orc-brute-blue')
  })

  it('none for a position or team without a sheet: the initials token', () => {
    expect(sheetFor(file, player('home-blitzer-1'), sheets)).toBeNull()
    expect(sheetFor({ rosters: [humans!, humans!] }, player('home-lineman-1'), sheets)).toBeNull()
  })

  it('finds a renamed position under its new id (black-orc is brute)', () => {
    const rosters = [rulesV10.rosters.orcs!, rulesV10.rosters.elves!] as const
    const blackOrc = createMatch(rulesV10, [...rosters], 1).players['home-black-orc-1']!
    expect(blackOrc.position).toBe('black-orc')
    expect(sheetFor({ rosters: [...rosters] }, blackOrc, sheets)).toBe('orc-brute-blue')
  })

  it('has every team in blue and red in the app', () => {
    const real = bySheet(import.meta.glob<string>('../../../art/sprites/*/*/*.png', { eager: true, import: 'default', query: '?url' }))
    expect(Object.keys(real).sort()).toEqual(['amazons', 'drow', 'dwarves', 'elves', 'humans', 'lizards', 'orcs', 'ratmen', 'undead'])
    expect(Object.keys(real.orcs!.blue!).sort()).toEqual(['blitzer', 'brute', 'lineman', 'thrower'])
    expect(Object.keys(real.elves!.blue!).sort()).toEqual(['catcher', 'dancer', 'lineman', 'thrower'])
    expect(Object.keys(real.dwarves!.blue!).sort()).toEqual(['blocker', 'guard', 'runner', 'troll-slayer'])
    expect(Object.keys(real.drow!.blue!).sort()).toEqual(['blitzer', 'lineman', 'runner', 'witch'])
    expect(Object.keys(real.undead!.blue!).sort()).toEqual(['blitzer', 'ghoul', 'lineman', 'mummy'])
    expect(Object.keys(real.lizards!.blue!).sort()).toEqual(['gecko', 'shaman', 'warrior'])
    expect(Object.keys(real.amazons!.blue!).sort()).toEqual(['blitzer', 'guard', 'lineman', 'thrower'])
    // And every team in red.
    expect(Object.keys(real.lizards!.red!).sort()).toEqual(['gecko', 'shaman', 'warrior'])
    expect(Object.keys(real.amazons!.red!).sort()).toEqual(['blitzer', 'guard', 'lineman', 'thrower'])
    expect(Object.keys(real.dwarves!.red!).sort()).toEqual(['blocker', 'guard', 'runner', 'troll-slayer'])
    expect(Object.keys(real.drow!.red!).sort()).toEqual(['blitzer', 'lineman', 'runner', 'witch'])
    expect(Object.keys(real.undead!.red!).sort()).toEqual(['blitzer', 'ghoul', 'lineman', 'mummy'])
    expect(Object.keys(real.orcs!.red!).sort()).toEqual(['blitzer', 'brute', 'lineman', 'thrower'])
    expect(Object.keys(real.elves!.red!).sort()).toEqual(['catcher', 'dancer', 'lineman', 'thrower'])
    expect(Object.keys(real.humans!.red!).sort()).toEqual(['blitzer', 'catcher', 'lineman', 'thrower'])
    expect(Object.keys(real.humans!.blue!).sort()).toEqual(['blitzer', 'catcher', 'lineman', 'thrower'])
    expect(Object.keys(real.ratmen!.blue!).sort()).toEqual(['blitzer', 'lineman', 'runner', 'thrower'])
    expect(Object.keys(real.ratmen!.red!).sort()).toEqual(['blitzer', 'lineman', 'runner', 'thrower'])
  })
})

describe('cuesOf: what a command starts', () => {
  const h = { q: 0, r: 0 }
  const cues = (events: GameEvent[]) => Object.fromEntries(Object.entries(cuesOf(events, NOW)).map(([id, c]) => [id, c.anim]))

  it('running for a step, a Disengage or a follow-up, for a little longer than a step', () => {
    expect(cues([{ type: 'moved', playerId: 'a', path: [h] }, { type: 'disengaged', playerId: 'b', to: h }, { type: 'followedUp', playerId: 'c', to: h }])).toEqual({ a: 'running', b: 'running', c: 'running' })
    expect(cuesOf([{ type: 'moved', playerId: 'a', path: [h] }], NOW).a).toEqual({ anim: 'running', start: NOW, ms: RUNNING_MS })
  })

  it('a step says which way he runs: left or right across the pitch', () => {
    const at = (col: number, row: number) => fromColRow({ col, row })
    const facing = (from: [number, number], to: [number, number]) => cuesOf([{ type: 'moved', playerId: 'a', path: [at(...from), at(...to)] }], NOW).a!.facing
    expect(facing([9, 5], [10, 5])).toBe('right')
    expect(facing([9, 5], [8, 5])).toBe('left')
    // Up or down a row, he still goes half a hex one way or the other.
    expect(facing([9, 5], [9, 4])).toBe('right')
    expect(facing([9, 5], [8, 6])).toBe('left')
    // A Leap: two hexes at once.
    expect(facing([10, 5], [8, 5])).toBe('left')
  })

  it('the attacker blocks facing the player he blocks, left or right', () => {
    const at = (col: number, row: number) => fromColRow({ col, row })
    const facing = (attacker: [number, number], defender: [number, number]) => {
      const before = {
        players: { att: { hex: at(...attacker) }, def: { hex: at(...defender) } },
        pending: { data: { attackerId: 'att', defenderId: 'def', attack: 3, defence: 3 } },
      } as unknown as Parameters<typeof cuesOf>[2]
      return cuesOf([{ type: 'blockChosen', attackerId: 'att', choice: 'shove' }], NOW, before).att
    }
    expect(facing([9, 5], [10, 5])).toMatchObject({ anim: 'blocking', facing: 'right' })
    expect(facing([9, 5], [8, 5])).toMatchObject({ anim: 'blocking', facing: 'left' })
    expect(facing([9, 5], [8, 4])).toMatchObject({ anim: 'blocking', facing: 'left' })
    // Without the position before, he blocks facing his usual way.
    expect(cuesOf([{ type: 'blockChosen', attackerId: 'att', choice: 'shove' }], NOW).att!.facing).toBeUndefined()
  })

  it('a real block through the engine: the Orc right of the Elf blocks facing left', () => {
    const at = (col: number, row: number) => fromColRow({ col, row })
    let state = createMatch(rulesV23, [rulesV23.rosters.orcs!, rulesV23.rosters.elves!], 1)
    state.players['home-blitzer-1']!.hex = at(10, 5)
    state.players['away-lineman-1']!.hex = at(9, 5)
    for (const id of ['home-blitzer-1', 'away-lineman-1']) state.players[id]!.status = 'standing'
    Object.assign(state, { pending: null, phase: 'Round', round: 1, kickingTeam: 'away', openingKicker: 'away', firstGo: 'home', turnOwner: 'home' })
    for (const command of [
      { type: 'activate', playerId: 'home-blitzer-1', action: 'block' },
      { type: 'block', targetId: 'away-lineman-1' },
    ] as Command[])
      state = apply(state, command).state
    if (state.pending?.kind === 'blocking.brace') state = apply(state, { type: 'decide', choice: 'no' }).state
    expect(state.pending?.kind).toBe('blocking.shoveOrTackle')
    const { events } = apply(state, { type: 'decide', choice: 'shove' })
    expect(cuesOf(events, NOW, state)['home-blitzer-1']).toMatchObject({ anim: 'blocking', facing: 'left' })
  })

  it('a Shove: the attacker blocks, the defender stumbles', () => {
    expect(
      cues([
        { type: 'blockChosen', attackerId: 'att', choice: 'shove' },
        { type: 'pushed', playerId: 'def', from: h, to: h },
      ]),
    ).toEqual({ att: 'blocking', def: 'stumbling' })
  })

  it('a Tackle that knocks him down: he falls, though he was pushed first', () => {
    expect(
      cues([
        { type: 'blockChosen', attackerId: 'att', choice: 'tackle' },
        { type: 'pushed', playerId: 'def', from: h, to: h },
        { type: 'knockedDown', playerId: 'def' },
      ]),
    ).toEqual({ att: 'blocking', def: 'falling' })
  })

  it('a Tackle that misses: only the attacker blocks, the defender keeps standing', () => {
    expect(cues([{ type: 'blockChosen', attackerId: 'att', choice: 'tackle' }])).toEqual({ att: 'blocking' })
  })

  it('victory for the scorer, once', () => {
    expect(cuesOf([{ type: 'touchdown', playerId: 's', team: 'home' }], NOW).s).toEqual({ anim: 'victory', start: NOW, ms: ONCE_MS })
  })
})

describe('spriteFrame: the animation, row and frame now', () => {
  const row = (anim: (typeof ANIMS)[number]) => ANIMS.indexOf(anim)

  it('idle, looping in time, shifted by his phase; winded in its place while winded', () => {
    expect(spriteFrame(standing, undefined, NOW, 0)).toEqual({ anim: 'idle', row: 0, frame: 0 })
    expect(spriteFrame(standing, undefined, NOW + FRAME_MS, 0)).toEqual({ anim: 'idle', row: 0, frame: 1 })
    expect(spriteFrame(standing, undefined, NOW, 2 * FRAME_MS)).toEqual({ anim: 'idle', row: 0, frame: 2 })
    expect(spriteFrame({ status: 'standing', winded: true }, undefined, NOW, 3 * FRAME_MS)).toEqual({ anim: 'winded', row: row('winded'), frame: 3 })
  })

  it('players are out of step: each has his own phase, the same every time', () => {
    const ids = ['home-lineman-1', 'home-lineman-2', 'home-blitzer-1', 'away-lineman-1', 'away-dancer-1', 'away-catcher-2', 'home-brute-1']
    const phases = ids.map(phaseOf)
    for (const phase of phases) expect(phase).toBeGreaterThanOrEqual(0)
    for (const phase of phases) expect(phase).toBeLessThan(ONCE_MS)
    expect(ids.map(phaseOf)).toEqual(phases)
    // At one moment they don't all show the same idle frame.
    expect(new Set(phases.map((p) => spriteFrame(standing, undefined, NOW, p).frame)).size).toBeGreaterThan(1)
  })

  it('lying, the fall held on its last frame, while prone or stunned', () => {
    for (const status of ['prone', 'stunned'] as const) expect(spriteFrame({ status, winded: false }, undefined, NOW, 5)).toEqual({ anim: 'falling', row: row('falling'), frame: 3 })
  })

  it('a cue plays once, frame by frame from its start, then he goes back', () => {
    const cue = { anim: 'blocking' as const, start: NOW, ms: ONCE_MS }
    expect([0, 1, 2, 3].map((i) => spriteFrame(standing, cue, NOW + i * FRAME_MS + 1, 99).frame)).toEqual([0, 1, 2, 3])
    expect(spriteFrame(standing, cue, NOW + FRAME_MS, 99).anim).toBe('blocking')
    expect(spriteFrame(standing, cue, NOW + ONCE_MS + 1, 0)).toEqual({ anim: 'idle', row: 0, frame: 0 })
  })

  it('running loops while its cue lasts', () => {
    const cue = { anim: 'running' as const, start: NOW, ms: RUNNING_MS }
    expect(spriteFrame(standing, cue, NOW + 100, FRAME_MS)).toEqual({ anim: 'running', row: row('running'), frame: 1 })
  })

  it('a fall ends lying: the cue, then the held last frame', () => {
    const cue = { anim: 'falling' as const, start: NOW, ms: ONCE_MS }
    expect(spriteFrame({ status: 'prone', winded: false }, cue, NOW + 1, 0)).toMatchObject({ anim: 'falling', frame: 0 })
    expect(spriteFrame({ status: 'prone', winded: false }, cue, NOW + ONCE_MS + 1, 0)).toMatchObject({ anim: 'falling', frame: 3 })
  })

  it('a sheet without the row shows idle in its place', () => {
    const cue = { anim: 'stumbling' as const, start: NOW, ms: ONCE_MS }
    expect(spriteFrame(standing, cue, NOW + 1, 0, { rows: 6 })).toMatchObject({ anim: 'stumbling', row: 0 })
  })

  it('with reduced motion nothing loops: the first frame, or lying at once', () => {
    expect(spriteFrame(standing, undefined, NOW, 3, { reducedMotion: true }).frame).toBe(0)
    expect(spriteFrame(standing, { anim: 'running', start: NOW, ms: RUNNING_MS }, NOW + 100, 3, { reducedMotion: true }).frame).toBe(0)
    expect(spriteFrame({ status: 'prone', winded: false }, { anim: 'falling', start: NOW, ms: ONCE_MS }, NOW + 1, 3, { reducedMotion: true }).frame).toBe(3)
  })
})

describe('a successful Tackle: the defender stumbles back and falls at once', () => {
  /** An Orc Blitzer at (10,5) tackling an Elf Lineman at (9,5), the Tackle rolled a 9: the push hex is to be chosen. */
  function tackled(): GameState {
    const at = (col: number, row: number) => fromColRow({ col, row })
    let state = createMatch(rulesV23, [rulesV23.rosters.orcs!, rulesV23.rosters.elves!], 1)
    state.players['home-blitzer-1']!.hex = at(10, 5)
    state.players['away-lineman-1']!.hex = at(9, 5)
    Object.assign(state, { pending: null, phase: 'Round', round: 1, kickingTeam: 'away', openingKicker: 'away', firstGo: 'home', turnOwner: 'home' })
    state.teams.home.momentum = 0
    state.rng = forcedRng([9, 2, 1, 1, 1, 1])
    for (const command of [
      { type: 'activate', playerId: 'home-blitzer-1', action: 'block' },
      { type: 'block', targetId: 'away-lineman-1' },
    ] as Command[])
      state = apply(state, command).state
    if (state.pending?.kind === 'blocking.brace') state = apply(state, { type: 'decide', choice: 'no' }).state
    state = apply(state, { type: 'decide', choice: 'tackle' }).state
    expect(state.pending?.kind).toBe('blocking.push')
    return state
  }

  it('falls straight after the stumble, and lies there while the follow-up is asked', () => {
    const before = tackled()
    const push = apply(before, { type: 'decide', choice: before.pending!.choices[0]!.id })
    expect(push.state.pending?.kind).toBe('blocking.followUp')
    const cues = withCues({}, push.events, NOW, before)
    expect(cues['away-lineman-1']).toMatchObject({ anim: 'stumbling', then: 'falling', hold: true, ms: ONCE_MS * 2 })
    const lineman = push.state.players['away-lineman-1']!
    expect(lineman.status).toBe('standing')
    const shown = (t: number) => spriteFrame(lineman, cues['away-lineman-1'], t, 0)
    expect(shown(NOW + FRAME_MS * 1.5)).toMatchObject({ anim: 'stumbling', frame: 1 })
    expect(shown(NOW + ONCE_MS + FRAME_MS * 1.5)).toMatchObject({ anim: 'falling', frame: 1 })
    // Still standing as far as the engine knows, but lying while his coach's opponent decides.
    expect(shown(NOW + ONCE_MS * 2 + 5_000)).toMatchObject({ anim: 'falling', frame: FRAMES - 1 })
    // The cue is kept past its length while it's held.
    expect(withCues(cues, [], NOW + 10_000)['away-lineman-1']).toBeDefined()
    expect(withCues(cues, [], NOW + HOLD_MS + 1)['away-lineman-1']).toBeUndefined()

    // The follow-up decided: he's knocked down, and doesn't fall a second time.
    const later = NOW + 10_000
    const stay = apply(push.state, { type: 'decide', choice: push.state.pending!.choices.at(-1)!.id })
    expect(stay.events.map((e) => e.type)).toContain('knockedDown')
    const after = withCues(cues, stay.events, later, push.state)
    expect(after['away-lineman-1']).toMatchObject({ anim: 'stumbling', start: NOW, hold: false })
    expect(spriteFrame(stay.state.players['away-lineman-1']!, after['away-lineman-1'], later, 0)).toMatchObject({ anim: 'falling', frame: FRAMES - 1 })
  })

  it('a Shove only stumbles', () => {
    const cues = cuesOf([{ type: 'pushed', playerId: 'def', from: { q: 0, r: 0 }, to: { q: 1, r: 0 } }], NOW, { players: {}, pending: { kind: 'blocking.push', team: 'home', prompt: '', choices: [], data: { tackle: false, block: { defenderId: 'def' } } } } as never)
    expect(cues.def).toEqual({ anim: 'stumbling', start: NOW, ms: ONCE_MS })
  })

  it('pushed into the crowd: no fall on the pitch', () => {
    const cues = cuesOf([{ type: 'pushed', playerId: 'def', from: { q: 0, r: 0 }, to: null }], NOW, { players: {}, pending: { kind: 'blocking.push', team: 'home', prompt: '', choices: [], data: { tackle: true, block: { defenderId: 'def' } } } } as never)
    expect(cues.def).toEqual({ anim: 'stumbling', start: NOW, ms: ONCE_MS })
  })
})

describe('frameId (#286)', () => {
  it('names one pattern per sheet, row and frame, usable as an id', () => {
    const id = frameId('/assets/orcs red/blitzer-1a2b.png?x=1', 2, 3)
    expect(id).toMatch(/^[A-Za-z0-9-]+$/)
    expect(id).toMatch(/-2-3$/)
    expect(frameId('/a.png', 2, 3)).not.toBe(frameId('/b.png', 2, 3))
    expect(frameId('/a.png', 2, 3)).not.toBe(frameId('/a.png', 3, 2))
  })
})

describe('a failed Dodge trips him forward, face down (#315)', () => {
  /** An Orc Blitzer at (9,5) marked by an Elf Lineman at (10,5), moving: his Dodge to (8,5) rolls `faces`. */
  function marked(momentum = 0): GameState {
    const at = (col: number, row: number) => fromColRow({ col, row })
    const state = createMatch(rulesV33, [rulesV33.rosters.orcs!, rulesV33.rosters.elves!], 1)
    state.players['home-blitzer-1']!.hex = at(9, 5)
    state.players['away-lineman-1']!.hex = at(10, 5)
    Object.assign(state, { pending: null, phase: 'Round', round: 1, kickingTeam: 'away', firstGo: 'home', turnOwner: 'home' })
    state.teams.home.momentum = momentum
    return apply(state, { type: 'activate', playerId: 'home-blitzer-1', action: 'move' }).state
  }
  const dodge: Command = { type: 'move', to: fromColRow({ col: 8, row: 5 }), dodge: true }

  it('trips, facing the way he ran, then lies on the trip\'s last frame while he\'s down', () => {
    const state = marked()
    state.rng = forcedRng([2, 1, 1, 1, 1, 1])
    const result = apply(state, dodge)
    expect(result.events).toContainEqual({ type: 'knockedDown', playerId: 'home-blitzer-1' })
    const cue = cuesOf(result.events, NOW, state)['home-blitzer-1']!
    expect(cue).toMatchObject({ anim: 'tripping', ms: ONCE_MS, rest: true, facing: 'left' })
    const down = { status: 'prone', winded: false } as const
    expect(spriteFrame(down, cue, NOW + FRAME_MS + 1, 0)).toMatchObject({ anim: 'tripping', row: ANIMS.indexOf('tripping'), frame: 1 })
    // Long after: still face down, and the cue is kept.
    const later = NOW + 60_000
    expect(spriteFrame(down, cue, later, 0)).toMatchObject({ anim: 'tripping', frame: FRAMES - 1 })
    expect(withCues({ 'home-blitzer-1': cue }, [], later)['home-blitzer-1']).toBe(cue)
    // Up again: idle as usual.
    expect(spriteFrame(standing, cue, later, 0).anim).toBe('idle')
  })

  it('trips too when his coach turns down the re-roll', () => {
    const state = marked(1)
    state.rng = forcedRng([2, 1, 1, 1, 1, 1])
    const offered = apply(state, dodge).state
    expect(offered.pending?.choices.map((c) => c.id)).toContain('reroll')
    const result = apply(offered, { type: 'decide', choice: 'accept' })
    expect(result.events).toContainEqual({ type: 'knockedDown', playerId: 'home-blitzer-1' })
    expect(cuesOf(result.events, NOW, offered)['home-blitzer-1']).toMatchObject({ anim: 'tripping', rest: true })
    // Facing the way his Dodge ran, from that step's cue, long over by now.
    const ran = { anim: 'running' as const, start: 0, ms: RUNNING_MS, facing: 'left' as const }
    expect(withCues({ 'home-blitzer-1': ran }, result.events, NOW, offered)['home-blitzer-1']).toMatchObject({ anim: 'tripping', facing: 'left' })
  })

  it('a knock-down that isn\'t a failed Dodge or Leap still falls', () => {
    const events: GameEvent[] = [
      { type: 'rolled', test: 'Dodge', target: 6, modifiers: [], natural: 8, success: true, playerId: 'home-blitzer-1' },
      { type: 'knockedDown', playerId: 'home-blitzer-1' },
    ]
    expect(cuesOf(events, NOW)['home-blitzer-1']).toMatchObject({ anim: 'falling' })
    expect(cuesOf([{ type: 'knockedDown', playerId: 'away-lineman-1' }], NOW)['away-lineman-1']).toMatchObject({ anim: 'falling' })
  })

  it('a failed Leap trips him too', () => {
    const events: GameEvent[] = [
      { type: 'rolled', test: 'Leap', target: 3, modifiers: [], natural: 1, success: false, playerId: 'away-dancer-1' },
      { type: 'knockedDown', playerId: 'away-dancer-1' },
    ]
    expect(cuesOf(events, NOW)['away-dancer-1']).toMatchObject({ anim: 'tripping', rest: true })
  })

  it('with reduced motion he lies face down at once', () => {
    const cue = { anim: 'tripping' as const, start: NOW, ms: ONCE_MS, rest: true as const }
    expect(spriteFrame({ status: 'prone', winded: false }, cue, NOW + 1, 0, { reducedMotion: true })).toMatchObject({ anim: 'tripping', frame: FRAMES - 1 })
  })
})

describe('a fouled player heaves on the ground, then lies face up (#315)', () => {
  it('cues the foul reaction for the player fouled, which replaces lying face down after a trip', () => {
    const tripped = { anim: 'tripping' as const, start: 0, ms: ONCE_MS, rest: true as const }
    const cues = withCues({ 'away-lineman-1': tripped }, [{ type: 'fouled', playerId: 'home-lineman-1', targetId: 'away-lineman-1' }], NOW)
    const cue = cues['away-lineman-1']!
    expect(cue).toMatchObject({ anim: 'fouled', ms: ONCE_MS })
    expect(cue.rest).toBeUndefined()
    const down = { status: 'prone', winded: false } as const
    expect(spriteFrame(down, cue, NOW + FRAME_MS + 1, 0)).toMatchObject({ anim: 'fouled', row: ANIMS.indexOf('fouled'), frame: 1 })
    // Over: lying face up, the fall's last frame.
    expect(spriteFrame(down, cue, NOW + ONCE_MS + 1, 0)).toMatchObject({ anim: 'falling', frame: FRAMES - 1 })
  })
})

describe('disappointment: sent off, and the losers at full time', () => {
  const at = (col: number, row: number) => fromColRow({ col, row })
  const ended = (winner: 'home' | 'away' | 'draw'): GameEvent => ({ type: 'matchEnded', score: { home: 1, away: 0 }, winner })
  /** Two Orcs and an Elf on the pitch, one Elf in the reserves. */
  function lineup(): Pick<GameState, 'players' | 'pending'> {
    const state = createMatch(rulesV24, [rulesV24.rosters.orcs!, rulesV24.rosters.elves!], 1)
    for (const p of Object.values(state.players)) p.hex = null
    state.players['home-lineman-1']!.hex = at(9, 5)
    state.players['home-blitzer-1']!.hex = at(9, 6)
    state.players['away-lineman-1']!.hex = at(10, 5)
    return state
  }

  it('is the last row of every sheet', () => {
    expect(ANIMS.at(-1)).toBe('disappointment')
    expect(ANIMS.indexOf('disappointment')).toBe(9)
  })

  it('a fouler sent off slumps, then holds the last frame though he is out of the match', () => {
    const cue = cuesOf([{ type: 'ejected', playerId: 'f' }], NOW).f!
    expect(cue).toEqual({ anim: 'disappointment', start: NOW, ms: ONCE_MS, holdLast: true })
    const ejected = { status: 'ejected', winded: false } as const
    expect(spriteFrame(ejected, cue, NOW + FRAME_MS + 1, 0)).toEqual({ anim: 'disappointment', row: 9, frame: 1 })
    expect(spriteFrame(ejected, cue, NOW + 10 * ONCE_MS, 0)).toEqual({ anim: 'disappointment', row: 9, frame: FRAMES - 1 })
    // Kept while he fades, long after it has played.
    expect(withCues({ f: cue }, [], NOW + 10 * ONCE_MS).f).toEqual(cue)
  })

  it('with reduced motion he slumps at once', () => {
    const cue = { anim: 'disappointment' as const, start: NOW, ms: ONCE_MS, holdLast: true as const }
    expect(spriteFrame(standing, cue, NOW + 1, 0, { reducedMotion: true }).frame).toBe(FRAMES - 1)
  })

  it('at full time the winners celebrate three times and the losers slump', () => {
    const cues = cuesOf([ended('home')], NOW, lineup())
    expect(Object.keys(cues).sort()).toEqual(['away-lineman-1', 'home-blitzer-1', 'home-lineman-1'])
    expect(cues['home-lineman-1']).toEqual({ anim: 'victory', start: NOW, ms: ONCE_MS * CELEBRATIONS, repeat: CELEBRATIONS })
    expect(cues['away-lineman-1']).toMatchObject({ anim: 'disappointment', holdLast: true })
    // The celebration's frames go round three times, then he's back to idle.
    const cue = cues['home-lineman-1']!
    const frames = Array.from({ length: FRAMES * CELEBRATIONS }, (_, i) => spriteFrame(standing, cue, NOW + i * FRAME_MS + 1, 0))
    expect(frames.map((f) => f.frame)).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3])
    expect(new Set(frames.map((f) => f.anim))).toEqual(new Set(['victory']))
    expect(spriteFrame(standing, cue, NOW + ONCE_MS * CELEBRATIONS + 1, 0).anim).toBe('idle')
  })

  it('a draw: neither', () => {
    expect(cuesOf([ended('draw')], NOW, lineup())).toEqual({})
  })

  it('finaleOf: where each stood at the whistle, not one hurt or sent off by the last command', () => {
    const before = lineup()
    expect(finaleOf(before, [])).toBeNull()
    expect(finaleOf(before, [ended('home')])).toEqual({ 'home-lineman-1': at(9, 5), 'home-blitzer-1': at(9, 6), 'away-lineman-1': at(10, 5) })
    const hurt: GameEvent = { type: 'injured', playerId: 'away-lineman-1', result: 'out' }
    expect(Object.keys(finaleOf(before, [hurt, { type: 'ejected', playerId: 'home-blitzer-1' }, ended('home')])!)).toEqual(['home-lineman-1'])
  })
})
