import { apply, createMatch, fromColRow, type GameState, type Hex, hexEquals, neighbours, reachableHexes, rulesV10, rulesV11, rulesV21, rulesV37, rulesV40, stepKinds } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import { blockLabels, declaredOdds, routeOdds } from './odds'

const BLITZER = 'home-blitzer-1' // ST 3, Block
const ORC = 'home-lineman-1'
const ELF = 'away-lineman-1' // ST 3, TO 7, Brace
const ELF2 = 'away-lineman-2'

/** Round 1 of a v21 match, Orcs to go: the Blitzer next to an Elf Lineman, an Orc Lineman next to a prone Elf. */
function round(): GameState {
  const state = createMatch(rulesV21, [rulesV21.rosters.orcs!, rulesV21.rosters.elves!], 1)
  state.players[BLITZER]!.hex = fromColRow({ col: 5, row: 5 })
  state.players[ELF]!.hex = fromColRow({ col: 6, row: 5 })
  state.players[ORC]!.hex = fromColRow({ col: 5, row: 9 })
  state.players[ELF2]!.hex = fromColRow({ col: 6, row: 9 })
  state.players[ELF2]!.status = 'prone'
  Object.assign(state, { pending: null, phase: 'Round', round: 1, kickingTeam: 'away', openingKicker: 'away', firstGo: 'home', turnOwner: 'home' })
  return state
}

const activated = (playerId: string, action: 'block' | 'foul' | 'move') => apply(round(), { type: 'activate', playerId, action }).state

describe('declaredOdds (#180)', () => {
  it('gives a block its totals and Tackle chance, and the same if the defender Braces', () => {
    expect(declaredOdds(activated(BLITZER, 'block'), { type: 'block', targetId: ELF })).toEqual({
      label: 'Block',
      lines: ['Block: ST 3 against 3', 'With Brace: Shove (N/A), Tackle (50%)'],
      previews: [expect.objectContaining({ test: 'Tackle', chance: 0.6 }), expect.objectContaining({ test: 'Tackle if he Braces', chance: 0.5 })],
      choices: [
        { id: 'shove', label: 'Shove (100%)' },
        { id: 'tackle', label: 'Tackle (60%)' },
      ],
    })
  })

  it('in v37 (#325) offers one Block button, and every result on a bar, best for the attacker first (#334)', () => {
    const state = round()
    state.config = rulesV37
    state.players[BLITZER]!.skills = []
    state.players[ELF]!.skills = []
    const active = apply(state, { type: 'activate', playerId: BLITZER, action: 'block' }).state
    const declared = declaredOdds(active, { type: 'block', targetId: ELF })
    expect(declared).toMatchObject({ label: 'Block', lines: ['Block: ST 3 against 3'], choices: [{ id: 'tackle', label: 'Block' }] })
    expect(declared!.bars).toHaveLength(1)
    const [bar] = declared!.bars!
    expect(bar!.label).toBeUndefined()
    expect(bar!.segments.map((s) => `${s.name} ${Math.round(s.p * 100)}%`)).toEqual(['Down 36%', 'Shove 24%', 'Nothing 9%', 'Their call 21%', 'Both down 1%', 'He falls 9%'])
    expect(bar!.segments.reduce((sum, s) => sum + s.p, 0)).toBeCloseTo(1, 1)
  })

  it('in v37 shows a Brace as a second bar, not a line (#334)', () => {
    const state = round()
    state.config = rulesV37
    state.players[BLITZER]!.skills = []
    state.players[ELF]!.skills = ['Brace']
    const active = apply(state, { type: 'activate', playerId: BLITZER, action: 'block' }).state
    const declared = declaredOdds(active, { type: 'block', targetId: ELF })!
    expect(declared.lines).toEqual(['Block: ST 3 against 3'])
    expect(declared.bars!.map((b) => b.label)).toEqual([undefined, 'With Brace'])
    const down = (i: number) => declared.bars![i]!.segments.find((s) => s.outcome === 'success')?.p ?? 0
    expect(down(1)).toBeLessThan(down(0))
  })

  it('says a Frenzied attacker blocks again if the defender stays up (#213)', () => {
    const state = round()
    state.players[BLITZER]!.skills = ['Frenzy']
    state.players[ELF]!.activatedThisRound = true
    const active = apply(state, { type: 'activate', playerId: BLITZER, action: 'block' }).state
    expect(declaredOdds(active, { type: 'block', targetId: ELF })?.lines).toEqual(['Block: ST 3 against 3', 'Frenzy: blocks again if he stays up'])
  })

  it('says a Juggernaut\'s missed Tackle still pushes, in a Blitz only (#235)', () => {
    const state = round()
    state.players[BLITZER]!.skills = ['Juggernaut']
    state.players[ELF]!.activatedThisRound = true
    const blitz = apply(state, { type: 'activate', playerId: BLITZER, action: 'blitz' }).state
    expect(declaredOdds(blitz, { type: 'block', targetId: ELF })?.lines).toEqual(['Block: ST 3 against 3', 'Juggernaut: a missed Tackle still pushes him'])
    const blockAction = apply(state, { type: 'activate', playerId: BLITZER, action: 'block' }).state
    expect(declaredOdds(blockAction, { type: 'block', targetId: ELF })?.lines).toEqual(['Block: ST 3 against 3'])
  })

  it('warns that a Shove strips the carrier of a Strip Ball attacker, unless he has Sure Hands (#198)', () => {
    const state = round()
    state.players[BLITZER]!.skills = ['Strip Ball']
    state.players[ELF]!.activatedThisRound = true
    state.ball = { hex: state.players[ELF]!.hex, carrier: ELF }
    const active = apply(state, { type: 'activate', playerId: BLITZER, action: 'block' }).state
    expect(declaredOdds(active, { type: 'block', targetId: ELF })?.lines).toEqual(['Block: ST 3 against 3', 'Strip Ball: a Shove that moves him knocks the ball loose'])
    active.players[ELF]!.skills = ['Sure Hands']
    expect(declaredOdds(active, { type: 'block', targetId: ELF })?.lines).toEqual(['Block: ST 3 against 3'])
  })

  it('says a carrier with Dump-Off may pass the ball first (#225)', () => {
    const state = round()
    state.players[ELF]!.skills = ['Dump-Off']
    state.players[ELF]!.activatedThisRound = true
    state.players['away-catcher-1']!.hex = fromColRow({ col: 8, row: 5 })
    state.ball = { hex: state.players[ELF]!.hex, carrier: ELF }
    const active = apply(state, { type: 'activate', playerId: BLITZER, action: 'block' }).state
    expect(declaredOdds(active, { type: 'block', targetId: ELF })?.lines).toEqual(['Block: ST 3 against 3', 'Dump-Off: he may pass the ball first'])
    // Nobody within 3 hexes: nothing to say.
    active.players['away-catcher-1']!.hex = fromColRow({ col: 12, row: 5 })
    expect(declaredOdds(active, { type: 'block', targetId: ELF })?.lines).toEqual(['Block: ST 3 against 3'])
  })

  it('leaves out the Brace line when the defender can no longer Brace', () => {
    const state = activated(BLITZER, 'block')
    state.players[ELF]!.activatedThisRound = true
    expect(declaredOdds(state, { type: 'block', targetId: ELF })?.lines).toEqual(['Block: ST 3 against 3'])
  })

  it('gives a foul no question, and its button the armour chance and the fouler ejected (#351)', () => {
    expect(declaredOdds(activated(ORC, 'foul'), { type: 'foul', targetId: ELF2 })).toEqual({
      label: 'Foul',
      lines: [],
      previews: [{ test: 'Armour', target: 7, modifiers: [], chance: 0.4 }],
      risk: { armour: 0.4, ejected: 0.2 },
    })
  })

  it('has nothing for other commands, or a block he can’t make', () => {
    const state = activated(BLITZER, 'block')
    expect(declaredOdds(state, { type: 'block', targetId: ELF2 })).toBeNull()
    expect(declaredOdds(activated(BLITZER, 'move'), { type: 'move', to: fromColRow({ col: 4, row: 5 }) })).toBeNull()
  })
})

describe('blockLabels: the odds by each opponent he could block (#348)', () => {
  /** v37, no skills but those given: the Blitzer next to an Elf, another Elf three hexes off. */
  function v37(action: 'block' | 'blitz', elfSkills: string[] = []): GameState {
    const state = round()
    state.config = rulesV37
    for (const p of Object.values(state.players)) p.skills = []
    state.players[ELF]!.skills = elfSkills
    state.players[ELF2]!.status = 'standing'
    state.players[ELF2]!.hex = fromColRow({ col: 9, row: 5 })
    return apply(state, { type: 'activate', playerId: BLITZER, action }).state
  }
  const rounded = (labels: ReturnType<typeof blockLabels>) => labels.map((l) => ({ id: l.targetId, down: Math.round(l.down * 100), attacker: Math.round(l.attackerDown * 100), braced: l.braced }))

  it('in a Block: the defender down, and the attacker down with Both down counted in', () => {
    expect(rounded(blockLabels(v37('block')))).toEqual([{ id: ELF, down: 36, attacker: 10, braced: false }])
  })

  it('every result for the tooltip, best first', () => {
    const [label] = blockLabels(v37('block'))
    expect(label!.outcomes.map((o) => o.name)).toEqual(['Down', 'Shove', 'Nothing', 'Their call', 'Both down', 'He falls'])
  })

  it('against Brace: the odds if he Braces', () => {
    const plain = blockLabels(v37('block'))[0]!
    const braced = blockLabels(v37('block', ['Brace']))[0]!
    expect(braced.braced).toBe(true)
    expect(braced.down).toBeLessThan(plain.down)
  })

  it('in a Blitz: only the opponents next to him, not those he could walk up to', () => {
    expect(blockLabels(v37('blitz')).map((l) => l.targetId)).toEqual([ELF])
  })

  it('none before v37, nor on a Move', () => {
    expect(blockLabels(activated(BLITZER, 'block'))).toEqual([])
    const state = round()
    state.config = rulesV37
    expect(blockLabels(apply(state, { type: 'activate', playerId: BLITZER, action: 'move' }).state)).toEqual([])
  })
})

describe('routeOdds: the Dodges and the Pick-up on a route (#352, #358)', () => {
  const at = (col: number, row: number) => fromColRow({ col, row })
  /** The Blitzer on (5,5) on a Move, marked by an Elf on (6,5); a second Elf on `elf2`, standing. */
  function moving(config = rulesV40, elf2 = at(2, 2)): GameState {
    const state = round()
    state.config = config
    for (const p of Object.values(state.players)) p.skills = []
    state.players[ELF2]!.status = 'standing'
    state.players[ELF2]!.hex = elf2
    return apply(state, { type: 'activate', playerId: BLITZER, action: 'move' }).state
  }
  function odds(state: GameState, to: Hex) {
    const reach = reachableHexes(state, BLITZER).find((r) => hexEquals(r.hex, to))!
    return { reach, ...routeOdds(state, [state.players[BLITZER]!.hex!, ...reach.path], stepKinds(reach)) }
  }

  it('one Dodge: its chance on the hex it steps onto, as the engine would roll it', () => {
    const { reach, steps: dodges, all } = odds(moving(), at(3, 5))
    expect(dodges).toHaveLength(1)
    expect(dodges[0]!.hex).toEqual(reach.path[0])
    expect(dodges[0]!.chance).toBeGreaterThan(0)
    expect(dodges[0]!.chance).toBeLessThan(1)
    expect(all).toBeNull()
  })

  it('two Dodges: each worked out from the hex before it, and the chance of making both', () => {
    // The second Elf two hexes off: a hex past him takes a second Dodge.
    const state = moving(rulesV40, at(3, 5))
    const two = reachableHexes(state, BLITZER).find((r) => r.dodges === 2)!
    const { reach, steps: dodges, all } = odds(state, two.hex)
    expect(reach.dodges).toBe(2)
    expect(dodges).toHaveLength(2)
    expect(all).toBeCloseTo(dodges[0]!.chance * dodges[1]!.chance)
  })

  /** The ball loose next to the second Elf on (2,2), on a hex the Blitzer can reach without a Dodge. */
  function onBall(config = rulesV40, marked = true): { state: GameState; ball: Hex } {
    const state = moving(config, marked ? at(2, 2) : at(15, 2))
    const ball = neighbours(at(2, 2)).find((n) => reachableHexes(state, BLITZER).some((r) => hexEquals(r.hex, n) && r.dodges === 1))!
    state.ball = { hex: ball, carrier: null }
    return { state, ball }
  }

  it("the Pick-up of a marked ball: its chance on the ball's hex, counted with the Dodge (#358)", () => {
    const { state, ball } = onBall()
    const { steps, all } = odds(state, ball)
    // The Dodge out of the first Elf's tackle zone, then the Pick-up on the ball's hex.
    expect(steps.at(-1)!.hex).toEqual(ball)
    expect(steps.at(-1)!.chance).toBeGreaterThan(0)
    expect(steps.at(-1)!.chance).toBeLessThan(1)
    expect(all).toBeCloseTo(steps.reduce((p, s) => p * s.chance, 1))
  })

  it('no roll for an unmarked ball (#358)', () => {
    const { state, ball } = onBall(rulesV40, false)
    const { steps, all } = odds(state, ball)
    expect(steps.some((s) => hexEquals(s.hex, ball))).toBe(false)
    expect(all).toBeNull()
  })

  it('from v11 on; none before, where the Dodge still asks', () => {
    expect(odds(moving(rulesV11), at(3, 5)).steps).toHaveLength(1)
    expect(odds(moving(rulesV10), at(4, 6)).steps).toEqual([])
  })
})
