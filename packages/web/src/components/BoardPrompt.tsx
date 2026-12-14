import { type CSSProperties, useEffect, useState } from 'react'
import { type Hex, previewRolls, fromColRow, TEAM_SIDES, type TeamId, toColRow } from '@orcball/engine'
import { ACTION_ICONS, inRingOrder, ringSlot } from '../actionRing'
import { BOARD_HEIGHT, BOARD_WIDTH, HEX_WIDTH, hexCenter } from '../geometry'
import { playerName, skillsText } from '../labels'
import { usePrefs } from '../prefs'
import { onlyEndLeft } from '../interaction'
import { computerToAct, useMatch } from '../store'
import { Commands } from './Commands'
import { ReasonButton } from './ReasonButton'
import { type OddsBar, type OddsSegment, OUTCOME_ORDER } from '../odds'
import { ACTION_NAMES } from '../labels'
import { rollSummary } from './RollLine'
import { PEEK_MS } from './SetupPanel'

/** Where to show a prompt: next to the active player, or the first hex the decision is about. */
function anchorHex(): Hex | null {
  const { game, confirm } = useMatch.getState()
  if (!game) return null
  if (confirm && game.activation) return game.players[game.activation.playerId]!.hex
  if (!game.pending) return null
  // A catch is about the player the ball comes down on, whoever is activating.
  if (game.pending.kind === 'ball.catchOrLeave') return game.pending.choices.find((c) => c.hex)?.hex ?? null
  if (game.activation) return game.players[game.activation.playerId]!.hex
  return game.pending.choices.find((c) => c.hex)?.hex ?? null
}

/**
 * With nothing pending, a prompt next to the player the coach is playing
 * (#91), so a phone needn't scroll to the panel: the selected player's actions
 * on his team's go, or the active player's controls during his activation.
 * A selected player who can't act now (an opponent, #240, or one who has
 * activated) gets his stats only (#258).
 */
function playerHex(): { hex: Hex; kind: 'actions' | 'activation' | 'info' } | null {
  const { game, selected, options, controls } = useMatch.getState()
  if (!game || game.pending) return null
  if (game.phase === 'Activation' && game.activation) {
    // Open when the coach taps the player, or by itself once there's nothing left to do on the board.
    // Standing up is on the board too (#335): a tap on him or a hex stands him up.
    const onBoard = options.some((o) => o.available && (o.command.type === 'move' || o.command.type === 'pass' || o.command.type === 'standUp' || 'targetId' in o.command))
    const hex = game.players[game.activation.playerId]!.hex
    // With only End activation left it ends by itself (#294): no pop-up for it, unless the coach taps him.
    if (!controls && onlyEndLeft(game, options)) return null
    return hex && (controls || !onBoard) ? { hex, kind: 'activation' } : null
  }
  if (game.phase !== 'Round' || !selected) return null
  const player = game.players[selected]!
  const canAct = options.some((o) => o.available && o.command.type === 'activate' && o.command.playerId === selected)
  if (!player.hex) return null
  return player.team === game.turnOwner && canAct ? { hex: player.hex, kind: 'actions' } : { hex: player.hex, kind: 'info' }
}

/**
 * A small prompt next to the player on the board: a roll waiting for the
 * coach's go-ahead, a pending decision, or the player's actions and
 * controls. Never a modal: the board stays usable.
 */
/** A choice's label with player ids as names, e.g. an interceptor: "Elves Lineman 2". */
function namedLabel(label: string): string {
  const { file, game } = useMatch.getState()
  if (!file || !game) return label
  return label.replace(/\b(home|away)-[a-z-]+-\d+\b/g, (id) => {
    const player = game.players[id]
    return player ? `${game.teams[player.team].name} ${playerName(file, player)}` : id
  })
}

export function BoardPrompt() {
  const game = useMatch((s) => s.game)!
  const confirm = useMatch((s) => s.confirm)
  const send = useMatch((s) => s.send)
  const go = useMatch((s) => s.confirmGo)
  const confirmBlock = useMatch((s) => s.confirmBlock)
  const cancel = useMatch((s) => s.cancel)
  const computer = useMatch((s) => s.computer)
  // A decision the ball brings (a catch) waits until the ball has got there (#161).
  const ballMoving = useMatch((s) => s.ballMoving)
  // Subscribed so the prompt follows the selection, the options and aiming.
  useMatch((s) => s.selected)
  useMatch((s) => s.options)
  useMatch((s) => s.aiming)
  useMatch((s) => s.leaping)
  useMatch((s) => s.controls)
  const goMenu = useMatch((s) => s.goMenu)
  const replaying = useMatch((s) => s.replay !== null)
  const held = useMatch((s) => s.held !== null)
  // Nor while a block plays out (#336).
  const staging = useMatch((s) => s.stage?.playing === true)
  // Peek hides the prompt for a moment, to see the pitch under it (#225).
  const [peeking, setPeeking] = useState(false)
  useEffect(() => {
    if (!peeking) return
    const timer = setTimeout(() => setPeeking(false), PEEK_MS)
    return () => clearTimeout(timer)
  }, [peeking])
  // A replay is only watched (#188), and a touchdown being shown waits: no prompts to answer.
  if (replaying || held || computerToAct(game, computer) || ballMoving || staging) return null
  // Undo, Wait and Momentum on an empty hex the coach tapped (#258).
  if (goMenu && !confirm && !game.pending && game.phase === 'Round' && !game.activation) return <GoPrompt hex={goMenu} />
  const hex = anchorHex()
  if (!hex || (!confirm && !game.pending)) {
    const player = confirm ? null : playerHex()
    return player ? <PlayerPrompt hex={player.hex} kind={player.kind} /> : null
  }

  // Open on the side away from the hexes the prompt is about, so they stay tappable.
  const { style, flip } = placeBeside(hex, subjectHexes())

  if (confirm?.declared) {
    // A block or foul: the odds of what it leads to, then send it or back out (#180).
    // A block's Shove or Tackle is chosen here too, not in a second prompt (#189).
    const { label, lines, choices } = confirm.declared
    return (
      <div ref={(el) => keepOnScreen(el)} className={`board-prompt${flip}`} style={style} role="dialog" aria-label={label} data-declare={confirm.command.type}>
        {game.activation && <PlayerLine playerId={game.activation.playerId} stats={false} />}
        {lines.map((line, i) => (
          <div key={i} className="odds">
            {line}
          </div>
        ))}
        {confirm.declared.bars && <OddsBars bars={confirm.declared.bars} />}
        <div className="choices">
          {choices ? (
            choices.map((choice) => (
              <button key={choice.id} type="button" disabled={choice.disabled} onClick={() => confirmBlock(choice.id)}>
                {choice.label}
              </button>
            ))
          ) : (
            <button type="button" className="primary" onClick={go} title={confirm.declared.previews.map(rollSummary).join(' · ')}>
              {confirm.declared.risk ? <RiskLabel label={label} {...confirm.declared.risk} /> : label}
            </button>
          )}
          <button type="button" className="quiet" onClick={cancel}>
            Cancel
          </button>
        </div>
      </div>
    )
  }

  if (confirm) {
    const dodge = confirm.command.type === 'move' && confirm.command.dodge === true
    // No question (#351): the roll and its odds on the button, e.g. "Pick-up (83%)", the target and modifiers in its tooltip (#299).
    const label = confirm.previews.map((p) => `${p.test} (${Math.round(p.chance * 100)}%)`).join(', then ')
    return (
      <div ref={(el) => keepOnScreen(el)} className={`board-prompt${flip}`} style={style} role="dialog" aria-label={confirm.previews[0]?.test ?? 'Roll'} data-dodge={dodge || undefined} data-one-row="">
        {/* The player and his action on top (#351), as in his other pop-ups. */}
        {game.activation && <PlayerLine playerId={game.activation.playerId} stats={false} />}
        <div className="choices">
          <button type="button" className="primary" onClick={go} title={confirm.previews.map(rollSummary).join(' · ')}>
            {label}
          </button>
          <button type="button" className="quiet" onClick={cancel}>
            Cancel
          </button>
        </div>
      </div>
    )
  }

  const pending = game.pending!
  // Many choices that are all on the board (a touchback's players): a button
  // each would make a tall box over the very players to tap, so just say so.
  const tapOnly = pending.choices.length > 3 && pending.choices.every((c) => c.hex)
  // A Momentum re-roll offer, whatever the roll: its buttons go on one row (#189).
  const reroll = pending.choices.some((c) => c.id === 'reroll')
  // Where a push goes is shown as an arrow from the player pushed, not as coordinates.
  const pushed = pending.kind === 'blocking.push' ? pushedHex(game) : null
  // Dump-Off (#225): a button per team-mate, by name and chance, with Keep it and Peek on the same row.
  if (pending.kind === 'blocking.dumpOff') return <DumpOffPrompt style={style} flip={flip} peeking={peeking} onPeek={() => setPeeking(true)} />
  return (
    <div ref={(el) => keepOnScreen(el)} className={`board-prompt${flip}`} style={style} role="dialog" aria-label={pending.prompt} data-kind={pending.kind} data-reroll={reroll || undefined} data-pushes={pushed !== null || undefined}>
      <div className="who">{game.teams[pending.team].name}</div>
      {!SELF_EVIDENT.has(pending.kind) && <div>{pending.prompt}</div>}
      {tapOnly ? (
        <div className="hint" data-tap-only>
          Tap one of the marked players.
        </div>
      ) : (
        <div className="choices">
          {/* Push arrows top to bottom, as the hexes lie on the board. */}
          {(pushed ? [...pending.choices].sort((a, b) => (a.hex && b.hex ? hexCenter(a.hex).y - hexCenter(b.hex).y : 0)) : pending.choices).map((choice) => {
            const preview = previewRolls(game, { type: 'decide', choice: choice.id })[0]
            return (
              <button
                key={choice.id}
                type="button"
                onClick={() => send({ type: 'decide', choice: choice.id })}
                title={preview ? rollSummary(preview) : choice.hex && pushed ? `${choice.label} ${at(choice.hex)}` : ''}
                aria-label={choice.hex && pushed ? `${choice.label} ${at(choice.hex)}` : undefined}
              >
                {choice.hex && pushed ? (
                  <>
                    Push{' '}
                    <span className="push-arrow" style={{ transform: `rotate(${angle(pushed, choice.hex)}deg)` }} aria-hidden="true">
                      ➜
                    </span>
                  </>
                ) : (
                  namedLabel(choice.label)
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/**
 * A Foul's button text (#351): "Foul (42%/20%)", the chance of breaking the
 * armour, then in red the chance of the fouler being ejected, as by a block's
 * target (#348).
 */
function RiskLabel({ label, armour, ejected }: { label: string; armour: number; ejected: number }) {
  const pct = (p: number) => `${Math.round(p * 100)}%`
  return (
    <span aria-label={`${label}: armour broken ${pct(armour)}, ejected ${pct(ejected)}`}>
      {label} ({pct(armour)}/<span className="risk">{pct(ejected)}</span>)
    </span>
  )
}

/** A segment this wide or wider (a share of the bar) has its percentage written on it. */
const LABELLED_SEGMENT = 0.14

/**
 * The key's symbol for each result, in its colour (#334): a star for down, an
 * arrow for a shove, a cross for nothing, a star and a skull for both down, a
 * skull for the attacker falling. The defender's call is both down or
 * nothing, so it shows both. The skull is U+1F480, an emoji in its own
 * colours; U+FE0E keeps the cross a text glyph on Safari.
 */
const SKULL = '\u{1F480}'
const OUTCOME_SYMBOLS: Record<string, string> = {
  success: '★',
  shove: '➜',
  nothing: '✖\uFE0E',
  defenderWins: `★${SKULL}/✖\uFE0E`,
  bothDown: `★${SKULL}`,
  attackerDown: SKULL,
}

/** What a result means, for its tooltip and the screen reader, where the name alone is too short. */
const OUTCOME_HINTS: Record<string, string> = { defenderWins: 'Their call (both down or nothing)' }

/**
 * A block's results as coloured bars (#334): a segment per result, as wide as
 * its chance, best for the attacker on the left. The wide ones carry their
 * percentage; every one has it in its tooltip, and the bar says it all to a
 * screen reader. A key under the bars gives each colour a symbol, its name in the tooltip.
 */
export function OddsBars({ bars }: { bars: OddsBar[] }) {
  const pct = (p: number) => `${Math.round(p * 100)}%`
  const name = (s: OddsSegment) => OUTCOME_HINTS[s.outcome] ?? s.name
  // The key: every result on any of the bars, once, best for the attacker first.
  const rank = (s: OddsSegment) => (OUTCOME_ORDER.indexOf(s.outcome) + OUTCOME_ORDER.length + 1) % (OUTCOME_ORDER.length + 1)
  const key = [...new Map(bars.flatMap((b) => b.segments).map((s) => [s.outcome, s])).values()].sort((a, b) => rank(a) - rank(b))
  return (
    <div className="odds-bars">
      {bars.map((bar, i) => (
        <div key={i} className={`odds-bar${bar.label ? ' alt' : ''}`}>
          {bar.label && <div className="odds-bar-label">{bar.label}</div>}
          <div className="odds-bar-track" role="img" aria-label={`${bar.label ? `${bar.label}: ` : ''}${bar.segments.map((s) => `${name(s)} ${pct(s.p)}`).join(', ')}`}>
            {bar.segments.map((s) => (
              <span key={s.outcome} className="odds-seg" data-outcome={s.outcome} style={{ flexGrow: s.p }} title={`${name(s)} ${pct(s.p)}`}>
                {s.p >= LABELLED_SEGMENT ? pct(s.p) : ''}
              </span>
            ))}
          </div>
        </div>
      ))}
      <div className="odds-key" aria-hidden="true">
        {key.map((s) => (
          <span key={s.outcome} data-outcome={s.outcome} title={name(s)}>
            {OUTCOME_SYMBOLS[s.outcome] ?? s.name}
          </span>
        ))}
      </div>
    </div>
  )
}

/** The blocked carrier's coach picks a team-mate to pass to, or keeps the ball (#225). */
function DumpOffPrompt({ style, flip, peeking, onPeek }: { style: { left: string; top: string }; flip: string; peeking: boolean; onPeek: () => void }) {
  const game = useMatch((s) => s.game)!
  const file = useMatch((s) => s.file)!
  const send = useMatch((s) => s.send)
  const pending = game.pending!
  return (
    <div ref={(el) => keepOnScreen(el)} className={`board-prompt${flip}${peeking ? ' peeking' : ''}`} style={style} role="dialog" aria-label={pending.prompt} data-kind={pending.kind}>
      <div className="who">{game.teams[pending.team].name}</div>
      <div>{pending.prompt}</div>
      <div className="choices">
        {pending.choices.map((choice) => {
          const preview = previewRolls(game, { type: 'decide', choice: choice.id })[0]
          const player = game.players[choice.id]
          const label = player ? `${playerName(file, player)}${preview ? ` (${Math.round(preview.chance * 100)}%)` : ''}` : choice.label
          return (
            <button key={choice.id} type="button" className={player ? undefined : 'quiet'} onClick={() => send({ type: 'decide', choice: choice.id })} title={preview ? rollSummary(preview) : undefined}>
              {label}
            </button>
          )
        })}
        <button type="button" className="quiet" data-peek onClick={onPeek} title="Hide this for a moment to see the pitch under it">
          Peek
        </button>
      </div>
    </div>
  )
}

/**
 * Shifts a prompt so it stays on the screen: on a phone a prompt beside a
 * player near an edge would otherwise be cut off, sideways or above the page
 * where no scrolling reaches it. A callback ref, passed as a new arrow each
 * render so it runs after every layout.
 */
function keepOnScreen(el: HTMLDivElement | null): void {
  if (!el) return
  el.style.marginLeft = '0px'
  el.style.marginTop = '0px'
  const { left, right, top, bottom } = el.getBoundingClientRect()
  // With the pitch zoomed in (#366) the frame clips it: stay within the frame too.
  const frame = el.closest('.board-frame.zoomed')?.getBoundingClientRect()
  const x0 = Math.max(0, frame?.left ?? 0)
  const x1 = Math.min(document.documentElement.clientWidth, frame?.right ?? Infinity)
  const y0 = Math.max(0, frame?.top ?? 0)
  const y1 = Math.min(window.innerHeight, frame?.bottom ?? Infinity)
  el.style.marginLeft = `${shiftInto(left - x0, right - x0, x1 - x0)}px`
  el.style.marginTop = `${shiftInto(top - y0, bottom - y0, y1 - y0)}px`
}

/**
 * Gives the ring of actions (#342) a hex's width on the screen as --hex, from
 * the board it sits on, before keepOnScreen measures it.
 */
function sizeRing(el: HTMLDivElement | null): HTMLDivElement | null {
  const board = el?.parentElement
  if (el && board) el.style.setProperty('--hex', `${(board.clientWidth * HEX_WIDTH) / BOARD_WIDTH}px`)
  return el
}

/** How far to move a span from..to so it lies within 0..size, less a margin; the start wins if it can't fit. */
export function shiftInto(from: number, to: number, size: number, margin = 4): number {
  if (from < margin) return margin - from
  if (to > size - margin) return Math.max(margin - from, size - margin - to)
  return 0
}

/** Where the prompt goes beside a hex: the CSS position, and whether it opens to the left. */
function placeBeside(hex: Hex, subjects: Hex[]): { style: { left: string; top: string }; flip: string } {
  const { x, y } = hexCenter(hex)
  const xs = subjects.map((h) => hexCenter(h).x)
  return { style: { left: `${(x / BOARD_WIDTH) * 100}%`, top: `${(y / BOARD_HEIGHT) * 100}%` }, flip: opensLeft(x, xs) ? ' flip' : '' }
}

/**
 * Whether a prompt beside a hex at x opens to the left: away from its subjects
 * (the hexes it is about), or with none, towards the wider side of the board.
 */
export function opensLeft(x: number, subjectXs: number[]): boolean {
  if (subjectXs.length === 0) return x > BOARD_WIDTH / 2
  return subjectXs.reduce((a, b) => a + b, 0) / subjectXs.length > x
}

/**
 * Where a player's prompt goes: behind him, towards his own end, since play
 * mostly goes forwards and the hexes ahead (up to the end zone) must stay
 * tappable. Away from any targets instead, and forwards when he's too close
 * to his own end for it to fit.
 */
function placeBehind(hex: Hex, team: TeamId, targets: Hex[]): { style: { left: string; top: string }; flip: string } {
  if (targets.length > 0) return placeBeside(hex, targets)
  const { x } = hexCenter(hex)
  const ownEndLeft = TEAM_SIDES[team] === 'left'
  const room = ownEndLeft ? x / BOARD_WIDTH : 1 - x / BOARD_WIDTH
  const left = room > 0.25 ? ownEndLeft : !ownEndLeft
  // placeBeside opens left (flip) when its subjects lie to the right.
  return placeBeside(hex, [hexAt(left ? 1 : -1, hex)])
}

/** A point to one side of a hex, as a subject for placeBeside: +1 to the right, −1 to the left. */
function hexAt(side: 1 | -1, hex: Hex): Hex {
  const { col, row } = toColRow(hex)
  return fromColRow({ col: col + side, row })
}

/**
 * The commands on an empty hex (#258): Undo, Wait and Momentum, as in the row
 * under the board, for phones where there's no row. Opening it once stops the
 * hint that it's there.
 */
function GoPrompt({ hex }: { hex: Hex }) {
  const game = useMatch((s) => s.game)!
  const markSeen = usePrefs((s) => s.markGoMenuSeen)
  useEffect(() => markSeen(), [markSeen])
  const { style, flip } = placeBeside(hex, [])
  return (
    <div ref={(el) => keepOnScreen(el)} className={`board-prompt go-prompt${flip}`} style={style} role="dialog" aria-label="Commands" data-go-prompt>
      <div className="who">{game.teams[game.turnOwner].name}</div>
      <Commands inPopup />
    </div>
  )
}

/**
 * A player's name, then his stats and skills on one line (#258), at the top of
 * his pop-ups. In his activation, just his name and action: the card says the rest.
 */
function PlayerLine({ playerId, stats = true }: { playerId: string; stats?: boolean }) {
  const game = useMatch((s) => s.game)!
  const file = useMatch((s) => s.file)!
  const p = game.players[playerId]!
  const active = game.activation?.playerId === playerId ? game.activation : null
  return (
    <div className="who player-line">
      <span className="player-line-name">
        {playerName(file, p)}
        {active && `: ${ACTION_NAMES[active.action]}`}
      </span>
      {stats && (
        <span className="player-line-stats">
          MA {p.ma} · ST {p.st} · AG {p.ag}+ · TO {p.to}
          {p.status !== 'standing' && ` · ${p.status}`}
          {p.skills.length > 0 && ` · ${skillsText(file, p)}`}
        </span>
      )}
    </div>
  )
}

/** The selected player's actions, or the active player's controls (Aim pass, Leap, End activation, Cancel; only Cancel while aiming), or a player's stats only. Standing up is a tap on the board (#335). */
function PlayerPrompt({ hex, kind }: { hex: Hex; kind: 'actions' | 'activation' | 'info' }) {
  const game = useMatch((s) => s.game)!
  const file = useMatch((s) => s.file)!
  const options = useMatch((s) => s.options)
  const selected = useMatch((s) => s.selected)
  const selectTaps = useMatch((s) => s.selectTaps)
  const aiming = useMatch((s) => s.aiming)
  const leaping = useMatch((s) => s.leaping)
  const dispatch = useMatch((s) => s.dispatch)
  const setAiming = useMatch((s) => s.setAiming)
  const setLeaping = useMatch((s) => s.setLeaping)
  const infoFadedOut = useMatch((s) => s.infoFadedOut)
  const find = (type: string) => options.find((o) => o.available && o.command.type === type)

  if (kind === 'info') {
    const player = game.players[selected!]!
    const { style, flip } = placeBehind(hex, player.team, [])
    // Stats only: it fades out by itself after a moment (#291), and shows afresh on a tap on him once it has;
    // while it shows, a tap on him deselects him (#347).
    return (
      <div key={selectTaps} ref={(el) => keepOnScreen(el)} onAnimationEnd={infoFadedOut} className={`board-prompt player-prompt info fading${flip}`} style={style} role="dialog" aria-label={`${playerName(file, player)}`} data-player-prompt="info">
        <PlayerLine playerId={player.id} />
      </div>
    )
  }

  if (kind === 'actions') {
    const player = game.players[selected!]!
    // Every action he could take, as icons in a ring around him (#342), each always in the same
    // place; the ones not allowed now greyed out with the reason as a tooltip (#128).
    const actions = inRingOrder(
      options.flatMap((o) => (o.command.type === 'activate' && o.command.playerId === player.id ? [{ option: o, command: o.command }] : [])),
      (a) => a.command.action,
    )
    const { x, y } = hexCenter(hex)
    const style = { left: `${(x / BOARD_WIDTH) * 100}%`, top: `${(y / BOARD_HEIGHT) * 100}%` } as CSSProperties
    return (
      <div ref={(el) => keepOnScreen(sizeRing(el))} className="board-prompt player-prompt action-ring" style={style} role="dialog" aria-label={`${playerName(file, player)}: actions`} data-player-prompt="actions">
        <div className="ring">
          {actions.map(({ option, command }) => {
            const slot = ringSlot(command.action)
            const name = ACTION_NAMES[command.action]
            return (
              <span key={command.action} className="ring-slot" style={{ '--x': slot.x, '--y': slot.y } as CSSProperties} data-action={command.action}>
                <ReasonButton reason={option.available ? null : option.reason} title={name} label={name} onClick={() => dispatch(command)}>
                  <img src={ACTION_ICONS[command.action]} alt="" draggable={false} />
                </ReasonButton>
              </span>
            )
          })}
        </div>
        <div className="ring-caption">
          <PlayerLine playerId={player.id} />
        </div>
      </div>
    )
  }

  const activation = game.activation!
  const cancel = find('cancelActivation')
  // End activation shows greyed out too, with the reason as a tooltip, as in the bar, unless Cancel is the way out (#298).
  const end = shownEnd(options.find((o) => o.command.type === 'endActivation'), cancel)
  const canPass = options.some((o) => o.command.type === 'pass')
  const canLeap = options.some((o) => o.available && o.command.type === 'leap')
  if (!end && !cancel && !canPass && !canLeap) return null
  // Clear of the players he can block, foul or hand off to.
  const targets = options.flatMap((o) => ('targetId' in o.command ? [game.players[o.command.targetId]?.hex ?? null] : [])).filter((h): h is Hex => h !== null)
  const { style, flip } = placeBehind(hex, game.players[activation.playerId]!.team, targets)
  // While aiming a pass, only a way back out of aiming, so a stray tap can't end his activation (#299).
  if (aiming) {
    return (
      <div ref={(el) => keepOnScreen(el)} className={`board-prompt player-prompt${flip}`} style={style} role="dialog" aria-label="Activation" data-player-prompt="activation" data-one-row="">
        <PlayerLine playerId={activation.playerId} stats={false} />
        <div className="choices">
          <button type="button" onClick={() => setAiming(false)}>
            Cancel
          </button>
        </div>
      </div>
    )
  }
  // Two buttons, such as Leap and Cancel, fit on one row (#298).
  const buttons = [canPass, canLeap, end, cancel].filter(Boolean).length
  return (
    <div ref={(el) => keepOnScreen(el)} className={`board-prompt player-prompt${flip}`} style={style} role="dialog" aria-label="Activation" data-player-prompt="activation" data-one-row={buttons <= 2 ? '' : undefined}>
      <PlayerLine playerId={activation.playerId} stats={false} />
      <div className="choices">
        {canPass && (
          <button type="button" onClick={() => setAiming(true)}>
            Aim pass
          </button>
        )}
        {canLeap && (
          <button type="button" className={leaping ? 'selected' : ''} onClick={() => setLeaping(!leaping)}>
            {leaping ? 'Stop leaping' : 'Leap'}
          </button>
        )}
        {end && (
          <ReasonButton className="primary" reason={end.available ? null : end.reason} onClick={() => dispatch(end.command)}>
            End activation
          </ReasonButton>
        )}
        {cancel && (
          <button type="button" onClick={() => dispatch(cancel.command)}>
            Cancel
          </button>
        )}
      </div>
    </div>
  )
}

/** Decisions whose buttons say it all (#300): Brace or not, Catch or let it bounce (#351). The question stays as the dialog's name. The push and the follow-up say what the block did (#351). */
const SELF_EVIDENT = new Set(['blocking.brace', 'ball.catchOrLeave'])

/**
 * The End activation button to show: greyed out with its reason as in the
 * bar, but not while Cancel is offered. Before he has done anything (a prone
 * player starting a Move) Cancel is the way out, and a greyed End only
 * clutters the pop-up (#298).
 */
export function shownEnd<T extends { available: boolean }>(end: T | undefined, cancel: unknown): T | undefined {
  return end && (end.available || !cancel) ? end : undefined
}

/** The hexes the prompt is about, which it must not cover: decision choices, or the confirmed move or pass target. */
function subjectHexes(): Hex[] {
  const { game, confirm } = useMatch.getState()
  if (confirm?.command.type === 'move' || confirm?.command.type === 'leap') return [confirm.command.to]
  if (confirm?.command.type === 'pass') return [confirm.command.target]
  // A block or foul's target stays clear of the prompt (#180).
  if (confirm && (confirm.command.type === 'block' || confirm.command.type === 'foul')) {
    const hex = game?.players[confirm.command.targetId]?.hex
    return hex ? [hex] : []
  }
  return game?.pending?.choices.flatMap((c) => (c.hex ? [c.hex] : [])) ?? []
}

/** The hex of the player a push moves on: the last one in the push's chain. */
function pushedHex(game: { players: Record<string, { hex: Hex | null }>; pending: { data: unknown } | null }): Hex | null {
  const stack = (game.pending?.data as { stack?: { victimId: string }[] } | null)?.stack
  const victim = stack?.at(-1)?.victimId
  return victim ? (game.players[victim]?.hex ?? null) : null
}

/** The direction from one hex to another on the board, in degrees clockwise from pointing right. */
function angle(from: Hex, to: Hex): number {
  const a = hexCenter(from)
  const b = hexCenter(to)
  return Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI)
}

const at = (hex: Hex) => {
  const { col, row } = toColRow(hex)
  return `(${col}, ${row})`
}

/** True when the pending decision has a place on the board, so the side panel doesn't repeat it. */
export function decisionOnBoard(): boolean {
  return anchorHex() !== null
}
