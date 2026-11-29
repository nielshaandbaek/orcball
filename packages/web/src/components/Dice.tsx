import { useEffect, useRef, useState } from 'react'
import type { TeamId } from '@orcball/engine'
import { useReducedMotion } from '../clock'
import {
  DIE_FACE_FADE_MS,
  DIE_FACE_MS,
  DIE_FADE_MS,
  DIE_FRAME_MS,
  DIE_FRAMES,
  DIE_SHEET_FRAMES,
  DIE_TUMBLE_MS,
  type DieRoll,
  diceStarts,
} from '../dice'
import { HEX_WIDTH } from '../geometry'
import { PITCH_RECT } from '../pitch'
import { usePrefs } from '../prefs'
import { useMatch } from '../store'

/** The dice sheets (art/dice), by colour: home rolls red, away blue. */
const SHEETS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../../../art/dice/*.png', { eager: true, import: 'default', query: '?url' })).map(([path, url]) => [
    path.split('/').at(-1)!.replace(/\.png$/, ''),
    url,
  ]),
)

/** The die's size: large, three hexes across. */
const DIE = HEX_WIDTH * 3

/** Where a team's die goes: the middle of its half (home defends the left end, away the right). */
function dieCentre(team: TeamId): { x: number; y: number } {
  const { x, y, width, height } = PITCH_RECT
  return { x: x + width * (team === 'home' ? 0.25 : 0.75), y: y + height / 2 }
}

type Shown = DieRoll & { key: number; start: number }

let nextKey = 0

/**
 * The dice the last command rolled (#307): each tumbles, large, in the middle
 * of its team's half, then the face rolled shows on top of it as the die
 * fades; the face fades 1.5 s later. A command's rolls follow one another, a
 * team's newer die replacing the one before. Drawn frame by frame from the
 * clock, so Safari doesn't blank it (#286). With reduced motion, just the face.
 */
export function Dice() {
  const found = useMatch((s) => s.lastDice)
  const on = usePrefs((s) => s.dice)
  const reduced = useReducedMotion()
  const [shown, setShown] = useState<Shown[]>([])
  const [now, setNow] = useState(() => Date.now())
  const frame = useRef<number | null>(null)

  useEffect(() => {
    if (!on || found.length === 0) return
    const at = Date.now()
    const starts = diceStarts(found)
    setShown((s) => [...s, ...found.map((d, i) => ({ ...d, key: ++nextKey, start: at + starts[i]! }))])
  }, [found, on])

  // Ticks while anything shows; stops when the last face has faded.
  const busy = shown.length > 0
  useEffect(() => {
    if (!busy) return
    const tick = () => {
      const t = Date.now()
      setNow(t)
      setShown((s) => {
        const left = s.filter((d) => t < d.start + DIE_TUMBLE_MS + DIE_FACE_MS + DIE_FACE_FADE_MS)
        return left.length === s.length ? s : left
      })
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current)
    }
  }, [busy])

  if (!on) return null
  // Each team's latest die that has started: a newer roll replaces the one before.
  const started = shown.filter((d) => d.start <= now)
  const latest = started.filter((d) => !started.some((o) => o.team === d.team && o.start > d.start))
  return (
    <g className="dice" pointerEvents="none">
      {latest.map((d) => {
        const { x, y } = dieCentre(d.team)
        const t = now - d.start
        const tumble = reduced ? 0 : DIE_TUMBLE_MS
        const href = SHEETS[d.team === 'home' ? 'red' : 'blue']
        const dieOpacity = t < DIE_TUMBLE_MS ? 1 : Math.max(0, 1 - (t - DIE_TUMBLE_MS) / DIE_FADE_MS)
        const faceAge = t - tumble
        const faceOpacity = faceAge < 0 ? 0 : Math.min(1, faceAge / 120, 1 - (faceAge - DIE_FACE_MS) / DIE_FACE_FADE_MS)
        const f = Math.min(DIE_FRAMES - 1, Math.floor(t / DIE_FRAME_MS))
        return (
          <g key={d.key} data-die={d.team} data-for={d.playerId} data-face={d.face}>
            {!reduced && href && dieOpacity > 0 && (
              // One square frame of the row: the sheet slid along under a square window.
              <svg x={x - DIE / 2} y={y - DIE / 2} width={DIE} height={DIE} viewBox="0 0 1 1" opacity={dieOpacity} className="die" data-frame={f}>
                <image href={href} x={-f} y={0} width={DIE_SHEET_FRAMES} height={1} preserveAspectRatio="none" />
              </svg>
            )}
            {faceOpacity > 0 && (
              <text className="die-face" x={x} y={y} opacity={faceOpacity}>
                {d.face}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}
