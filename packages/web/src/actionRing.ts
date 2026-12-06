import type { ActionType } from '@orcball/engine'
import blitzIcon from '../../../art/icons/actions/blitz.png'
import blockIcon from '../../../art/icons/actions/block.png'
import foulIcon from '../../../art/icons/actions/foul.png'
import handOffIcon from '../../../art/icons/actions/hand-off.png'
import moveIcon from '../../../art/icons/actions/move.png'
import passIcon from '../../../art/icons/actions/pass.png'

// The selected player's actions as icons in a ring around him (#342).

/** The actions around the ring, clockwise from the top: each always in the same place. */
export const RING_ORDER: readonly ActionType[] = ['move', 'block', 'blitz', 'pass', 'handOff', 'foul']

/** Each action's icon (art/icons/actions). */
export const ACTION_ICONS: Record<ActionType, string> = {
  move: moveIcon,
  block: blockIcon,
  blitz: blitzIcon,
  pass: passIcon,
  handOff: handOffIcon,
  foul: foulIcon,
}

/**
 * Where an action's icon sits on the ring, as a unit vector from the player's
 * centre (y down, as on the screen): Move straight up, then clockwise, one
 * slot every 60°. The slots fall between his neighbouring hexes, which are
 * at 0°, 60°, … on a pointy-top board, so the icons cover as little of the
 * players next to him as they can.
 */
export function ringSlot(action: ActionType): { x: number; y: number } {
  const i = RING_ORDER.indexOf(action)
  if (i < 0) throw new Error(`No slot on the ring for ${action}`)
  const angle = ((-90 + 60 * i) * Math.PI) / 180
  // Rounded so the CSS stays tidy and an icon straight above sits at exactly x = 0.
  const round = (n: number) => Math.round(n * 1000) / 1000 + 0
  return { x: round(Math.cos(angle)), y: round(Math.sin(angle)) }
}

/** Options in ring order: the ones for actions not on the ring are dropped. */
export function inRingOrder<T>(items: readonly T[], actionOf: (item: T) => ActionType): T[] {
  return items.filter((item) => RING_ORDER.includes(actionOf(item))).sort((a, b) => RING_ORDER.indexOf(actionOf(a)) - RING_ORDER.indexOf(actionOf(b)))
}
