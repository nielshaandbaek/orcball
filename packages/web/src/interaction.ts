import {
  apply,
  availableCommands,
  canonicalJson,
  type Command,
  type CommandOption,
  type GameState,
  type Hex,
  hexEquals,
  previewRolls,
  reachableHexes,
  type StepKind,
  stepKinds,
  type TeamId,
} from '@orcball/engine'
import { blockLabels } from './odds'

// What a tap on the board means, decided only from the engine's command
// options and reachable hexes, so the UI holds no rules. A tap gives a command
// to send, a path to walk, a new selection, or a message (usually the
// engine's reason a move isn't allowed).

// A path is previewed before it's walked (#113): with a mouse by hovering, so
// one click moves; on touch by a first tap, so a second tap on the same hex moves.

/**
 * `follow`, with a command: what to do on the same hex once it's sent (#293).
 * 'path' shows the way there, 'tap' taps the hex again (the target of the
 * action just started, or of a player who has just stood up, #335). `then`,
 * with a command: the path to walk once it's sent (a prone player stands up
 * and goes, #335).
 */
export type TapResult = {
  command?: Command
  select?: string | null
  message?: string
  path?: Hex[]
  preview?: Hex
  follow?: 'path' | 'tap'
  then?: Hex[]
  /** From v37 (#348): the opponent a first tap picked for a block, or null to drop the pick. */
  pick?: string | null
  /** With `path` (#348): the opponent to block once he has walked up to him, in a Blitz. */
  thenBlock?: string
}

/**
 * How the tap was made: by touch (or pen), the hex whose path a first tap is
 * showing, if any, and the opponent a first tap picked for a block (#348).
 */
export type Pointer = { touch: boolean; previewed: Hex | null; picked?: string | null }

const MOUSE: Pointer = { touch: false, previewed: null }

/** The way the active player would go: hex centre to hex centre from where he stands, and what each step takes. */
export type Route = { hexes: Hex[]; steps: StepKind[] }

/** Whether the engine lets the active player take a step now: his action involves moving and he has MA left. */
export function canStep(options: CommandOption[]): boolean {
  return options.some((o) => o.available && o.command.type === 'move')
}

/**
 * The active player's Stand up, when a tap on the board can stand him up
 * (#335): he's down and may stand. Null otherwise.
 */
export function standUpOption(options: CommandOption[]): CommandOption | null {
  return find(options, (c) => c.type === 'standUp') ?? null
}

/**
 * Whether the active player is down and, once up, could step (#335): a tap
 * on a hex he can reach stands him up and moves him there. Not when standing
 * takes a roll (Jump Up on a Block action, which doesn't move anyway).
 */
export function standsToStep(state: GameState, options: CommandOption[]): boolean {
  const stand = standUpOption(options)
  if (!stand?.available || previewRolls(state, stand.command).length > 0) return false
  return canStep(availableCommands(apply(state, stand.command).state))
}

/** Whether a tap on a hex can move the active player there: he can step, or stand up and step (#335). */
export function canMove(state: GameState, options: CommandOption[]): boolean {
  return canStep(options) || standsToStep(state, options)
}

/** The route the active player would take to a hex, as the engine would walk it, or null if he can't get there. */
export function routeTo(state: GameState, target: Hex): Route | null {
  const player = state.activation ? state.players[state.activation.playerId] : null
  if (!player?.hex) return null
  const reach = reachableHexes(state, player.id).find((r) => hexEquals(r.hex, target))
  return reach ? { hexes: [player.hex, ...reach.path], steps: stepKinds(reach) } : null
}

/** What's left of a route from where the player stands now, or null if he's no longer on it. */
export function routeFrom(route: Route, at: Hex): Route | null {
  const i = route.hexes.findIndex((hex) => hexEquals(hex, at))
  return i < 0 || i === route.hexes.length - 1 ? null : { hexes: route.hexes.slice(i), steps: route.steps.slice(i) }
}

export function commandKey(command: Command): string {
  return canonicalJson(command)
}

function find(options: CommandOption[], match: (c: Command) => boolean): CommandOption | undefined {
  return options.find((o) => match(o.command))
}

function playerAt(state: GameState, hex: Hex) {
  return Object.values(state.players).find((p) => p.hex && hexEquals(p.hex, hex)) ?? null
}

/** Pending decision choices tied to this hex (push hexes, touchback players, interceptors). */
function decisionAt(state: GameState, hex: Hex): Command | null {
  const choice = state.pending?.choices.find((c) => c.hex && hexEquals(c.hex, hex))
  return choice ? { type: 'decide', choice: choice.id } : null
}

const TARGETED = new Set(['block', 'foul', 'handOff'])

/**
 * Who is selected during a human's setup (#151): the first player still on
 * the bench, so each tap on the pitch places the next one. Nobody once the
 * team is full or the bench is empty, during the computer's setup (`computer`
 * is the team it plays), or outside setup. Tapping a player still selects him.
 */
export function setupSelection(state: GameState, options: CommandOption[], computer: TeamId | null): string | null {
  if (state.phase !== 'Setup' || state.pending || state.turnOwner === computer) return null
  const team = state.turnOwner
  const onPitch = Object.values(state.players).filter((p) => p.team === team && p.hex !== null).length
  if (onPitch >= state.config.match.playersOnPitch) return null
  const next = Object.values(state.players).find(
    (p) => p.team === team && p.hex === null && options.some((o) => o.command.type === 'place' && o.command.playerId === p.id),
  )
  return next?.id ?? null
}

export function tapHex(
  state: GameState,
  options: CommandOption[],
  selected: string | null,
  hex: Hex,
  /** Aiming a pass, or the Leap button is on (v19): a tap picks the target. */
  mode: 'pass' | 'leap' | null = null,
  pointer: Pointer = MOUSE,
): TapResult {
  if (state.pending) {
    const command = decisionAt(state, hex)
    return command ? { command } : { message: state.pending.prompt }
  }

  if (state.phase === 'Setup') {
    const occupant = playerAt(state, hex)
    if (occupant && occupant.team === state.turnOwner && occupant.id !== selected) return { select: occupant.id }
    if (!selected) return { message: 'Pick one of your players first' }
    const option = find(options, (c) => c.type === 'place' && c.playerId === selected && hexEquals(c.hex, hex))
    if (!option) return { message: 'That player can’t go there' }
    return option.available ? { command: option.command, select: null } : { message: option.reason }
  }

  if (state.phase === 'KickOff') {
    const option = find(options, (c) => c.type === 'kick' && hexEquals(c.hex, hex))
    return option?.available ? { command: option.command } : { message: "Kick into the receiving team's half" }
  }

  if (state.phase === 'Round') {
    const occupant = playerAt(state, hex)
    // A second tap on the selected player deselects him, closing his actions or his info box (#347).
    if (selected && occupant?.id === selected) return { select: null }
    return (selected && shortcut(state, options, selected, hex, occupant)) || { select: occupant?.id ?? null }
  }

  if (state.phase === 'Activation' && state.activation) {
    const activeId = state.activation.playerId
    if (mode === 'pass') {
      const option = find(options, (c) => c.type === 'pass' && hexEquals(c.target, hex))
      return option ? { command: option.command } : { message: 'Out of passing range' }
    }
    if (mode === 'leap') {
      const option = find(options, (c) => c.type === 'leap' && hexEquals(c.to, hex))
      return option?.available ? { command: option.command } : { message: 'He can only leap to a highlighted hex, 1 or 2 away' }
    }
    const occupant = playerAt(state, hex)
    // Down, he stands up when tapped (#335); the store sends that.
    if (occupant?.id === activeId) return {}
    const stand = standUpOption(options)
    if (occupant) {
      // From v37 (#348): a first tap on an opponent he could block picks him, showing his odds bigger; a second tap blocks.
      const label = blockLabels(state).find((l) => l.targetId === occupant.id)
      if (label) {
        if (pointer.picked !== occupant.id) return { pick: occupant.id, ...(label.path && { preview: label.path.at(-1)! }) }
        if (label.path) return { pick: null, path: label.path, thenBlock: occupant.id }
      }
      const option = find(options, (c) => TARGETED.has(c.type) && 'targetId' in c && c.targetId === occupant.id)
      if (option) return { command: option.command, ...(label && { pick: null }) }
      // Down, a tap on the player he'd block, foul or hand off to stands him up first, if he could then (#335).
      // Standing up with a roll (Jump Up) isn't tried on a copy, which would give its result away: any opponent will do.
      const rolls = stand?.available && previewRolls(state, stand.command).length > 0
      if (stand?.available && (rolls ? occupant.team !== state.players[activeId]!.team : targetAfter(state, stand.command, occupant.id))) return { command: stand.command, follow: 'tap' }
      return { message: 'Nothing to do with that player on this action' }
    }
    // Before he has done anything, a tap where he can't go cancels the activation (#335).
    const cancel = find(options, (c) => c.type === 'cancelActivation')
    const outOfReach = cancel?.available ? { command: cancel.command } : null
    const standing = canStep(options)
    if (!standing && !standsToStep(state, options)) return outOfReach ?? { message: 'This action doesn’t move the player' }
    // Down, the way there starts with standing up (#335): reachableHexes counts it in.
    const reach = reachableHexes(state, activeId).find((r) => hexEquals(r.hex, hex))
    if (!reach) return outOfReach ?? { message: "Can't reach that hex this activation" }
    // On touch the first tap only shows the way; the second tap on the same hex goes.
    if (pointer.touch && !(pointer.previewed && hexEquals(pointer.previewed, hex))) return { preview: hex, message: 'Tap the hex again to move there' }
    return standing ? { path: reach.path } : { command: stand!.command, then: reach.path }
  }

  return {}
}

/** Whether, once the command is sent, the active player could act on this player (block, foul or hand off to him). */
function targetAfter(state: GameState, command: Command, targetId: string): boolean {
  const next = apply(state, command).state
  if (!next.activation || next.pending) return false
  return availableCommands(next).some((o) => o.available && TARGETED.has(o.command.type) && 'targetId' in o.command && o.command.targetId === targetId)
}

/**
 * A tap that starts the selected player's action straight from his actions
 * pop-up (#293): on a hex he can reach, a Move, then the way there is shown;
 * on an adjacent standing opponent, a Block on him; on an adjacent opponent
 * who is down, a Foul on him. Only when the engine would then let him do
 * exactly that, which is checked by trying the activation on a copy;
 * otherwise null, and the tap does what it always did.
 */
function shortcut(state: GameState, options: CommandOption[], selected: string, hex: Hex, occupant: ReturnType<typeof playerAt>): TapResult | null {
  const player = state.players[selected]
  if (!player || player.team !== state.turnOwner || occupant?.id === selected) return null
  if (occupant && occupant.team === player.team) return null
  const action = !occupant ? 'move' : occupant.status === 'standing' ? 'block' : 'foul'
  const option = find(options, (c) => c.type === 'activate' && c.playerId === selected && c.action === action)
  if (!option?.available) return null
  const next = apply(state, option.command).state
  if (action === 'move') {
    const reach = reachableHexes(next, selected).some((r) => hexEquals(r.hex, hex))
    return reach ? { command: option.command, follow: 'path' } : null
  }
  const target = availableCommands(next).find((o) => o.available && o.command.type === action && 'targetId' in o.command && o.command.targetId === occupant!.id)
  return target ? { command: option.command, follow: 'tap' } : null
}

/**
 * Whether the active player has nothing left he can do but end his
 * activation (#294): nothing pending, and End activation the only available
 * option. His activation then ends by itself.
 */
export function onlyEndLeft(state: GameState, options: CommandOption[]): boolean {
  if (!state.activation || state.pending) return false
  const available = options.filter((o) => o.available)
  return available.length === 1 && available[0]!.command.type === 'endActivation'
}

/** Hexes to highlight as legal targets for setup, the kick, or a decision. */
export function targetHexes(state: GameState, options: CommandOption[], selected: string | null): Hex[] {
  if (state.pending) return state.pending.choices.flatMap((c) => (c.hex ? [c.hex] : []))
  if (state.phase === 'Setup' && selected) {
    return options.flatMap((o) => (o.available && o.command.type === 'place' && o.command.playerId === selected ? [o.command.hex] : []))
  }
  if (state.phase === 'KickOff') return options.flatMap((o) => (o.available && o.command.type === 'kick' ? [o.command.hex] : []))
  return []
}

/**
 * The command for the next step of a path: a Dodge when stepping into a tackle
 * zone with more of the path to go and the engine offers one, else a plain step.
 * In v11, a Strength Disengage is the last step of its path, or the no-roll
 * alternative to a Dodge that goes further. Null if the engine offers neither
 * (the path is blocked).
 */
export function nextStep(options: CommandOption[], next: Hex, more: boolean): { command: Command; stopInstead: Command | null } | null {
  const plain = find(options, (c) => c.type === 'move' && hexEquals(c.to, next) && !c.dodge && !c.disengage)
  const dodge = find(options, (c) => c.type === 'move' && hexEquals(c.to, next) && c.dodge === true)
  const disengage = find(options, (c) => c.type === 'move' && hexEquals(c.to, next) && c.disengage === true)
  if (!more && disengage?.available) return { command: disengage.command, stopInstead: null }
  if (more && dodge?.available) {
    const stop = plain?.available ? plain : disengage?.available ? disengage : null
    return { command: dodge.command, stopInstead: stop?.command ?? null }
  }
  if (plain?.available) return { command: plain.command, stopInstead: null }
  if (dodge?.available) return { command: dodge.command, stopInstead: null }
  return null
}

/**
 * The team's stunned players on the pitch who could still turn face up this
 * round: a Wait might end the round and leave them face down, so the Wait
 * button asks first.
 */
export function stunnedToTurn(state: GameState, options: CommandOption[]): string[] {
  return Object.values(state.players)
    .filter((p) => p.team === state.turnOwner && p.hex && p.status === 'stunned' && !p.activatedThisRound)
    .filter((p) => options.some((o) => o.available && o.command.type === 'activate' && o.command.playerId === p.id))
    .map((p) => p.id)
}
