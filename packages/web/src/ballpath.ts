import { fromColRow, type GameEvent, type GameState, type Hex, neighbours, onPitch, TEAM_SIDES } from '@orcball/engine'
import { HEX_WIDTH, hexCenter, tokenCenter } from './geometry'

// The ball's way in one command, as segments for the board to play (#171,
// after #161 and #142). A ball in the air flies; a ball on the ground hops.
// The engine reports it all in order: `kicked`, a Pass roll and
// `intercepted`, `ballMoved` with its `how`, and `ballOut`.
//
// - Kick-off: one flight from the middle of the kicking team's half to where
//   it comes down. The drift (`how: 'kick'`) is where it lands, not a way it
//   travels, so it isn't shown hex by hex. It takes longer and rises higher
//   than any pass (#346), so it can be followed.
// - Pass: one flight from the thrower to the target, or to the interceptor.
//   A failed pass's scatters are its deviation in the air: one flight to
//   where they end.
// - Throw-in: a hop to the edge, a pause at the crowd, then a flight back in.
// - Bounce: a hop a hex, once the ball is on the ground.
// - Off the pitch in the air (a kick or pass drifting out, a throw-in going
//   out again): the flight ends at the crowd.

export type Point = { x: number; y: number }

export type SegmentKind = 'flight' | 'hop' | 'pause' | 'slide'

/**
 * One piece of the ball's way: from one point to another in `ms`, rising
 * `height` board units at its middle. `hex` is the hex it's heading for
 * (null for the crowd), for the board's data-ball.
 */
export type BallSegment = { kind: SegmentKind; from: Point; to: Point; ms: number; height: number; hex: Hex | null }

export const HOP_MS = 150
export const CROWD_PAUSE_MS = 400
const HOP_HEIGHT = 7

/** A flight's time by its length in hexes: about 0.6 s for a short one up to 1 s. */
export function flightMs(hexes: number): number {
  return Math.min(1000, Math.max(600, 400 + 50 * hexes))
}

/** How high a flight rises at its middle: higher the longer it is. */
export function flightHeight(hexes: number): number {
  return Math.min(70, 12 + 5 * hexes)
}

/** A kick-off's flight time, however far it goes (#346): long enough to follow. */
export const KICK_MS = 2000

/** How high a kick-off rises at its middle (#346): half again as high as a pass over the same distance. */
export function kickHeight(hexes: number): number {
  return 1.5 * flightHeight(hexes)
}

/** Where a kick-off is kicked from: the middle of the kicking team's half. */
function kickFrom(team: 'home' | 'away'): Hex {
  return fromColRow({ col: TEAM_SIDES[team] === 'left' ? 5 : 14, row: 5 })
}

/** Just past the touchline next to a hex the ball went out from: where the crowd is. */
function crowdPoint(lastHex: Hex): Point {
  const at = hexCenter(lastHex)
  const off = neighbours(lastHex).find((n) => !onPitch(n))
  if (!off) return at
  const out = hexCenter(off)
  return { x: at.x + (out.x - at.x) * 0.6, y: at.y + (out.y - at.y) * 0.6 }
}

/** Where a pass in these events is aimed: the `passed` event, or the pass waiting on an interceptor or a re-roll. */
function passTarget(before: Pick<GameState, 'pending'>, events: readonly GameEvent[]): Hex | null {
  const passed = events.find((e) => e.type === 'passed')
  if (passed?.type === 'passed') return passed.target
  const data = before.pending?.data as { target?: Hex; data?: { target?: Hex } } | null | undefined
  return data?.target ?? data?.data?.target ?? null
}

/** A flight from a point to another, timed and raised by its length; a kick-off's slower and higher (#346). */
function flightBetween(from: Point, to: Point, hex: Hex | null, kick = false): BallSegment {
  const hexes = Math.round(Math.hypot(to.x - from.x, to.y - from.y) / HEX_WIDTH)
  return kick ? { kind: 'flight', from, to, ms: KICK_MS, height: kickHeight(hexes), hex } : { kind: 'flight', from, to, ms: flightMs(hexes), height: flightHeight(hexes), hex }
}

/** The ball's way through a command's events, given the position it was sent in. */
export function ballSegments(before: Pick<GameState, 'players' | 'pending' | 'activation'>, events: readonly GameEvent[]): BallSegment[] {
  const segments: BallSegment[] = []
  const thrower = before.activation ? (before.players[before.activation.playerId]?.hex ?? null) : null
  // A Pass roll waiting to see whether the ball leaves his hands (not on a fumble, nor while a re-roll is offered).
  // Answering the re-roll offer counts too: taking the failure throws the ball with no new roll.
  let passRolled = before.pending?.kind === 'passing.throw'
  // The ball in the air: where it was thrown or kicked from, the hex it will come down on so far, and whether it's a kick-off.
  let air: { from: Point; to: Hex; kick?: boolean } | null = null

  const last = () => segments.at(-1)?.to ?? null
  /** The ball comes down: one flight to where it lands, or to the crowd if it went out. */
  const land = (crowd: Point | null = null) => {
    if (!air) return
    segments.push(flightBetween(air.from, crowd ?? tokenCenter(air.to), crowd ? null : air.to, air.kick))
    air = null
  }
  const throwFrom = (): Point | null => (thrower ? tokenCenter(thrower) : null)

  for (const e of events) {
    if (e.type === 'kicked') {
      air = { from: tokenCenter(kickFrom(e.team)), to: e.hex, kick: true }
    } else if (e.type === 'rolled' && e.test === 'Pass') {
      passRolled = true
    } else if (e.type === 'fumbled') {
      // A fumble never leaves his hands: it bounces from his hex.
      passRolled = false
    } else if (e.type === 'intercepted') {
      passRolled = false
      const interceptor = before.players[e.playerId]?.hex
      const from = throwFrom()
      if (from && interceptor) segments.push(flightBetween(from, tokenCenter(interceptor), interceptor))
    } else if (e.type === 'ballMoved') {
      if (e.how === 'kick' || e.how === 'scatter') {
        // Still in the air: a kick-off's drift, or a failed pass's deviation. Only where it ends is shown.
        if (!air) {
          const from = passRolled ? throwFrom() : null
          passRolled = false
          air = { from: from ?? tokenCenter(e.from), to: e.to }
        }
        air.to = e.to
        continue
      }
      if (e.how === 'throwIn') {
        if (!air) {
          // From the crowd, after a moment there.
          const from = last() ?? tokenCenter(e.from)
          if (segments.length > 0 && segments.at(-1)!.hex === null) segments.push({ kind: 'pause', from, to: from, ms: CROWD_PAUSE_MS, height: 0, hex: null })
          air = { from, to: e.to }
        }
        air.to = e.to
        continue
      }
      // On the ground: an accurate pass to an empty hex lands first, then it bounces.
      if (passRolled) flyPass()
      land()
      segments.push({ kind: 'hop', from: tokenCenter(e.from), to: tokenCenter(e.to), ms: HOP_MS, height: HOP_HEIGHT, hex: e.to })
    } else if (e.type === 'ballOut') {
      if (air) {
        land(crowdPoint(e.lastHex))
        continue
      }
      // Bounced off the pitch: a hop to the crowd.
      const from = last() ?? tokenCenter(e.lastHex)
      segments.push({ kind: 'hop', from, to: crowdPoint(e.lastHex), ms: HOP_MS, height: HOP_HEIGHT, hex: null })
    } else if (passRolled && (e.type === 'ballCaught' || e.type === 'catchDeclined' || (e.type === 'rolled' && e.test === 'Catch'))) {
      flyPass()
    } else if (air && (e.type === 'ballCaught' || e.type === 'catchDeclined' || (e.type === 'rolled' && e.test === 'Catch') || e.type === 'ballSettled' || e.type === 'touchback')) {
      // It comes down on a player, or on the ground, before anything else happens.
      land()
    }
  }
  land()
  return segments

  function flyPass() {
    passRolled = false
    const target = passTarget(before, events)
    const from = throwFrom()
    if (from && target) segments.push(flightBetween(from, tokenCenter(target), target))
  }
}

/** With reduced motion: no arcs, no pauses, one short slide from where the ball starts to where it ends. */
export function stillSegments(segments: readonly BallSegment[]): BallSegment[] {
  const first = segments[0]
  const end = segments.at(-1)
  if (!first || !end) return []
  return [{ kind: 'slide', from: first.from, to: end.to, ms: 250, height: 0, hex: end.hex }]
}

/** Where the ball is `elapsed` ms into its way: the segment, its progress (0–1), the point under it and its height. */
export function ballAt(segments: readonly BallSegment[], elapsed: number): { segment: BallSegment; t: number; at: Point; lift: number } | null {
  let start = 0
  for (const segment of segments) {
    if (elapsed < start + segment.ms) {
      const t = Math.max(0, (elapsed - start) / segment.ms)
      const at = { x: segment.from.x + (segment.to.x - segment.from.x) * t, y: segment.from.y + (segment.to.y - segment.from.y) * t }
      return { segment, t, at, lift: segment.height * 4 * t * (1 - t) }
    }
    start += segment.ms
  }
  return null
}

export const totalMs = (segments: readonly BallSegment[]) => segments.reduce((sum, s) => sum + s.ms, 0)

// The ball's look on its way (#354). The sprite is a sheet of SPIRAL_FRAMES
// frames of the ball lying level and spinning about its long axis.

/** The frames on the spiral sheet, a full turn, and how long a turn takes. */
export const SPIRAL_FRAMES = 16
export const SPIRAL_TURN_MS = 480

/** The ball at rest lies like the old sprite, nose up to the right (#354). */
export const REST_ANGLE = -41

/** A turn of the long axis brought within ±90°: a ball has no front, so its laces stay on top. */
function axisAngle(degrees: number): number {
  let a = ((degrees % 180) + 180) % 180
  if (a > 90) a -= 180
  return a
}

/**
 * The angle of the ball's long axis `t` into a flight, in SVG degrees
 * (clockwise from level): along its way on screen, the arc included, so the
 * nose rises at the start and dips as it comes down.
 */
export function flightAngle(segment: Pick<BallSegment, 'from' | 'to' | 'height'>, t: number): number {
  const vx = segment.to.x - segment.from.x
  // The screen point is from + (to − from)·t, lifted by height·4t(1−t).
  const vy = segment.to.y - segment.from.y - segment.height * 4 * (1 - 2 * t)
  if (vx === 0 && vy === 0) return REST_ANGLE
  return axisAngle((Math.atan2(vy, vx) * 180) / Math.PI)
}

/** The spiral frame `elapsed` ms into the ball's way, looping a turn every SPIRAL_TURN_MS. */
export function spiralFrame(elapsed: number): number {
  return Math.floor((Math.max(0, elapsed) / SPIRAL_TURN_MS) * SPIRAL_FRAMES) % SPIRAL_FRAMES
}
