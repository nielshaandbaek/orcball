import { type BlockOdds, type Command, dumpOffTargets, type GameState, type Hex, hexEquals, neighbours, previewBlock, previewFoul, reachableHexes, type RollPreview } from '@orcball/engine'

/**
 * The odds shown before a block or foul is sent (#180): declaring rolls no
 * dice, so the engine's roll preview is empty and the coach would only see
 * them once it's too late to back out. `label` names the button that sends it.
 */
export type Declared = { label: string; lines: string[]; previews: RollPreview[]; choices?: DeclaredChoice[]; button?: string; bars?: OddsBar[] }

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
    // Kept short: the chance of breaking the armour on the button, the fouler's risk on the line (the rest in the button's tooltip).
    const pct = (p: number) => `${Math.round(p * 100)}%`
    return { label: 'Foul', lines: [`Foul: Ejected (${pct(odds.ejected)})`], previews: [odds.armour], button: `Foul (${pct(odds.armour.chance)})` }
  }
  return null
}

/**
 * The odds by an opponent he could block (#348), from rules v37 on: the
 * chance the defender goes down, and the chance the attacker does (Both down
 * included). For a defender with Brace, the odds if he Braces (`braced`).
 * `path` is set for an opponent in a Blitz he must first walk up to: the way
 * to the hex he'd block from. `outcomes` is every result's chance, for the tooltip.
 */
export type BlockLabel = { targetId: string; hex: Hex; down: number; attackerDown: number; braced: boolean; path: Hex[] | null; outcomes: OddsSegment[] }

function labelOdds(odds: BlockOdds): Pick<BlockLabel, 'down' | 'attackerDown' | 'outcomes'> {
  const p = (outcome: string) => odds.tackle.branches?.find((b) => b.outcome === outcome)?.p ?? 0
  return { down: p('success'), attackerDown: p('attackerDown') + p('bothDown'), outcomes: marginBar(odds).segments }
}

/** The odds of a block in this position, the worse case if he Braces; null if the engine wouldn't allow it. */
function oddsOn(state: GameState, targetId: string, hex: Hex, path: Hex[] | null): BlockLabel | null {
  const odds = previewBlock(state, targetId)
  if (!odds) return null
  return { targetId, hex, braced: odds.braced !== null, path, ...labelOdds(odds.braced ?? odds) }
}

/**
 * Every opponent the active player could block now, with its odds (#348):
 * from rules v37 on (`marginTackle`), during a Block or a Blitz. In a Blitz,
 * also those he could walk up to and then block, from the hex he'd reach with
 * the fewest Dodges, then the least MA.
 */
export function blockLabels(state: GameState): BlockLabel[] {
  const a = state.activation
  if (state.config.blocking.marginTackle !== true || !a || state.pending || a.blocked) return []
  if (a.action !== 'block' && a.action !== 'blitz') return []
  const attacker = state.players[a.playerId]
  if (!attacker?.hex || attacker.status !== 'standing') return []
  const opponents = Object.values(state.players).filter((p) => p.team !== attacker.team && p.hex && p.status === 'standing')
  const labels: BlockLabel[] = []
  const reach = a.action === 'blitz' ? reachableHexes(state, attacker.id) : []
  for (const opponent of opponents) {
    const now = oddsOn(state, opponent.id, opponent.hex!, null)
    if (now) {
      labels.push(now)
      continue
    }
    const near = neighbours(opponent.hex!)
    const from = reach
      .filter((r) => near.some((n) => hexEquals(n, r.hex)))
      .sort((x, y) => x.dodges - y.dodges || Number(x.sprint) - Number(y.sprint) || x.cost - y.cost)[0]
    if (!from) continue
    // Where he'd stand, having spent the MA to get there; the rest of the position as it is.
    const there: GameState = { ...state, players: { ...state.players, [attacker.id]: { ...attacker, hex: from.hex } }, activation: { ...a, maUsed: from.cost } }
    const later = oddsOn(there, opponent.id, opponent.hex!, from.path)
    if (later) labels.push(later)
  }
  return labels
}
