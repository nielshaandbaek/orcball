import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../clock'
import { DIE_FACE_MS, DIE_FADE_MS, DIE_FRAME_MS, DIE_FRAMES, DIE_SHEET_FRAMES, DIE_STEP_MS, DIE_TUMBLE_MS, type DieRoll } from '../dice'
import { HEX_SIZE, tokenCenter } from '../geometry'
import { usePrefs } from '../prefs'
import { useMatch } from '../store'

/** The dice sheets (art/dice), by colour: home rolls red, away blue. */
const SHEETS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../../../art/dice/*.png', { eager: true, import: 'default', query: '?url' })).map(([path, url]) => [
    path.split('/').at(-1)!.replace(/\.png$/, ''),
    url,
  ]),
)

/** The die's size, beside the player. */
const DIE = HEX_SIZE * 1.25

type Shown = DieRoll & { key: number; start: number }

let nextKey = 0

/**
 * The dice the last command rolled (#307): each tumbles by its player, one
 * after another, then fades as the face rolled shows under him in white. Each
 * is drawn from the clock, frame by frame, so Safari doesn't blank it (#286).
 * With reduced motion, just the face.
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
    setShown((s) => [...s, ...found.map((d, i) => ({ ...d, key: ++nextKey, start: at + i * DIE_STEP_MS }))])
  }, [found, on])

  // Ticks while anything shows; stops when the last face has faded.
  const busy = shown.length > 0
  useEffect(() => {
    if (!busy) return
    const tick = () => {
      const t = Date.now()
      setNow(t)
      setShown((s) => {
        const left = s.filter((d) => t < d.start + DIE_TUMBLE_MS + DIE_FACE_MS)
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
  // Only a player's latest die that has started: armour then injury, or a re-roll, replace the one before.
  const started = shown.filter((d) => d.start <= now)
  const latest = started.filter((d) => !started.some((o) => o.playerId === d.playerId && o.start > d.start))
  return (
    <g className="dice" pointerEvents="none">
      {latest.map((d) => {
        const { x, y } = tokenCenter(d.hex)
        const t = now - d.start
        const tumble = reduced ? 0 : DIE_TUMBLE_MS
        const href = SHEETS[d.team === 'home' ? 'red' : 'blue']
        const dieOpacity = t < DIE_TUMBLE_MS ? 1 : Math.max(0, 1 - (t - DIE_TUMBLE_MS) / DIE_FADE_MS)
        const faceAge = t - tumble
        const faceEnd = DIE_TUMBLE_MS + DIE_FACE_MS - tumble
        const faceOpacity = faceAge < 0 ? 0 : Math.min(1, faceAge / 120, (faceEnd - faceAge) / 400)
        const f = Math.min(DIE_FRAMES - 1, Math.floor(t / DIE_FRAME_MS))
        return (
          <g key={d.key} data-die={d.playerId} data-face={d.face}>
            {!reduced && href && dieOpacity > 0 && (
              // One square frame of the row: the sheet slid along under a square window.
              <svg x={x + HEX_SIZE * 0.3} y={y - HEX_SIZE * 0.55 - DIE / 2} width={DIE} height={DIE} viewBox="0 0 1 1" opacity={dieOpacity} className="die" data-frame={f}>
                <image href={href} x={-f} y={0} width={DIE_SHEET_FRAMES} height={1} preserveAspectRatio="none" />
              </svg>
            )}
            {faceOpacity > 0 && (
              <text className="die-face" x={x} y={y + HEX_SIZE * 0.92} opacity={faceOpacity}>
                {d.face}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}
