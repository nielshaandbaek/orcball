import { describe, expect, it } from 'vitest'
import { ACTION_ICONS, inRingOrder, RING_ORDER, ringSlot } from './actionRing'
import { ACTION_NAMES } from './labels'

describe('the ring of actions (#342)', () => {
  it('has a slot and an icon for every action', () => {
    expect([...RING_ORDER].sort()).toEqual(Object.keys(ACTION_NAMES).sort())
    for (const action of RING_ORDER) expect(ACTION_ICONS[action]).toBeTruthy()
  })

  it('puts Move at the top, then goes clockwise: Block, Blitz, Pass, Hand-off, Foul', () => {
    expect(ringSlot('move')).toEqual({ x: 0, y: -1 })
    expect(ringSlot('block')).toEqual({ x: 0.866, y: -0.5 })
    expect(ringSlot('blitz')).toEqual({ x: 0.866, y: 0.5 })
    expect(ringSlot('pass')).toEqual({ x: 0, y: 1 })
    expect(ringSlot('handOff')).toEqual({ x: -0.866, y: 0.5 })
    expect(ringSlot('foul')).toEqual({ x: -0.866, y: -0.5 })
  })

  it('sorts the options into ring order, whatever order they come in', () => {
    const options = (['foul', 'pass', 'move', 'handOff', 'blitz', 'block'] as const).map((action) => ({ action }))
    expect(inRingOrder(options, (o) => o.action).map((o) => o.action)).toEqual([...RING_ORDER])
  })
})
