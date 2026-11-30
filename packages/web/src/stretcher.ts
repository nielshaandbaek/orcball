import type { TeamId } from '@orcball/engine'
import type { EventIconAt } from './effects'
import { BOARD_HEIGHT } from './geometry'
import { PITCH_RECT } from './pitch'

// Goblin stretcher bearers (#317): a player taken off the pitch Out or as a
// Casualty, not pushed into the crowd, is carried off. Once his fall is over
// (and his icon shows), the stretcher runs on from a random point on the top
// or bottom edge of the board to where he lies; he fades onto it, and it
// carries him off to a random point on the opposite edge.

/** The sheet: one row of 8 frames, 192 × 96 each, the goblins running right. */
export const STRETCHER_FRAMES = 8
export const STRETCHER_FRAME_MS = 90
/** Drawn at the players' scale: a 96 px cell is 56 board units, so a frame is 112 × 56. */
export const STRETCHER_WIDTH = 112
export const STRETCHER_HEIGHT = 56

/** Running on, loading him (he fades onto it), carrying him off. */
export const RUN_ON_MS = 1_200
export const LOAD_MS = 500
export const CARRY_MS = 1_200
export const STRETCHER_MS = RUN_ON_MS + LOAD_MS + CARRY_MS

type Point = { x: number; y: number }

/** One stretcher's trip: from an edge to the player and off the other edge. */
export type StretcherPath = { from: Point; at: Point; to: Point }

/** The players a command's event icons send off on a stretcher: Out or a Casualty, not from the crowd. */
export function stretchered(icons: readonly EventIconAt[]): EventIconAt[] {
  return icons.filter((i) => i.leaving && !i.crowd && (i.icon === 'knocked-out' || i.icon === 'injured'))
}

/**
 * The trip for a player lying at `at`: in from a random point on the top or
 * bottom edge (`random` picks, 0 ≤ r < 1), out at a random point on the
 * other. The points are just off the board, so the stretcher runs on and off.
 */
export function stretcherPath(at: Point, random: () => number = Math.random): StretcherPath {
  const top = random() < 0.5
  const edgeX = () => PITCH_RECT.x + STRETCHER_WIDTH / 2 + random() * (PITCH_RECT.width - STRETCHER_WIDTH)
  const above = -STRETCHER_HEIGHT
  const below = BOARD_HEIGHT + STRETCHER_HEIGHT
  return { from: { x: edgeX(), y: top ? above : below }, at, to: { x: edgeX(), y: top ? below : above } }
}

/** Smooth start and stop: eased in and out, like a thrown ball's arc in time. */
const ease = (t: number) => t * t * (3 - 2 * t)

/**
 * Where the stretcher is `t` ms into its trip, which way it faces, and how
 * far the player has faded onto it (0 lying on his hex, 1 on the stretcher).
 * Null once it's gone.
 */
export function stretcherAt(path: StretcherPath, t: number): { x: number; y: number; facing: 'left' | 'right'; loaded: number; moving: boolean } | null {
  if (t < 0 || t >= STRETCHER_MS) return null
  const between = (a: Point, b: Point, f: number) => ({ x: a.x + (b.x - a.x) * ease(f), y: a.y + (b.y - a.y) * ease(f) })
  const facing = (a: Point, b: Point): 'left' | 'right' => (b.x < a.x ? 'left' : 'right')
  if (t < RUN_ON_MS) return { ...between(path.from, path.at, t / RUN_ON_MS), facing: facing(path.from, path.at), loaded: 0, moving: true }
  if (t < RUN_ON_MS + LOAD_MS) return { ...path.at, facing: facing(path.from, path.at), loaded: (t - RUN_ON_MS) / LOAD_MS, moving: false }
  const f = (t - RUN_ON_MS - LOAD_MS) / CARRY_MS
  return { ...between(path.at, path.to, f), facing: facing(path.at, path.to), loaded: 1, moving: true }
}

/** The running frame `t` ms in; standing still (loading) shows the first. */
export function stretcherFrame(t: number, moving: boolean): number {
  return moving ? Math.floor(t / STRETCHER_FRAME_MS) % STRETCHER_FRAMES : 0
}

/** A stretcher on its way: whose, his team, the trip, and when it starts (Date.now()). */
export type Stretcher = { key: number; playerId: string; team: TeamId; path: StretcherPath; start: number }
