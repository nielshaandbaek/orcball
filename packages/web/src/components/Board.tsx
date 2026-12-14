import {
  allPitchHexes,
  distance,
  endZoneOf,
  enemyTackleZones,
  type GameState,
  type Hex,
  hexEquals,
  hexKey,
  isHalfwayHex,
  onPitch,
  passBand,
  possibleInterceptors,
  reachableHexes,
  toColRow,
  wideZoneOf,
} from '@orcball/engine'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Player } from '@orcball/engine'
import { BOARD_HEIGHT, BOARD_WIDTH, HEX_SIZE, HEX_WIDTH, hexCenter, hexPoints, tokenCenter } from '../geometry'
import { canMove, type Route, routeFrom, routeTo, targetHexes } from '../interaction'
import { ballAt as flightAt, type BallSegment, flightAngle, REST_ANGLE, SPIRAL_FRAMES, spiralFrame } from '../ballpath'
import ballSheet from '../../../../art/icons/ball/spiral-sheet.png'
import { EVENT_ICON_MS, type EventIconAt } from '../effects'
import { useReducedMotion, useSpriteClock } from '../clock'
import { FRAMES, frameId, phaseOf, sheetFor, sheetSize, spriteFrame } from '../sprites'
import stretcherSheet from '../../../../art/sprites/staff/stretcher.png'
import {
  LOAD_MS,
  RUN_ON_MS,
  STRETCHER_FRAMES,
  STRETCHER_HEIGHT,
  STRETCHER_MS,
  STRETCHER_WIDTH,
  type Stretcher,
  stretcherAt,
  stretchered,
  stretcherFrame,
  stretcherPath,
} from '../stretcher'
import { playerName, tokenLabel } from '../labels'
import { chalkLines, fillHexes, grassTiles, PITCH_RECT, tileFor } from '../pitch'
import { usePrefs } from '../prefs'
import { type BlockLabel, blockLabels, routeOdds } from '../odds'
import { computerToAct, useMatch } from '../store'
import { usePitchZoom } from '../pitchZoom'
import { Captions } from './Captions'
import { CentreBanner } from './CentreBanner'
import { Dice } from './Dice'
import { BoardPrompt } from './BoardPrompt'
import { RoundBanner } from './RoundBanner'

const PITCH = allPitchHexes()

function zoneClass(hex: Hex): string {
  if (endZoneOf(hex)) return 'hex endzone'
  if (isHalfwayHex(hex)) return 'hex halfway'
  if (wideZoneOf(hex)) return 'hex wide'
  return 'hex'
}

/** The hexes just off the pitch that fill its rectangle (#245), and the chalk lines inside it. */
const FILL = fillHexes()
const LINES = chalkLines()

/** The grass tiles (#163), art/pitch/*.png; none means the flat colours. */
const GRASS = grassTiles(import.meta.glob<string>('../../../../art/pitch/*.png', { eager: true, import: 'default', query: '?url' }))
/** Each hex's tile, by hex key: picked once, from its position. */
const HEX_TILE = new Map([...PITCH, ...FILL.map((f) => f.hex)].map((hex) => [hexKey(hex), tileFor(GRASS, hex)]))
/** A tile's size on the board: one whole tile per hex, covering it (the hex is HEX_WIDTH × 2·HEX_SIZE). */
const TILE = HEX_SIZE * 2

/** The zone a hex's tint shows over the grass, if any. */
function zoneTint(hex: Hex): 'endzone' | 'halfway' | 'wide' | null {
  if (endZoneOf(hex)) return 'endzone'
  if (isHalfwayHex(hex)) return 'halfway'
  if (wideZoneOf(hex)) return 'wide'
  return null
}

/**
 * The player whose movement to show: the active one, a selected player of the
 * team whose go it is who hasn't activated yet, or a selected opponent, to see
 * how far he could go.
 */
export function moverOf(game: GameState, selected: string | null): string | null {
  if (game.pending) return null
  if (game.activation) return game.activation.playerId
  if (game.phase !== 'Round' || !selected) return null
  const player = game.players[selected]
  if (!player) return null
  return player.team !== game.turnOwner || !player.activatedThisRound ? selected : null
}

/** Size of the ball sprite on the board. */
const BALL = HEX_SIZE * 1.0

/** A hop turns the ball a little, on top of its spiral (#354). */
const HOP_SPIN = 120

/** The spiral sheet (#354): SPIRAL_FRAMES frames of FRAME px, SHEET_COLS to a row, read row by row. */
const FRAME = 128
const SHEET_COLS = 4

/** The plain ball's radius, as a share of BALL: the size of the circle before the sprite (#110). */
const PLAIN_BALL_R = 0.24

/**
 * The ball, centred on (x, y) and `size` across: a frame of the spiral sheet
 * with players as sprites, a plain circle with players as initials (#337).
 * `angle` turns the sprite's long axis (#354), at rest like the old diagonal
 * ball; a circle has nothing to turn. `ball` is its data-ball, for the e2e tests.
 */
function BallMark({ x, y, size, angle = REST_ANGLE, frame = 0, ball }: { x: number; y: number; size: number; angle?: number; frame?: number; ball: string }) {
  const sprites = usePrefs((s) => s.icons)
  if (!sprites) return <circle className="ball plain" data-ball={ball} cx={x} cy={y} r={size * PLAIN_BALL_R} />
  const col = frame % SHEET_COLS
  const row = Math.floor(frame / SHEET_COLS)
  const rows = Math.ceil(SPIRAL_FRAMES / SHEET_COLS)
  return (
    // The nested <svg> shows one frame of the sheet; the <g> turns it and outlines it (SVG filter, safe in Safari).
    <g filter="url(#ball-glow)" transform={`rotate(${angle.toFixed(1)} ${x} ${y})`}>
      <svg x={x - size / 2} y={y - size / 2} width={size} height={size} viewBox={`${col * FRAME} ${row * FRAME} ${FRAME} ${FRAME}`} overflow="hidden">
        <image href={ballSheet} className="ball" data-ball={ball} data-ball-frame={frame} width={SHEET_COLS * FRAME} height={rows * FRAME} />
      </svg>
    </g>
  )
}

/**
 * The ball on its way (#171): each animation frame, where it is on its
 * segments, how high, and its shadow on the pitch below. In the air it flies
 * in an arc, bigger at the top, pointing along its way and spiralling (#354);
 * on the ground it hops, spiralling and turning a little.
 */
function BallInFlight({ flight }: { flight: { segments: BallSegment[]; start: number } }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let frame = 0
    const tick = () => {
      setNow(Date.now())
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [flight])
  const elapsed = now - flight.start
  const where = flightAt(flight.segments, Math.max(0, elapsed))
  if (!where) return null
  const { segment, t, at, lift } = where
  const p = 4 * t * (1 - t)
  const scale = segment.kind === 'flight' ? 1 + 0.5 * p : 1
  const still = segment.kind === 'slide' || segment.kind === 'pause'
  const angle = segment.kind === 'flight' ? flightAngle(segment, t) : segment.kind === 'hop' ? REST_ANGLE + t * HOP_SPIN : REST_ANGLE
  const frame = still ? 0 : spiralFrame(elapsed)
  const size = BALL * scale
  const hex = segment.hex ? toColRow(segment.hex) : null
  return (
    <g className="ball-flight" data-ball-phase={segment.kind}>
      {/* The shadow stays on the pitch, smaller and fainter the higher the ball is. */}
      {lift > 0.5 && <ellipse className="ball-shadow" cx={at.x} cy={at.y + BALL * 0.3} rx={BALL * 0.32 * (1 - 0.35 * p)} ry={BALL * 0.11 * (1 - 0.35 * p)} opacity={0.35 * (1 - 0.5 * p)} />}
      {/* data-ball: the hex it's heading for, or "crowd" while it's off the pitch. */}
      <BallMark x={at.x} y={at.y - lift} size={size} angle={angle} frame={frame} ball={hex ? `${hex.col},${hex.row}` : 'crowd'} />
    </g>
  )
}

/** The square the old player icons filled (#114): where a sprite's feet go is measured from it. */
const ICON = HEX_SIZE * 2

/**
 * A sprite frame of 96 px on the board (#208): sized so the figure is as tall
 * as the old icons' figures (about 55 px on a 1280-wide screen). A bigger
 * frame is drawn bigger in proportion, so every sprite has the same pixel size.
 */
const SPRITE = 56
/** Sprites stand a little higher than the old icons' feet line: about 5 px on a 1280-wide screen. */
const SPRITE_LIFT = 4

/**
 * A sprite's SVG transform about its centre: lying on its side when down,
 * and for the away team mirrored (after the turn, so a down player is the
 * mirror image of a home one).
 */
export function spriteTransform(mirrored: boolean, down: boolean, x: number, y: number): string {
  const parts: string[] = []
  if (mirrored) parts.push(`translate(${2 * x} 0) scale(-1 1)`)
  if (down) parts.push(`rotate(-90 ${x} ${y})`)
  return parts.join(' ')
}

/** The players at full time, those at the final whistle back where they stood, on their feet. */
function finalePlayers(players: Record<string, Player>, finale: Record<string, Hex>): Record<string, Player> {
  return Object.fromEntries(Object.entries(players).map(([id, p]) => [id, finale[id] ? { ...p, hex: finale[id], status: 'standing' as const, winded: false } : p]))
}

/**
 * A player's animated sprite (#208): the frame of his animation on the
 * sprite clock, pixelated, standing on his hex. Away players are mirrored to
 * face the end they attack. It re-renders on every tick of the clock, the
 * board around it doesn't.
 */
function PlayerSprite({ player, href, x, y, lying = false }: { player: Player; href: string; x: number; y: number; lying?: boolean }) {
  useSpriteClock()
  const reducedMotion = useReducedMotion()
  // Lying on a stretcher (#317): face up, the fall's last frame, whatever he did before.
  const ownCue = useMatch((s) => s.cues[player.id])
  const cue = lying ? undefined : ownCue
  const sheet = sheetSize(href)
  const frameSize = sheet.width / FRAMES
  const { anim, row, frame } = spriteFrame(player, cue, Date.now(), phaseOf(player.id), { reducedMotion, rows: Math.round(sheet.height / frameSize) })
  const size = (SPRITE * frameSize) / 96
  const left = x - size / 2
  const top = y + ICON * 0.46 - size * 0.94 - SPRITE_LIFT
  // A frame-sized rectangle filled with the frame: unlike a clipped image of
  // the whole sheet, its box is the frame, so taps and layout see the player's size.
  // The fill is one of the sheet's fixed frame patterns (SpriteFrames): a
  // pattern that moved, mirrored or changed frame under a moving player was
  // sometimes left blank by Safari (#286).
  // Facing the end he attacks (away players mirrored), or the way he's running or blocking.
  const facing = cue && anim === cue.anim ? cue.facing : undefined
  return (
    <g transform={spriteTransform(facing ? facing === 'left' : player.team === 'away', false, x, y) || undefined}>
      <rect
        className="icon sprite"
        data-anim={anim}
        data-facing={facing ?? (player.team === 'away' ? 'left' : 'right')}
        data-sheet={href}
        x={left}
        y={top}
        width={size}
        height={size}
        fill={`url(#${frameId(href, row, frame)})`}
      />
    </g>
  )
}

/**
 * Every frame of a sprite sheet as its own pattern (#286), each filling
 * whatever uses it (objectBoundingBox), so none of them ever changes: a
 * player's sprite only switches which one fills it. Re-rendered on the clock
 * only so the sheet's real size is used once it has loaded.
 */
function SpriteFrames({ href }: { href: string }) {
  useSpriteClock()
  const sheet = sheetSize(href)
  const frameSize = sheet.width / FRAMES
  const rows = Math.max(1, Math.round(sheet.height / frameSize))
  return (
    <>
      {Array.from({ length: rows }, (_, row) =>
        Array.from({ length: FRAMES }, (_, frame) => (
          <pattern
            key={`${row}-${frame}`}
            id={frameId(href, row, frame)}
            className="sprite-frame"
            patternUnits="objectBoundingBox"
            width="1"
            height="1"
            viewBox={`${frame * frameSize} ${row * frameSize} ${frameSize} ${frameSize}`}
          >
            <image href={href} width={sheet.width} height={sheet.height} />
          </pattern>
        )),
      )}
    </>
  )
}

/** The event icons, by name: art/icons/events/pow.png is 'pow'. */
const EVENT_ICONS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../../../art/icons/events/*.png', { eager: true, import: 'default', query: '?url' })).map(([path, url]) => [
    path.split('/').at(-1)!.replace(/\.png$/, ''),
    url,
  ]),
)

/** Size of an event icon over a player. */
const EVENT_ICON = HEX_SIZE * 1.2

/** How long a player taken off the pitch fades out for, once his icon is over (#303). */
const LEAVE_FADE_MS = 500

/**
 * An event icon showing, `delay` ms after its command: a player leaving the
 * pitch falls first (#303). `stretcher`: he's carried off (#317), so he stays
 * on his hex until he's faded onto the stretcher, rather than fading after his icon.
 */
type ShownIcon = EventIconAt & { delay: number; stretcher?: true }

/**
 * The event icons showing: each for EVENT_ICON_MS after the command that set
 * it off. A player it takes off the pitch first finishes his fall, and fades
 * out after his icon (#303).
 */
function useEventIcons(found: readonly EventIconAt[], stretchers: boolean): Record<string, ShownIcon> {
  const [showing, setShowing] = useState<Record<string, ShownIcon>>({})
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  useEffect(() => {
    const carried = new Set(stretchers ? stretchered(found).map((i) => i.playerId) : [])
    for (const at of found) {
      const { playerId } = at
      const cue = useMatch.getState().cues[playerId]
      const delay = at.leaving && cue ? Math.max(0, cue.start + cue.ms - Date.now()) : 0
      const stretcher = carried.has(playerId)
      setShowing((s) => ({ ...s, [playerId]: { ...at, delay, ...(stretcher ? { stretcher: true as const } : {}) } }))
      clearTimeout(timers.current.get(playerId))
      timers.current.set(
        playerId,
        setTimeout(
          () => {
            timers.current.delete(playerId)
            setShowing(({ [playerId]: _, ...rest }) => rest)
          },
          stretcher ? delay + Math.max(EVENT_ICON_MS, RUN_ON_MS + LOAD_MS) : delay + EVENT_ICON_MS + (at.leaving ? LEAVE_FADE_MS : 0),
        ),
      )
    }
  }, [found, stretchers])
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])
  return showing
}

/** Where the labels over a sprite go ("winded", "down", "stunned"): above his head, clear of the sprite (#160). */
const LABEL_ABOVE = HEX_SIZE * 0.45

/**
 * The path to show (#113): the rest of the one being walked or waiting on a
 * roll, else the way to the hex being previewed. Only for the active player
 * on the move, not while aiming a pass or answering a decision, and never
 * for a player the computer is moving.
 */
export function shownRoute(
  game: GameState,
  {
    preview,
    route,
    walking,
    confirming,
    aiming,
    computerActing,
    stepping,
  }: {
    preview: Hex | null
    route: Route | null
    walking: boolean
    confirming: boolean
    aiming: boolean
    computerActing: boolean
    stepping: boolean
  },
): Route | null {
  if (!game.activation || game.pending || aiming || computerActing) return null
  const at = game.players[game.activation.playerId]?.hex
  if (!at) return null
  if (walking || confirming) return route ? routeFrom(route, at) : null
  // Only once the action lets him move: not on a Block, nor after a Blitz has spent its MA.
  return preview && stepping ? routeTo(game, preview) : null
}

/** The class of a step's marker: plain, or the Dodge and Sprint it needs, coloured like the reach shading. */
function stepClass(step: { dodge: boolean; sprint: boolean }, last: boolean): string {
  return ['path-step', step.dodge && 'dodge', step.sprint && 'sprint', last && 'last'].filter(Boolean).join(' ')
}

const NO_OPTIONS: never[] = []

/** The size of the odds on the route (#352), as by a block's target (#348). */
const ROUTE_ODDS_TEXT = HEX_SIZE * 0.42

/**
 * From v11 (#352): each roll's chance on the hex it steps onto, a Dodge or
 * picking up the ball there (#358), just above the route's marker; with more
 * than one roll, the chance of making them all under the last hex's marker. White with a black outline (an SVG stroke; no
 * CSS filters, for Safari), drawn over the players.
 */
function RouteOdds({ game, route }: { game: GameState; route: Route }) {
  const odds = useMemo(() => routeOdds(game, route.hexes, route.steps), [game, route])
  if (odds.steps.length === 0) return null
  const last = hexCenter(route.hexes.at(-1)!)
  // On a loose ball's hex, clear of the ball: above it, and the total under it (#358).
  const loose = game.ball.carrier ? null : game.ball.hex
  const clear = (hex: Hex) => (loose && hexEquals(loose, hex) ? BALL / 2 - 6 : 0)
  return (
    <g className="route-odds" aria-hidden="true">
      {odds.steps.map(({ hex, chance }) => {
        const { x, y } = hexCenter(hex)
        return (
          <text key={hexKey(hex)} x={x} y={y - 9 - clear(hex)} fontSize={ROUTE_ODDS_TEXT} textAnchor="middle" data-route-odds={`${toColRow(hex).col},${toColRow(hex).row}`}>
            {pct(chance)}
          </text>
        )
      })}
      {odds.all !== null && (
        <text x={last.x} y={last.y + 9 + clear(route.hexes.at(-1)!) + ROUTE_ODDS_TEXT * 0.75} fontSize={ROUTE_ODDS_TEXT} textAnchor="middle" className="all" data-route-odds-all="">
          all {pct(odds.all)}
        </text>
      )}
    </g>
  )
}

/** How far up from his hex the player lies on the stretcher, onto its canvas (#317); tuned by eye. */
const PATIENT_LIFT = 11

/**
 * The stretchers on their way (#317): one for each player a command takes off
 * Out or as a Casualty, not into the crowd. It sets off when his fall is over,
 * as his icon shows. Each is dropped once it has left the board.
 */
function useStretchers(found: readonly EventIconAt[], on: boolean): Stretcher[] {
  const [list, setList] = useState<Stretcher[]>([])
  useEffect(() => {
    if (!on) return
    const players = useMatch.getState().game?.players ?? {}
    const added = stretchered(found).flatMap((at) => {
      const player = players[at.playerId]
      if (!player) return []
      const cue = useMatch.getState().cues[at.playerId]
      const delay = cue ? Math.max(0, cue.start + cue.ms - Date.now()) : 0
      return [{ key: ++stretcherKey, playerId: at.playerId, team: player.team, path: stretcherPath(tokenCenter(at.leaving!)), start: Date.now() + delay }]
    })
    if (added.length === 0) return
    setList((l) => [...l, ...added])
    const last = Math.max(...added.map((s) => s.start)) + STRETCHER_MS
    const timer = setTimeout(() => setList((l) => l.filter((s) => s.start + STRETCHER_MS > Date.now())), last - Date.now() + 50)
    return () => clearTimeout(timer)
  }, [found, on])
  return list
}

let stretcherKey = 0

/** The stretchers, drawn frame by frame from the clock, as the dice are (#286), the player on board once loaded. */
function Stretchers({ list, file, players }: { list: Stretcher[]; file: Parameters<typeof sheetFor>[0]; players: Record<string, Player> }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (list.length === 0) return
    let frame = requestAnimationFrame(function tick() {
      setNow(Date.now())
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [list.length])
  return (
    <g className="stretchers" pointerEvents="none">
      {list.map((s) => {
        const t = now - s.start
        const at = stretcherAt(s.path, t)
        const player = players[s.playerId]
        if (!at || !player) return null
        const f = stretcherFrame(t, at.moving)
        const left = at.x - STRETCHER_WIDTH / 2
        const top = at.y + ICON * 0.46 - STRETCHER_HEIGHT * 0.94 - SPRITE_LIFT
        const href = sheetFor(file, player)
        return (
          <g key={s.key} data-stretcher={s.playerId} data-loaded={at.loaded > 0 ? 'yes' : 'no'}>
            <g transform={at.facing === 'left' ? `translate(${2 * at.x} 0) scale(-1 1)` : undefined}>
              <svg x={left} y={top} width={STRETCHER_WIDTH} height={STRETCHER_HEIGHT} viewBox="0 0 2 1" className="stretcher" data-frame={f}>
                <image href={stretcherSheet} x={-2 * f} y={0} width={2 * STRETCHER_FRAMES} height={1} preserveAspectRatio="none" />
              </svg>
            </g>
            {href && at.loaded > 0 && (
              <g opacity={at.loaded} data-patient={s.playerId}>
                <PlayerSprite player={player} href={href} x={at.x} y={at.y - PATIENT_LIFT} lying />
              </g>
            )}
          </g>
        )
      })}
    </g>
  )
}

/** The odds' text size by an opponent (#348). */
const ODDS_TEXT = HEX_SIZE * 0.42

const pct = (p: number) => `${Math.round(p * 100)}%`

/** Every result's chance, for the tooltip and the accessible name (#348). */
function oddsTitle(label: BlockLabel, name: string): string {
  const results = label.outcomes.map((o) => `${o.name} ${pct(o.p)}`).join(', ')
  return `Block ${name}${label.braced ? ' (if he Braces)' : ''}: ${results}`
}

/**
 * The odds by each opponent the active player could block (#348), from rules
 * v37 on: the chance the defender goes down, then in red the chance the
 * attacker does, Both down included. Under the opponent's feet, white with a
 * black outline (an SVG stroke; no CSS filters, for Safari). A tap on him
 * blocks. "B" marks the odds if he Braces.
 */
function BlockOdds({ game }: { game: GameState }) {
  const labels = useMemo(() => blockLabels(game), [game])
  const file = useMatch((s) => s.file)!
  return (
    <g className="block-odds">
      {labels.map((label) => {
        const { x, y } = hexCenter(label.hex)
        const size = ODDS_TEXT
        // Under his feet, at the foot of his hex: over his head is where the active player's caption goes.
        const top = y + HEX_SIZE * 0.62 + size * 0.7
        const name = `the ${playerName(file, game.players[label.targetId]!)}`
        return (
          <g key={label.targetId} data-block-odds={label.targetId}>
            <title>{oddsTitle(label, name)}</title>
            <text x={x} y={top} fontSize={size} textAnchor="middle" aria-label={oddsTitle(label, name)}>
              {label.braced && <tspan className="brace">B </tspan>}
              <tspan className="down">{pct(label.down)}</tspan>
              <tspan className="sep">/</tspan>
              <tspan className="attacker">{pct(label.attackerDown)}</tspan>
            </text>
          </g>
        )
      })}
    </g>
  )
}

export function Board() {
  // Pinch to zoom the pitch only (#366).
  const frameRef = useRef<HTMLDivElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const { zoomed, reset: resetZoom } = usePitchZoom(frameRef, layerRef)
  // A touchdown is shown for a moment before the pitch is cleared: nothing to tap meanwhile.
  const held = useMatch((s) => s.held)
  const game = useMatch((s) => s.held ?? s.game)!
  const file = useMatch((s) => s.file)!
  const foundIcons = useMatch((s) => s.lastEventIcons)
  const finale = useMatch((s) => s.finale)
  const spritesOn = usePrefs((s) => s.icons)
  const motion = !useReducedMotion()
  // Goblins carry off a player Out or a Casualty (#317); not with initials, nor with reduced motion: he fades as before.
  const carrying = spritesOn && motion
  const eventIcons = useEventIcons(foundIcons, carrying)
  const stretchers = useStretchers(foundIcons, carrying)
  const liveOptions = useMatch((s) => s.options)
  const options = held ? NO_OPTIONS : liveOptions
  const selected = useMatch((s) => s.selected)
  const aiming = useMatch((s) => s.aiming)
  const leaping = useMatch((s) => s.leaping)
  const confirm = useMatch((s) => s.confirm)
  const tap = useMatch((s) => s.tapHex)
  const icons = usePrefs((s) => s.icons)
  const grass = usePrefs((s) => s.grass) && GRASS.length > 0
  const walking = useMatch((s) => s.walking)
  const ballFlight = useMatch((s) => s.ballFlight)
  const preview = useMatch((s) => s.preview)
  const route = useMatch((s) => s.route)
  const stage = useMatch((s) => s.stage)
  const hover = useMatch((s) => s.hover)
  const computer = useMatch((s) => s.computer)
  // Whether the last press on the board was a touch (or pen): then a first tap only shows the path.
  const touch = useRef(false)

  const targets = useMemo(() => new Set(targetHexes(game, options, selected).map(hexKey)), [game, options, selected])
  const mover = moverOf(game, selected)
  // An opponent's reach is shaded cooler and fainter than your own player's (#290).
  const theirReach = mover !== null && game.players[mover]!.team !== game.turnOwner

  // Reachable hexes for the mover, shaded by what getting there takes.
  const reach = useMemo(() => {
    // Before activating, how far he could go; once activated, only while his action lets him move.
    // Down, where he could go once up: the cost of standing is counted in (#335).
    if (!mover || aiming || leaping || (game.activation && !canMove(game, options))) return []
    return reachableHexes(game, mover).map((r) => ({
      hex: r.hex,
      kind: r.dodges > 0 ? 'dodge' : r.sprint ? 'sprint' : r.disengages > 0 ? 'disengage' : 'normal',
    }))
  }, [game, mover, aiming, leaping, options])

  // Where he can leap to, while the Leap button is on (v19).
  const leaps = useMemo(() => (leaping ? options.flatMap((o) => (o.available && o.command.type === 'leap' ? [o.command.to] : [])) : []), [leaping, options])

  // Hexes in an enemy tackle zone, for the mover's team.
  const zones = useMemo(() => {
    if (!mover) return []
    const team = game.players[mover]!.team
    return PITCH.filter((hex) => enemyTackleZones(game, hex, team) > 0)
  }, [game, mover])

  // Pass range bands while aiming.
  const bands = useMemo(() => {
    if (!aiming || !game.activation) return []
    const thrower = game.players[game.activation.playerId]!
    return options.flatMap((o) =>
      o.command.type === 'pass' ? [{ hex: o.command.target, band: passBand(game, distance(thrower.hex!, o.command.target))!.name }] : [],
    )
  }, [game, options, aiming])

  // Who could intercept the pass waiting for confirmation.
  const interceptors = useMemo(() => {
    if (confirm?.command.type !== 'pass' || !game.activation) return new Set<string>()
    const thrower = game.players[game.activation.playerId]!
    return new Set(possibleInterceptors(game, thrower, confirm.command.target).map((p) => p.id))
  }, [game, confirm])

  // Drawn from the top of the board down, so a sprite that overlaps the one above it stands in front of it.
  const path = useMemo(
    () =>
      shownRoute(game, {
        preview,
        route,
        walking,
        confirming: confirm?.command.type === 'move',
        aiming: aiming || leaping,
        computerActing: computerToAct(game, computer),
        stepping: canMove(game, options),
      }),
    [game, preview, route, walking, confirm, aiming, leaping, computer, options],
  )

  // At full time the engine has cleared the pitch: the players stand where they were at the final whistle, to celebrate or slump.
  // While a block is staged (#336), the players as the block has them so far: as they stood before it, until it plays.
  const shown = finale && game.phase === 'FullTime' ? finalePlayers(game.players, finale) : (stage?.players ?? game.players)
  const players = Object.values(shown)
    .filter((p) => p.hex)
    .sort((a, b) => tokenCenter(a.hex!).y - tokenCenter(b.hex!).y || tokenCenter(a.hex!).x - tokenCenter(b.hex!).x)
  // Players just taken off the pitch, still shown where they fell until their icon is over (#303).
  const leavers = Object.values(eventIcons).filter((s) => s.leaving && game.players[s.playerId] && !game.players[s.playerId]!.hex)
  // The sprite sheets on the board, for their frame patterns (#286).
  const sheets = icons
    ? [...new Set([...players, ...leavers.map((s) => game.players[s.playerId]!), ...stretchers.flatMap((s) => game.players[s.playerId] ?? [])].flatMap((p) => sheetFor(file, p) ?? []))]
    : []
  // Where the ball rests; while it's on its way the flight draws it instead (#171).
  // With a block staged (#336), a carried ball goes with its carrier as drawn, and a loose one stays put until the block has played.
  const stagedBall = stage?.ball ?? game.ball
  const ballHex = stage && stagedBall.carrier ? (stage.players[stagedBall.carrier]?.hex ?? stagedBall.hex) : stagedBall.hex
  const ball = ballHex ? tokenCenter(ballHex) : null

  return (
    // data-staging: a block playing out (#336), for the e2e tests.
    // The frame stays put; two fingers zoom and pan the layer inside it (#366).
    <div
      ref={frameRef}
      className={`board-frame${walking ? ' walking' : ''}${zoomed ? ' zoomed' : ''}`}
      style={{ aspectRatio: `${BOARD_WIDTH} / ${BOARD_HEIGHT}` }}
      data-staging={stage?.playing || undefined}
      data-zoomed={zoomed || undefined}
    >
      <div ref={layerRef} className="board-zoom">
        <svg
          className="board"
          viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
          role="img"
          aria-label="Pitch"
          onPointerDownCapture={(e) => {
            touch.current = e.pointerType !== 'mouse'
          }}
          onPointerLeave={(e) => e.pointerType === 'mouse' && hover(null)}
        >
          <defs>
            {/*
              The ball's outline (#115): a dark edge, a thin pale ring, a dark edge outside that, and a
              little glow. An SVG filter, not CSS drop-shadow: Safari doesn't apply CSS filters to
              elements inside an SVG. Sizes are in board units; the ball's own size and place don't change.
            */}
            {/*
              The grass (#163): one pattern per tile, the size of a hex's bounding box (the same for every hex),
              the square tile centred in it and covering it.
            */}
            {grass &&
              GRASS.map((t) => (
                <pattern key={t.id} id={t.id} patternUnits="objectBoundingBox" width="1" height="1">
                  <image href={t.href} x={(HEX_WIDTH - TILE) / 2} y={0} width={TILE} height={TILE} preserveAspectRatio="none" />
                </pattern>
              ))}
            {sheets.map((href) => (
              <SpriteFrames key={href} href={href} />
            ))}
            {/* The pitch's rectangle (#245): the fill hexes are cut off at it. */}
            <clipPath id="pitch-rect">
              <rect x={PITCH_RECT.x} y={PITCH_RECT.y} width={PITCH_RECT.width} height={PITCH_RECT.height} />
            </clipPath>
            <filter id="ball-glow" x="-40%" y="-40%" width="180%" height="180%" colorInterpolationFilters="sRGB">
              <feMorphology in="SourceAlpha" operator="dilate" radius="0.6" result="edgeIn" />
              <feMorphology in="SourceAlpha" operator="dilate" radius="1.8" result="ring" />
              <feMorphology in="SourceAlpha" operator="dilate" radius="2.4" result="edgeOut" />
              <feGaussianBlur in="edgeOut" stdDeviation="2.5" result="halo" />
              <feFlood floodColor="#fff3a8" />
              <feComposite in2="halo" operator="in" result="glow" />
              <feFlood floodColor="#1a1405" />
              <feComposite in2="edgeOut" operator="in" result="darkOut" />
              <feFlood floodColor="#fffbe0" />
              <feComposite in2="ring" operator="in" result="pale" />
              <feFlood floodColor="#1a1405" />
              <feComposite in2="edgeIn" operator="in" result="darkIn" />
              <feMerge>
                <feMergeNode in="glow" />
                <feMergeNode in="darkOut" />
                <feMergeNode in="pale" />
                <feMergeNode in="darkIn" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* Grass off the pitch filling its rectangle (#245): no part of play, nothing to tap. */}
          <g clipPath="url(#pitch-rect)" className="pitch-fill" aria-hidden="true">
            {FILL.map(({ hex, zone }) => (
              <g key={`f${hexKey(hex)}`}>
                <polygon points={hexPoints(hex, 0)} className={`fill ${zone}`} style={grass ? { fill: `url(#${HEX_TILE.get(hexKey(hex))!.id})` } : undefined} />
                {grass && <polygon points={hexPoints(hex, 0)} className={`tint ${zone}`} />}
                <polygon points={hexPoints(hex, 0)} className="fill-shade" />
              </g>
            ))}
          </g>
          {PITCH.map((hex) => (
            <polygon
              key={hexKey(hex)}
              points={hexPoints(hex)}
              className={zoneClass(hex)}
              style={grass ? { fill: `url(#${HEX_TILE.get(hexKey(hex))!.id})` } : undefined}
              data-hex={`${toColRow(hex).col},${toColRow(hex).row}`}
              onClick={() => tap(hex, touch.current)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && hover(hex)}
            />
          ))}
          {/* The zones over the grass: see-through, in their usual colours (#163). */}
          {grass &&
            PITCH.map((hex) => {
              const tint = zoneTint(hex)
              return tint ? <polygon key={`g${hexKey(hex)}`} points={hexPoints(hex)} className={`tint ${tint}`} /> : null
            })}
          {zones.map((hex) => (
            <polygon key={`z${hexKey(hex)}`} points={hexPoints(hex, 6)} className="zone" />
          ))}
          {reach.map((r) => (
            <polygon key={`r${hexKey(r.hex)}`} points={hexPoints(r.hex, 3)} className={`reach ${r.kind}${theirReach ? ' opponent' : ''}`} />
          ))}
          {leaps.map((hex) => (
            <polygon key={`l${hexKey(hex)}`} points={hexPoints(hex, 3)} className="reach leap" data-leap={`${toColRow(hex).col},${toColRow(hex).row}`} />
          ))}
          {bands.map((b) => (
            <polygon key={`b${hexKey(b.hex)}`} points={hexPoints(b.hex, 3)} className={`band ${b.band.replace(/\s+/g, '-').toLowerCase()}`} />
          ))}
          {PITCH.filter((hex) => targets.has(hexKey(hex))).map((hex) => (
            <polygon key={`t${hexKey(hex)}`} points={hexPoints(hex, 3)} className="target" />
          ))}
          {(confirm?.command.type === 'move' || confirm?.command.type === 'leap') && <polygon points={hexPoints(confirm.command.to, 3)} className="target" />}
          {confirm?.command.type === 'pass' && <polygon points={hexPoints(confirm.command.target, 3)} className="target" />}
          {(confirm?.command.type === 'block' || confirm?.command.type === 'foul') && game.players[confirm.command.targetId]?.hex && (
            <polygon points={hexPoints(game.players[confirm.command.targetId]!.hex!, 3)} className="target" />
          )}
          {/* The chalk (#245): straight lines, and the touchline round the pitch. */}
          <g className="chalk" aria-hidden="true">
            {LINES.map((l) => (
              <line key={l.id} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} className={`chalk-line ${l.id}`} />
            ))}
            <rect x={PITCH_RECT.x} y={PITCH_RECT.y} width={PITCH_RECT.width} height={PITCH_RECT.height} className="chalk-line touchline" />
          </g>
          {path && (
            <g className="path" data-path={path.hexes.map((hex) => `${toColRow(hex).col},${toColRow(hex).row}`).join(' ')}>
              <polyline points={path.hexes.map((hex) => `${hexCenter(hex).x},${hexCenter(hex).y}`).join(' ')} className="path-line" />
              {path.hexes.slice(1).map((hex, i) => (
                <circle
                  key={hexKey(hex)}
                  cx={hexCenter(hex).x}
                  cy={hexCenter(hex).y}
                  r={i === path.steps.length - 1 ? 7 : 5}
                  className={stepClass(path.steps[i]!, i === path.steps.length - 1)}
                />
              ))}
            </g>
          )}
          {players.map((p) => {
            const { x, y } = tokenCenter(p.hex!)
            const inCrowd = !onPitch(p.hex!)
            const icon = icons ? sheetFor(file, p) : null
            const classes = ['token', p.team, p.status]
            if (icon) classes.push('with-icon')
            // A sprite shows him down itself, lying (#208).
            if (icon && p.status !== 'standing') classes.push('icon-down')
            const active = p.id === game.activation?.playerId
            if (p.id === selected || active) classes.push('selected')
            if (p.activatedThisRound && !active) classes.push('done')
            if (interceptors.has(p.id)) classes.push('interceptor')
            if (inCrowd) classes.push('in-crowd')
            return (
              <g key={p.id} className={classes.join(' ')} data-player={p.id} onClick={inCrowd ? undefined : () => tap(p.hex!, touch.current)}>
                {inCrowd && <title>Pushed into the crowd</title>}
                {p.activatedThisRound && !active && !inCrowd && <title>Already activated this round</title>}
                <circle cx={x} cy={y} r={icon ? HEX_SIZE * 0.85 : HEX_SIZE * 0.72} />
                {icon ? (
                  <>
                    <PlayerSprite player={p} href={icon} x={x} y={y} />
                    <text x={x + HEX_SIZE * 0.5} y={y + HEX_SIZE * 0.62} textAnchor="middle" className="number">
                      {p.id.split('-').at(-1)}
                    </text>
                  </>
                ) : (
                  <text x={x} y={y + 5} textAnchor="middle">
                    {tokenLabel(file, p)}
                  </text>
                )}
                {p.status !== 'standing' && (
                  // Over a sprite, above his head where it doesn't cover him (#160); under the initials otherwise.
                  <text x={x} y={icon ? y - LABEL_ABOVE : y + HEX_SIZE * 0.62} textAnchor="middle" className="status" data-status={p.status}>
                    {p.status === 'stunned' ? 'stunned' : 'down'}
                  </text>
                )}
                {/* Not while he's down: no tackle zone then anyway, and the place is taken (#160). */}
                {p.winded && p.status === 'standing' && (
                  <text x={x} y={y - LABEL_ABOVE} textAnchor="middle" className="status">
                    winded
                  </text>
                )}
              </g>
            )
          })}
          {leavers.map(({ playerId, leaving, delay, stretcher }) => {
            const p = game.players[playerId]!
            const { x, y } = tokenCenter(leaving!)
            const icon = icons ? sheetFor(file, p) : null
            // His fall plays out, his icon shows over him, then he fades (#303).
            return (
              // Carried off (#317): he fades as the stretcher arrives and he's put on it.
              <g key={`leaving-${playerId}`} className={`token ${p.team} leaving${stretcher ? ' carried' : ''}${icon ? ' with-icon icon-down' : ''}`} data-leaving={playerId} style={{ animationDelay: `${delay + (stretcher ? RUN_ON_MS : EVENT_ICON_MS)}ms` }}>
                <circle cx={x} cy={y} r={icon ? HEX_SIZE * 0.85 : HEX_SIZE * 0.72} />
                {icon ? (
                  <PlayerSprite player={p} href={icon} x={x} y={y} />
                ) : (
                  <text x={x} y={y + 5} textAnchor="middle">
                    {tokenLabel(file, p)}
                  </text>
                )}
              </g>
            )
          })}
          <Stretchers list={stretchers} file={file} players={game.players} />
          {ballFlight && <BallInFlight flight={ballFlight} />}
          {/* Not while it's on its way, nor once the scorer celebrates his touchdown with it: it would cover him. */}
          {ball && !ballFlight && !held && (
            // data-ball: the hex it's shown in, for the e2e tests.
            // In the middle of its hex, in front of the carrier if there is one.
            <BallMark x={ball.x} y={ball.y} size={BALL} ball={`${toColRow(ballHex!).col},${toColRow(ballHex!).row}`} />
          )}
          {/* Over the ball, whose Pick-up's chance it may show (#358). */}
          {path && <RouteOdds game={game} route={path} />}
          {!held && !walking && !stage && !ballFlight && <BlockOdds game={game} />}
          {Object.values(eventIcons).map(({ playerId, icon, hex, delay }) => {
            const href = EVENT_ICONS[icon]
            if (!href) return null
            // Over the player's head, in front of everything.
            const { x, y } = tokenCenter(hex)
            return (
              <image
                key={playerId}
                href={href}
                className="event-icon"
                data-event-icon={icon}
                data-for={playerId}
                style={delay ? { animationDelay: `${delay}ms` } : undefined}
                x={x - EVENT_ICON / 2}
                y={y - HEX_SIZE * 0.55 - EVENT_ICON / 2}
                width={EVENT_ICON}
                height={EVENT_ICON}
              />
            )
          })}
          <Dice />
        </svg>
        <Captions />
        <BoardPrompt />
      </div>
      {zoomed && (
        <button type="button" className="zoom-reset" onClick={resetZoom} aria-label="Zoom out to the whole pitch" data-zoom-reset>
          1×
        </button>
      )}
      <RoundBanner />
      <CentreBanner />
    </div>
  )
}
