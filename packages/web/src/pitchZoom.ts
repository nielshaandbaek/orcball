import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

// Pinch to zoom the pitch only (#366). On a phone or tablet two fingers on
// the pitch zoom and pan it inside its frame; the score bar, the buttons and
// the log keep their size and place. One finger still taps as before.
//
// The zoomed layer is given a real position and size (no CSS transform), so
// the SVG redraws sharp at any zoom, the HTML over it (pop-ups, captions)
// keeps its own size while staying on its hex, and position: fixed inside it
// still means the screen.

/** How the pitch sits in its frame: its size as a multiple of the frame's, and its top-left corner in fractions of the frame (0 or less). */
export type PitchView = { zoom: number; x: number; y: number }

export const NO_ZOOM: PitchView = { zoom: 1, x: 0, y: 0 }
export const MAX_ZOOM = 3

/** Zoom between 1× and MAX_ZOOM, and the pitch always covering the whole frame. */
export function clampView({ zoom, x, y }: PitchView): PitchView {
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom))
  const keep = (offset: number) => Math.min(0, Math.max(1 - z, offset))
  return { zoom: z, x: keep(x), y: keep(y) }
}

/** Two fingers: their midpoint in fractions of the frame, and how far apart they are (any unit, the same each time). */
export type Fingers = { x: number; y: number; span: number }

/**
 * The view as the fingers move from `from` to `to`: the zoom follows their
 * spread, and the point of the pitch under their midpoint stays under it, so
 * moving them together pans.
 */
export function pinched(start: PitchView, from: Fingers, to: Fingers): PitchView {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, (start.zoom * to.span) / Math.max(from.span, 1e-6)))
  // The point of the pitch (in fractions of the pitch) under the starting midpoint.
  const px = (from.x - start.x) / start.zoom
  const py = (from.y - start.y) / start.zoom
  return clampView({ zoom, x: to.x - px * zoom, y: to.y - py * zoom })
}

/** The layer's CSS box for a view: the pitch's place and size in its frame. */
export function viewBox(view: PitchView): { left: string; top: string; width: string; height: string } {
  const pct = (n: number) => `${+(n * 100).toFixed(4)}%`
  return { left: pct(view.x), top: pct(view.y), width: pct(view.zoom), height: pct(view.zoom) }
}

/** After a pinch, taps are ignored this long, so the fingers lifting don't select or move anything. */
const AFTER_PINCH_MS = 400

/**
 * Pinch and two-finger pan on the frame, applied straight to the layer's
 * style (no render per move). Returns whether the pitch is zoomed in, and a
 * way back to 1×.
 */
export function usePitchZoom(frame: RefObject<HTMLElement | null>, layer: RefObject<HTMLElement | null>): { zoomed: boolean; reset: () => void } {
  const view = useRef<PitchView>(NO_ZOOM)
  const [zoomed, setZoomed] = useState(false)
  // Bumped when a pinch ends: one render, so the pop-ups fit themselves into the frame again.
  const [, settled] = useState(0)

  const show = useCallback(
    (next: PitchView) => {
      view.current = next
      if (layer.current) Object.assign(layer.current.style, viewBox(next))
      setZoomed(next.zoom > 1.001)
    },
    [layer],
  )

  useEffect(() => {
    const el = frame.current
    if (!el) return
    const fingers = new Map<number, { x: number; y: number }>()
    let start: { view: PitchView; fingers: Fingers } | null = null
    // From a second finger down until all are up, and a moment after: no taps.
    let pinching = false
    let endedAt = -Infinity

    const measure = (): Fingers => {
      const [a, b] = [...fingers.values()]
      const box = el.getBoundingClientRect()
      return {
        x: ((a!.x + b!.x) / 2 - box.left) / box.width,
        y: ((a!.y + b!.y) / 2 - box.top) / box.height,
        span: Math.hypot(a!.x - b!.x, a!.y - b!.y),
      }
    }
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (fingers.size === 2) {
        pinching = true
        start = { view: view.current, fingers: measure() }
      }
    }
    const move = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (start && fingers.size >= 2) show(pinched(start.view, start.fingers, measure()))
    }
    const up = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return
      // A third finger lifting leaves two: carry on from where they are.
      if (fingers.size >= 2) start = { view: view.current, fingers: measure() }
      else start = null
      if (fingers.size === 0 && pinching) {
        pinching = false
        endedAt = performance.now()
        settled((n) => n + 1)
      }
    }
    // A tap that ends a pinch selects nothing (React's handlers sit at the root, past this capturing listener).
    const click = (e: MouseEvent) => {
      if (pinching || performance.now() - endedAt < AFTER_PINCH_MS) {
        e.stopPropagation()
        e.preventDefault()
      }
    }
    // Safari zooms the page on its own gesture events, whatever touch-action says.
    const noPageZoom = (e: Event) => e.preventDefault()
    const twoFingers = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault()
    }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('click', click, true)
    el.addEventListener('gesturestart', noPageZoom)
    el.addEventListener('gesturechange', noPageZoom)
    el.addEventListener('touchmove', twoFingers, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('click', click, true)
      el.removeEventListener('gesturestart', noPageZoom)
      el.removeEventListener('gesturechange', noPageZoom)
      el.removeEventListener('touchmove', twoFingers)
    }
  }, [frame, show])

  return { zoomed, reset: useCallback(() => show(NO_ZOOM), [show]) }
}
