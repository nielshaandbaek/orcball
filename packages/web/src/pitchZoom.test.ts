import { describe, expect, it } from 'vitest'
import { clampView, MAX_ZOOM, NO_ZOOM, pinched, viewBox } from './pitchZoom'

describe('pinch to zoom the pitch (#366)', () => {
  it('keeps the zoom between 1× and the most, and the pitch over the whole frame', () => {
    expect(clampView({ zoom: 0.5, x: 0.2, y: -0.3 })).toEqual(NO_ZOOM)
    expect(clampView({ zoom: 5, x: -9, y: 1 })).toEqual({ zoom: MAX_ZOOM, x: 1 - MAX_ZOOM, y: 0 })
    expect(clampView({ zoom: 2, x: -0.5, y: -0.25 })).toEqual({ zoom: 2, x: -0.5, y: -0.25 })
  })

  it('zooms with the fingers’ spread, about their midpoint', () => {
    // Fingers spread to twice the distance around the middle of the frame: the middle stays put.
    const view = pinched(NO_ZOOM, { x: 0.5, y: 0.5, span: 100 }, { x: 0.5, y: 0.5, span: 200 })
    expect(view).toEqual({ zoom: 2, x: -0.5, y: -0.5 })
    // The pitch's middle is still under the midpoint.
    expect(view.x + 0.5 * view.zoom).toBeCloseTo(0.5)
  })

  it('pans when both fingers move together, but not past the frame’s edge', () => {
    const start = { zoom: 2, x: -0.5, y: -0.5 }
    expect(pinched(start, { x: 0.5, y: 0.5, span: 100 }, { x: 0.6, y: 0.4, span: 100 })).toEqual({ zoom: 2, x: -0.4, y: -0.6 })
    expect(pinched(start, { x: 0.5, y: 0.5, span: 100 }, { x: 1.5, y: 0.5, span: 100 })).toEqual({ zoom: 2, x: 0, y: -0.5 })
  })

  it('stops at 1× when pinched in, the whole pitch in its frame', () => {
    expect(pinched({ zoom: 2, x: -1, y: 0 }, { x: 0.8, y: 0.2, span: 300 }, { x: 0.8, y: 0.2, span: 50 })).toEqual(NO_ZOOM)
  })

  it('gives the layer its place and size in the frame', () => {
    expect(viewBox(NO_ZOOM)).toEqual({ left: '0%', top: '0%', width: '100%', height: '100%' })
    expect(viewBox({ zoom: 2.5, x: -0.75, y: -1 })).toEqual({ left: '-75%', top: '-100%', width: '250%', height: '250%' })
  })
})
