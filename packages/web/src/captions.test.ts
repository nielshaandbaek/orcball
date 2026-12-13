import { apply, type Command, createMatch, forcedRng, fromColRow, type GameEvent, type GameState, type MatchFile, rulesV16, seededRng } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import { type Caption, type CaptionTarget, captionText, flashesOf, nextCaption, noticeOf } from './captions'

const BLITZER = 'home-blitzer-1'
const THROWER = 'home-thrower-1'
const ELF = 'away-thrower-1'
const CATCHER = 'away-catcher-1'
const file = { rosters: [rulesV16.rosters.orcs!, rulesV16.rosters.elves!] } as unknown as MatchFile

/** Round 1 of a v16 match, Orcs to go, no Momentum, these players only, the dice forced. */
function scene(placements: Record<string, [number, number]>, faces: number[], carrier?: string): GameState {
  const state = createMatch(rulesV16, [rulesV16.rosters.orcs!, rulesV16.rosters.elves!], 1)
  for (const [id, [col, row]] of Object.entries(placements)) {
    state.players[id]!.hex = fromColRow({ col, row })
    state.players[id]!.status = 'standing'
  }
  Object.assign(state, { pending: null, phase: 'Round', round: 1, kickingTeam: 'away', openingKicker: 'away', firstGo: 'home', turnOwner: 'home' })
  state.teams.home.momentum = 0
  state.teams.away.momentum = 0
  if (carrier) state.ball = { hex: state.players[carrier]!.hex, carrier }
  state.rng = forcedRng(faces, seededRng(7))
  return state
}

/** Send the commands one by one; the caption and its text after each, and every flash. */
function play(state: GameState, commands: Command[], computerTarget: CaptionTarget | null = null) {
  let caption: Caption | null = null
  const texts: (string | null)[] = []
  const flashes: string[] = []
  for (const command of commands) {
    const { state: after, events } = apply(state, command)
    caption = nextCaption(caption, state, command, events, after, command.type === 'activate' ? computerTarget : null)
    texts.push(caption && captionText(caption, after, file))
    flashes.push(...flashesOf(state, events, after).map((f) => `${f.playerId}: ${f.text}`))
    state = after
  }
  return { texts, flashes, state }
}

describe('captions', () => {
  const blitz: Command[] = [
    { type: 'activate', playerId: BLITZER, action: 'blitz' },
    { type: 'move', to: fromColRow({ col: 8, row: 5 }) },
    { type: 'block', targetId: ELF },
    { type: 'decide', choice: 'tackle' },
  ]

  it('name the action, then the target once chosen, and keep it through the block (#353)', () => {
    const { texts } = play(scene({ [BLITZER]: [7, 5], [ELF]: [9, 5] }, [9, 1, 1]), blitz)
    expect(texts.slice(0, 4)).toEqual(['Blitz', 'Blitz', 'Blitz → Thrower 1', 'Blitz → Thrower 1'])
  })

  it('flash a Shove for a moment, by the attacker', () => {
    const shove = [...blitz.slice(0, 3), { type: 'decide', choice: 'shove' } as Command]
    const { texts, flashes } = play(scene({ [BLITZER]: [7, 5], [ELF]: [9, 5] }, [9, 1, 1]), shove)
    expect(texts[3]).toBe('Blitz → Thrower 1')
    expect(flashes).toContain(`${BLITZER}: Shove`)
  })

  it("name the computer's target from the start, from its plan", () => {
    const { texts } = play(scene({ [BLITZER]: [7, 5], [ELF]: [9, 5] }, [9, 1, 1]), blitz.slice(0, 2), { playerId: ELF })
    expect(texts).toEqual(['Blitz → Thrower 1', 'Blitz → Thrower 1'])
  })

  it('go when the activation ends or is cancelled', () => {
    const { texts } = play(scene({ [BLITZER]: [7, 5] }, []), [
      { type: 'activate', playerId: BLITZER, action: 'move' },
      { type: 'cancelActivation' },
    ])
    expect(texts).toEqual(['Move', null])
  })

  it('name a pass by the player at the target, or by the hex', () => {
    const state = scene({ [THROWER]: [5, 5], [BLITZER]: [9, 5] }, [9, 9, 9, 9], THROWER)
    const { texts } = play(state, [{ type: 'activate', playerId: THROWER, action: 'pass' }], { hex: fromColRow({ col: 9, row: 5 }) })
    expect(texts).toEqual(['Pass → Blitzer 1'])
    const empty = play(scene({ [THROWER]: [5, 5] }, [], THROWER), [{ type: 'activate', playerId: THROWER, action: 'pass' }], { hex: fromColRow({ col: 9, row: 3 }) })
    expect(empty.texts).toEqual(['Pass → (9, 3)'])
  })
})

describe('flashes', () => {
  it('show a Dodge by the player it happened to; no "Down!", the label under him says so (#353)', () => {
    const state = scene({ [BLITZER]: [8, 5], [CATCHER]: [9, 5] }, [1, 1, 1, 1])
    state.turnOwner = 'away'
    const { flashes } = play(state, [
      { type: 'activate', playerId: CATCHER, action: 'move' },
      { type: 'move', to: fromColRow({ col: 10, row: 5 }), dodge: true },
    ])
    expect(flashes).toEqual([`${CATCHER}: Dodge ✗`])
    const ok = scene({ [BLITZER]: [8, 5], [CATCHER]: [9, 5] }, [9])
    ok.turnOwner = 'away'
    expect(play(ok, [{ type: 'activate', playerId: CATCHER, action: 'move' }, { type: 'move', to: fromColRow({ col: 10, row: 5 }), dodge: true }]).flashes).toEqual([`${CATCHER}: Dodge ✓`])
  })
})

describe('centre banners', () => {
  it("show the computer's Wait, not the human's", () => {
    const state = scene({ [BLITZER]: [7, 5], [ELF]: [12, 5] }, [])
    const { state: after, events } = apply(state, { type: 'wait' })
    expect(noticeOf(events, after, file, 'home')).toMatchObject({ title: 'Orcs wait', sub: 'Keeping their players for later in the round', team: 'home', long: true })
    expect(noticeOf(events, after, file, 'away')).toBeNull()
    expect(noticeOf(events, after, file, null)).toBeNull()
  })

  it("show the computer's Wait when it has no players left, too (#136)", () => {
    const state = scene({ [BLITZER]: [7, 5], [ELF]: [12, 5] }, [])
    const forced = [{ type: 'waited', team: 'home', forced: true }] as const
    expect(noticeOf(forced, state, file, 'home')).toMatchObject({ title: 'Orcs wait', sub: 'No players left to activate this round', long: true })
    expect(noticeOf(forced, state, file, 'away')).toBeNull()
  })

  it('show a double activation gained after a failure, and a touchdown first of all', () => {
    expect(noticeOf([{ type: 'doubleActivationGained', team: 'away', source: 'failure' }], scene({}, []), file, null)).toMatchObject({ title: 'Double activation', team: 'away' })
    expect(noticeOf([{ type: 'doubleActivationGained', team: 'away', source: 'momentum' }], scene({}, []), file, null)).toBeNull()
    const both = noticeOf(
      [
        { type: 'doubleActivationGained', team: 'away', source: 'failure' },
        { type: 'touchdown', playerId: BLITZER, team: 'home' },
      ],
      scene({ [BLITZER]: [7, 5] }, []),
      file,
      null,
    )
    expect(both).toEqual({ title: 'Touchdown!', sub: 'Orcs Blitzer 1 scores', team: 'home', score: 'Orcs 0 – 0 Elves' })
  })

  // #137: the score under a touchdown, the touchback, and full time.
  it('show the score under a touchdown, home first', () => {
    const state = scene({ [BLITZER]: [7, 5] }, [])
    state.teams.home.score = 1
    state.teams.away.score = 2
    expect(noticeOf([{ type: 'touchdown', playerId: BLITZER, team: 'home' }], state, file, null)).toMatchObject({ title: 'Touchdown!', score: 'Orcs 1 – 2 Elves' })
  })

  it('show a touchback and who gives the ball to a player', () => {
    expect(noticeOf([{ type: 'touchback', team: 'away' }], scene({}, []), file, null)).toEqual({ title: 'Touchback', sub: 'Elves give the ball to a player', team: 'away' })
  })

  it('show full time, the winner and the score, and keep it until tapped', () => {
    const state = scene({ [BLITZER]: [7, 5] }, [])
    state.teams.home.score = 1
    state.teams.away.score = 2
    const events = [
      { type: 'touchdown', playerId: BLITZER, team: 'home' },
      { type: 'matchEnded', score: { home: 1, away: 2 }, winner: 'away' },
    ] as const
    expect(noticeOf(events, state, file, null)).toEqual({ title: 'Full time', sub: 'Elves win 2–1', team: 'away', score: 'Orcs 1 – 2 Elves', final: true })
  })

  it('show a draw at full time in neither team’s colour', () => {
    const state = scene({}, [])
    state.teams.home.score = 1
    state.teams.away.score = 1
    expect(noticeOf([{ type: 'matchEnded', score: { home: 1, away: 1 }, winner: 'draw' }], state, file, null)).toMatchObject({ sub: 'A draw, 1–1', team: null, final: true })
  })
})

describe('a failed Tackle names what it came to (#351)', () => {
  /** The Blitzer blocking the Elf, and the events of the Tackle, made up. */
  function flashes(events: object[], pending: string | null = null): string[] {
    const before = scene({ [BLITZER]: [7, 5], [ELF]: [8, 5] }, [])
    before.activation = { playerId: BLITZER, action: 'block' } as GameState['activation']
    const after = { ...before, pending: pending ? ({ kind: pending, team: 'away', prompt: '', choices: [], data: null } as GameState['pending']) : null }
    return flashesOf(before, events as GameEvent[], after).map((f) => `${f.playerId}: ${f.text}`)
  }
  const tackle = (outcome: string) => ({ type: 'rolled', test: 'Tackle', success: false, natural: 1, target: 1, modifiers: [], playerId: BLITZER, opposed: { attacker: [1], defender: [9], outcome } })

  it('a push (missed: no turnover), both down, the attacker down, or nothing', () => {
    expect(flashes([tackle('shove')])).toEqual([`${BLITZER}: Tackle missed (push)`])
    expect(flashes([tackle('bothDown'), { type: 'knockedDown', playerId: BLITZER }, { type: 'knockedDown', playerId: ELF }])).toEqual([`${BLITZER}: Tackle failed (both down)`])
    expect(flashes([tackle('attackerDown'), { type: 'knockedDown', playerId: BLITZER }])).toEqual([`${BLITZER}: Tackle failed (attacker down)`])
    expect(flashes([tackle('nothing')])).toEqual([`${BLITZER}: Tackle failed (nothing happens)`])
  })

  it('a Pick-up reads like the other rolls (#353)', () => {
    const pickUp = (success: boolean) => ({ type: 'rolled', test: 'Pick-up', success, natural: 1, target: 1, modifiers: [], playerId: BLITZER })
    expect(flashes([pickUp(true)])).toEqual([`${BLITZER}: Pick-up ✓`])
    expect(flashes([pickUp(false)])).toEqual([`${BLITZER}: Pick-up ✗`])
  })

  it("the defender's call: nothing until he has made it, then what he chose", () => {
    expect(flashes([tackle('defenderWins')], 'blocking.missChoice')).toEqual([])
    expect(flashes([{ type: 'tackleMissChosen', team: 'away', choice: 'nothing' }])).toEqual([`${BLITZER}: Tackle failed (nothing happens)`])
    expect(flashes([{ type: 'tackleMissChosen', team: 'away', choice: 'bothDown' }, { type: 'knockedDown', playerId: BLITZER }])).toEqual([`${BLITZER}: Tackle failed (both down)`])
  })
})
