import { describe, expect, it } from 'vitest'
import { createEngine } from '../engine'
import type { Command, GameState } from '../state'
import { RULE_MODULES } from '.'
import { type Placement, run, scene } from './test-helpers'

// The Block skill: +1 on the attacker's Tackle whatever the assists (v13); a
// blocked defender's Block does nothing (#191).
//
//   row 4      (5,4) (6,4) (7,4)
//   row 5   (5,5) (6,5) (7,5) (8,5)
//   row 6      (5,6) (6,6) (7,6)

const engine = createEngine(RULE_MODULES)

const BLITZER = 'home-blitzer-1' // ST 3, Block
const ORC = 'home-lineman-1' // ST 3
const ORC2 = 'home-lineman-2'
const ELF = 'away-lineman-1' // ST 3
const ELF2 = 'away-lineman-2'
const WARDANCER = 'away-wardancer-1' // ST 3, Block

/** A scene where the Blitzer and the Wardancer have Block; Momentum is off so misses aren't re-rolled. */
function under(placements: Record<string, Placement>): GameState {
  const state = scene(placements)
  state.players[BLITZER]!.skills = ['Block']
  state.players[WARDANCER]!.skills = ['Block']
  state.teams.home.momentum = 0
  state.teams.away.momentum = 0
  return state
}

const decide = (choice: string): Command => ({ type: 'decide', choice })
const blocks = (attacker: string, defender: string): Command[] => [
  { type: 'activate', playerId: attacker, action: 'block' },
  { type: 'block', targetId: defender },
]

describe('Block', () => {
  // An Orc Lineman at (6,4) assists the Blitzer: 4 against 3.
  const assisted = { [BLITZER]: { col: 5, row: 5 }, [ELF]: { col: 6, row: 5 }, [ORC2]: { col: 6, row: 4 } }

  it('is +1 on the Tackle even when its side has assists: 70%', () => {
    const asked = run(engine, under(assisted), ...blocks(BLITZER, ELF)).state
    expect(engine.previewRoll(asked, decide('tackle'))).toMatchObject({
      modifiers: [
        { name: 'Strength difference', value: 1 },
        { name: 'Block', value: 1 },
      ],
      chance: 0.7,
    })
  })

  it("does nothing for a blocked defender: 3 against 4, 40%", () => {
    // An Elf Lineman at (4,5) assists the Wardancer against the Orc Lineman.
    const state = under({ [ORC]: { col: 5, row: 5 }, [WARDANCER]: { col: 6, row: 5 }, [ELF2]: { col: 4, row: 5 } })
    const asked = run(engine, state, ...blocks(ORC, WARDANCER)).state
    expect(engine.previewRoll(asked, decide('tackle'))).toMatchObject({ modifiers: [{ name: 'Strength difference', value: -1 }], chance: 0.4 })
  })

})
