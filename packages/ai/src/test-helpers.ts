import { apply, createMatch, forcedRng, fromColRow, type GameState, legalCommands, loadRuleConfig, type PlayerStatus, type RuleConfig, rulesV31 } from '@orcball/engine'
import testRosters from './test-rosters.json' with { type: 'json' }
import { type AiView, viewOf } from './view'

/**
 * The rules the computer's tests play by: v31's rules with the v12 Orcs and
 * Elves (Block and Brace), their positions under the new ids (brute, dancer), the
 * rosters the tests were written for.
 */
export const AI_TEST_CONFIG: RuleConfig = loadRuleConfig({ ...rulesV31, id: 'rules-ai-test', rosters: testRosters })

export const { orcs, elves } = AI_TEST_CONFIG.rosters as Record<'orcs' | 'elves', (typeof AI_TEST_CONFIG.rosters)[string]>

export const h = (col: number, row: number) => fromColRow({ col, row })

export type Placement = { col: number; row: number; status?: PlayerStatus }

/**
 * Round 1 of a match (AI_TEST_CONFIG unless `config` says otherwise), Orcs at home and to go, with only these players on
 * the pitch. `faces` forces the dice; without them the match's own seeded dice roll.
 */
export function scene(
  placements: Record<string, Placement>,
  options: { carrier?: string; ball?: Placement; faces?: number[]; config?: RuleConfig } = {},
): GameState {
  const config = options.config ?? AI_TEST_CONFIG
  const state = createMatch(config, [config.rosters.orcs!, config.rosters.elves!], 1)
  for (const [id, { col, row, status }] of Object.entries(placements)) {
    state.players[id]!.hex = h(col, row)
    state.players[id]!.status = status ?? 'standing'
  }
  Object.assign(state, { pending: null, phase: 'Round', round: 1, kickingTeam: 'away', openingKicker: 'away', firstGo: 'home', turnOwner: 'home' })
  if (options.carrier) state.ball = { hex: state.players[options.carrier]!.hex, carrier: options.carrier }
  else if (options.ball) state.ball = { hex: h(options.ball.col, options.ball.row), carrier: null }
  if (options.faces) state.rng = forcedRng(options.faces)
  return state
}

/**
 * Every `every`th position of a match played with seeded random legal
 * commands: the same positions on any machine. With `until`, play stops at
 * the first position it accepts, the last one returned.
 */
export function randomPositions(seed: number, every: number, until?: (view: AiView) => boolean, config: RuleConfig = AI_TEST_CONFIG): AiView[] {
  let state: GameState = createMatch(config, [config.rosters.orcs!, config.rosters.elves!], seed)
  const views: AiView[] = []
  let pick = seed
  for (let n = 0; state.phase !== 'FullTime' && n < 20_000; n++) {
    const view = viewOf(state)
    if (until?.(view)) return [...views, view]
    if (n % every === 0) views.push(view)
    const legal = legalCommands(state)
    pick = (Math.imul(pick, 1_103_515_245) + 12_345) >>> 0
    state = apply(state, legal[pick % legal.length]!).state
  }
  return views
}
