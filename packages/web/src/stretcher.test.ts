import { fromColRow } from '@orcball/engine'
import { describe, expect, it } from 'vitest'
import type { EventIconAt } from './effects'
import { BOARD_HEIGHT } from './geometry'
import { CARRY_MS, LOAD_MS, RUN_ON_MS, STRETCHER_FRAMES, STRETCHER_MS, stretcherAt, stretchered, stretcherFrame, stretcherPath } from './stretcher'

const hex = fromColRow({ col: 9, row: 5 })
const icon = (over: Partial<EventIconAt>): EventIconAt => ({ playerId: 'away-lineman-1', icon: 'knocked-out', hex, leaving: hex, ...over })

describe('stretchered: who is carried off (#317)', () => {
  it('a player leaving Out or as a Casualty', () => {
    expect(stretchered([icon({}), icon({ playerId: 'p2', icon: 'injured' })]).map((i) => i.playerId)).toEqual(['away-lineman-1', 'p2'])
  })

  it('not one pushed into the crowd, nor one Stunned, nor one who stays on the pitch', () => {
    expect(stretchered([icon({ crowd: true }), icon({ crowd: true, icon: 'injured' })])).toEqual([])
    expect(stretchered([icon({ icon: 'stunned' })])).toEqual([])
    const { leaving: _, ...staying } = icon({})
    expect(stretchered([staying])).toEqual([])
  })
})

describe('stretcherPath and stretcherAt: on from one edge, off at the other', () => {
  const at = { x: 300, y: 200 }
  it.each([
    [0.1, 'top'],
    [0.9, 'bottom'],
  ])('random %f: in from the %s edge, out at the other', (r, edge) => {
    const path = stretcherPath(at, () => r)
    const fromTop = edge === 'top'
    expect(path.from.y < 0).toBe(fromTop)
    expect(path.from.y > BOARD_HEIGHT).toBe(!fromTop)
    expect(path.to.y > BOARD_HEIGHT).toBe(fromTop)
    expect(path.at).toEqual(at)
  })

  it('runs on to him, stands while he fades onto it, then carries him off; gone after', () => {
    const path = { from: { x: 500, y: -56 }, at, to: { x: 100, y: 600 } }
    expect(stretcherAt(path, 0)).toMatchObject({ x: 500, y: -56, loaded: 0, moving: true, facing: 'left' })
    expect(stretcherAt(path, RUN_ON_MS)).toMatchObject({ ...at, loaded: 0, moving: false })
    expect(stretcherAt(path, RUN_ON_MS + LOAD_MS / 2)).toMatchObject({ ...at, loaded: 0.5, moving: false })
    expect(stretcherAt(path, RUN_ON_MS + LOAD_MS + CARRY_MS / 2)).toMatchObject({ x: 200, y: 400, loaded: 1, facing: 'left' })
    expect(stretcherAt(path, STRETCHER_MS)).toBeNull()
    expect(stretcherAt(path, -1)).toBeNull()
    expect(STRETCHER_MS).toBe(2_900)
  })

  it('faces the way it runs: right, then on its way off to the right', () => {
    const path = { from: { x: 100, y: -56 }, at, to: { x: 600, y: 600 } }
    expect(stretcherAt(path, 10)!.facing).toBe('right')
    expect(stretcherAt(path, RUN_ON_MS + LOAD_MS + 10)!.facing).toBe('right')
  })

  it('cycles the 8 running frames, and stands on the first while loading', () => {
    expect(stretcherFrame(0, true)).toBe(0)
    expect(stretcherFrame(95, true)).toBe(1)
    expect(stretcherFrame(90 * STRETCHER_FRAMES + 5, true)).toBe(0)
    expect(stretcherFrame(300, false)).toBe(0)
  })
})
