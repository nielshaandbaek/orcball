import { type BlockOdds, type Command, dumpOffTargets, type GameState, type Hex, hexEquals, previewBlock, previewFoul, previewRolls, type RollPreview, type StepKind } from '@orcball/engine'

/**
 * The odds shown before a block or foul is sent (#180): declaring rolls no
 * dice, so the engine's roll preview is empty and the coach would only see
 * them once it's too late to back out. `label` names the button that sends it.
 */
export type Declared = { label: string; lines: string[]; previews: RollPreview[]; choices?: DeclaredChoice[]; bars?: OddsBar[]; risk?: { armour: number; ejected: number } }

/**
 * One result of a block and its chance, a segment of an odds bar (#334).
 * `outcome` is the engine's branch, which also picks the segment's colour.
 */
export type OddsSegment = { outcome: string; name: string; p: number }
/** A bar of a block's results, best for the attacker first (#334); `label` names a bar that isn't the block as it stands (With Brace). */
export type OddsBar = { label?: string; segments: OddsSegment[] }

/**
 * For a block, Shove and Tackle are offered with the odds, so one prompt
 * declares the block and chooses (#189). The choice is sent once the engine
 * asks for it, after the defender's Brace if he has one.
 */
export type DeclaredChoice = { id: 'shove' | 'tackle'; label: string; disabled?: boolean }

const percent = (odds: BlockOdds) => `${Math.round(odds.tackle.chance * 100)}%`

/** What the Shove button says: 100%, no push, or N/A when he's too weak (#189). */
function shoveText(odds: BlockOdds): string {
  // Before v11 a Shove too weak to push is still offered, and does nothing.
  return odds.canShove && odds.shove === 'N/A' ? 'nothing happens' : odds.shove
}

/** The Strength totals; the odds are on the buttons (#189). */
function blockLine(odds: BlockOdds): string {
  return `Block: ST ${odds.attack} against ${odds.defence}`
}

/** What a Brace would leave him with, as the buttons would read (#189). */
function bracedLine(odds: BlockOdds): string {
  return `With Brace: Shove (${shoveText(odds)}), Tackle (${percent(odds)})`
}

/**
 * v37 (#325): what the roll can do, best for the attacker first, as a bar
 * (#334). Results that round to 0% are left out.
 */
const MARGIN_RESULTS: [string, string][] = [
  ['success', 'Down'],
  ['shove', 'Shove'],
  ['nothing', 'Nothing'],
  ['defenderWins', 'Their call'],
  ['bothDown', 'Both down'],
  ['attackerDown', 'He falls'],
]
/** The results in the bars' order, best for the attacker first: the order of a bar's key (#334). */
export const OUTCOME_ORDER: readonly string[] = MARGIN_RESULTS.map(([o]) => o)
function marginBar(odds: BlockOdds, label?: string): OddsBar {
  const p = (outcome: string) => odds.tackle.branches?.find((b) => b.outcome === outcome)?.p ?? 0
  const segments = MARGIN_RESULTS.filter(([o]) => Math.round(p(o) * 100) > 0).map(([outcome, name]) => ({ outcome, name, p: p(outcome) }))
  return label ? { label, segments } : { segments }
}

export function declaredOdds(game: GameState, command: Command): Declared | null {
  if (command.type === 'block') {
    const odds = previewBlock(game, command.targetId)
    if (!odds) return null
    const lines = [blockLine(odds)]
    const previews = [odds.tackle]
    const margin = game.config.blocking.marginTackle === true
    if (odds.braced) {
      // With the margin rules the Brace is a second bar (#334), not a line.
      if (!margin) lines.push(bracedLine(odds.braced))
      previews.push({ ...odds.braced.tackle, test: 'Tackle if he Braces' })
    }
    // Frenzy (#213): the choice made here covers his second block too.
    const attacker = game.activation ? game.players[game.activation.playerId] : null
    if (attacker?.skills.includes('Frenzy')) lines.push('Frenzy: blocks again if he stays up')
    // Juggernaut (#235), only in a Blitz: a missed Tackle still pushes, and the crowd needs no margin.
    if (attacker?.skills.includes('Juggernaut') && game.activation?.action === 'blitz') lines.push(game.config.blocking.marginTackle ? 'Juggernaut: beaten by 2, he still pushes' : 'Juggernaut: a missed Tackle still pushes him')
    // Strip Ball (#198): a Shove that moves the carrier knocks the ball loose, unless he has Sure Hands.
    const target = game.players[command.targetId]
    if (attacker?.skills.includes('Strip Ball') && game.ball.carrier === command.targetId && !target?.skills.includes('Sure Hands')) {
      lines.push('Strip Ball: a Shove that moves him knocks the ball loose')
    }
    // Dump-Off (#225): a carrier with the skill may get rid of the ball first.
    if (target && dumpOffTargets(game, target).length > 0) lines.push('Dump-Off: he may pass the ball first')
    // v37 (#325): no Shove; one button that rolls. Every result's chance is on a bar (#334), so the button just says Block.
    if (margin) {
      const bars = [marginBar(odds)]
      if (odds.braced) bars.push(marginBar(odds.braced, 'With Brace'))
      return { label: 'Block', lines, previews, choices: [{ id: 'tackle', label: 'Block' }], bars }
    }
    const tackle: DeclaredChoice = { id: 'tackle', label: `Tackle (${percent(odds)})` }
    // Too weak, the Shove is shown greyed out as N/A, so the buttons always read the same way.
    const shove: DeclaredChoice = { id: 'shove', label: `Shove (${shoveText(odds)})`, ...(odds.canShove ? {} : { disabled: true }) }
    const choices: DeclaredChoice[] = [shove, tackle]
    return { label: 'Block', lines, previews, choices }
  }
  if (command.type === 'foul') {
    const odds = previewFoul(game, command.targetId)
    if (!odds) return null
    // No question (#351): the button reads "Foul (42%/20%)", the chance of breaking the armour, then of the fouler being ejected (in red).
    return { label: 'Foul', lines: [], previews: [odds.armour], risk: { armour: odds.armour.chance, ejected: odds.ejected } }
  }
  return null
}

/**
 * The odds by an opponent he could block now (#348), from rules v37 on: the
 * chance the defender goes down, and the chance the attacker does (Both down
 * included). For a defender with Brace, the odds if he Braces (`braced`).
 * `outcomes` is every result's chance, for the tooltip.
 */
export type BlockLabel = { targetId: string; hex: Hex; down: number; attackerDown: number; braced: boolean; outcomes: OddsSegment[] }

/**
 * Every opponent the active player could block now, with its odds (#348):
 * from rules v37 on (`marginTackle`), during a Block or a Blitz, only those
 * next to him that the engine would let him block.
 */
export function blockLabels(state: GameState): BlockLabel[] {
  const a = state.activation
  if (state.config.blocking.marginTackle !== true || !a || state.pending || a.blocked) return []
  if (a.action !== 'block' && a.action !== 'blitz') return []
  const labels: BlockLabel[] = []
  for (const opponent of Object.values(state.players)) {
    if (!opponent.hex) continue
    const odds = previewBlock(state, opponent.id)
    if (!odds) continue
    const worst = odds.braced ?? odds
    const p = (outcome: string) => worst.tackle.branches?.find((b) => b.outcome === outcome)?.p ?? 0
    labels.push({ targetId: opponent.id, hex: opponent.hex, braced: odds.braced !== null, down: p('success'), attackerDown: p('attackerDown') + p('bothDown'), outcomes: marginBar(worst).segments })
  }
  return labels
}

/** The rolls on a route whose odds show on it, and that walking it sends with no pop-up, from v11 on: Dodges (#352) and the Pick-up (#358). */
const ROUTE_ROLLS = new Set(['Dodge', 'Pick-up'])

/** From v11 (#352): the route's rolls go as it is walked, with no pop-up; their odds are on the route instead. */
export function rollsUnasked(state: GameState, previews: readonly RollPreview[]): boolean {
  return state.config.movement.tackleZones === 'dodgeOnLeaving' && previews.every((p) => ROUTE_ROLLS.has(p.test))
}

/** A step's chance on the hex it steps onto (#352): its Dodge, its Pick-up (#358), or both. */
export type StepOdds = { hex: Hex; chance: number }

/**
 * The odds on a route, from v11 on: on each hex, the chance of the rolls
 * stepping onto it takes, its Dodge (#352) and picking up a loose ball there
 * (#358), worked out as if he stood on the hex before it; and with more than
 * one roll on the way, the chance of making them all (re-rolls left out).
 * `hexes` starts with his own hex; `steps[i]` is the step onto `hexes[i + 1]`.
 */
export function routeOdds(state: GameState, hexes: readonly Hex[], steps: readonly StepKind[]): { steps: StepOdds[]; all: number | null } {
  const a = state.activation
  const player = a ? state.players[a.playerId] : null
  if (!rollsUnasked(state, []) || !player || state.pending) return { steps: [], all: null }
  const ball = state.ball.carrier ? null : state.ball.hex
  const odds: StepOdds[] = []
  let rolls = 0
  let all = 1
  steps.forEach((step, i) => {
    const from = hexes[i]
    const to = hexes[i + 1]
    if (!from || !to) return
    const onBall = ball !== null && hexEquals(ball, to)
    if (!step.dodge && !onBall) return
    // Where he'd stand by then, on his feet; the rest of the position as it is.
    const there: GameState = { ...state, players: { ...state.players, [player.id]: { ...player, hex: from, status: 'standing' } } }
    const previews = previewRolls(there, { type: 'move', to, ...(step.dodge && { dodge: true }) }).filter((r) => ROUTE_ROLLS.has(r.test))
    if (previews.length === 0) return
    const chance = previews.reduce((p, r) => p * r.chance, 1)
    odds.push({ hex: to, chance })
    rolls += previews.length
    all *= chance
  })
  return { steps: odds, all: rolls > 1 ? all : null }
}
