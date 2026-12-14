import { formations as presetFormations } from '@orcball/ai'
import { type Command, currentPositionId, fromColRow, type GameState, rowLength, TEAM_SIDES, type TeamId, toColRow } from '@orcball/engine'
import { create } from 'zustand'

// Setup formations (#360): a team's setup saved by name, and placed again in
// one go. Kept in this browser only, like the display preferences; the
// computer's own formations for the roster are offered too, as presets.
// A slot is a position and a hex laid out for the home side (the left half),
// as the computer's formations are; the away side mirrors it.

export type Slot = { position: string; col: number; row: number }
export type Side = 'kick' | 'receive'
/** A saved formation: for one roster, kicking or receiving. */
export type SavedFormation = { id: string; name: string; roster: string; side: Side; slots: Slot[] }
/** A formation in the list: a saved one, or one of the computer's (a preset, which can't be deleted). */
export type FormationChoice = { id: string; name: string; slots: Slot[]; preset: boolean }

const KEY = 'orcball.formations'

function load(): SavedFormation[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? (list as SavedFormation[]) : []
  } catch {
    return []
  }
}

function store(list: SavedFormation[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // Storage blocked: the formation lasts until the page reloads.
  }
}

type Formations = { saved: SavedFormation[]; save(formation: Omit<SavedFormation, 'id'>): void; remove(id: string): void }

export const useFormations = create<Formations>((set, get) => ({
  saved: load(),
  save(formation) {
    // The same name for the same roster and side replaces it.
    const others = get().saved.filter((f) => !(f.roster === formation.roster && f.side === formation.side && f.name === formation.name))
    const saved = [...others, { ...formation, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` }]
    store(saved)
    set({ saved })
  },
  remove(id) {
    const saved = get().saved.filter((f) => f.id !== id)
    store(saved)
    set({ saved })
  },
}))

/** The roster a team plays, by its id in the rules (as the computer finds it). */
export function rosterOf(game: GameState, team: TeamId): string | null {
  const name = game.teams[team].name
  return Object.entries(game.config.rosters).find(([, r]) => r.name === name)?.[0] ?? null
}

/** Whether the team is setting up to kick or to receive. */
export function sideOf(game: GameState, team: TeamId): Side {
  return game.kickingTeam === team ? 'kick' : 'receive'
}

/** A hex of this team's half as the home side's, and back: the away side mirrors it. */
function mirrored(team: TeamId, col: number, row: number): { col: number; row: number } {
  return { col: TEAM_SIDES[team] === 'left' ? col : rowLength(row) + 1 - col, row }
}

/** The team's setup as it stands: each player on the pitch by position and hex, laid out for the home side. */
export function slotsOf(game: GameState, team: TeamId): Slot[] {
  return Object.values(game.players)
    .filter((p) => p.team === team && p.hex !== null)
    .map((p) => {
      const { col, row } = toColRow(p.hex!)
      return { position: currentPositionId(p.position), ...mirrored(team, col, row) }
    })
}

/** The formations to choose from: the coach's own for this roster and side, then the computer's as presets. */
export function choicesFor(saved: readonly SavedFormation[], roster: string | null, side: Side): FormationChoice[] {
  if (!roster) return []
  const own = saved.filter((f) => f.roster === roster && f.side === side).map((f) => ({ id: f.id, name: f.name, slots: f.slots, preset: false }))
  const presets = (presetFormations[roster]?.[side] ?? []).map((f) => ({ id: `preset:${f.name}`, name: f.name, slots: f.slots, preset: true }))
  return [...own, ...presets]
}

/**
 * The commands that set the team up in a formation: everyone on the pitch
 * back to the bench, then a player of each slot's position on its hex. A
 * slot whose position has no one left is skipped, as is one the engine
 * won't allow when it's placed (the store checks each command in turn).
 */
export function formationCommands(game: GameState, team: TeamId, slots: readonly Slot[]): Command[] {
  const players = Object.values(game.players)
    .filter((p) => p.team === team)
    .sort((a, b) => a.id.localeCompare(b.id))
  const back: Command[] = players.filter((p) => p.hex !== null).map((p) => ({ type: 'unplace', playerId: p.id }))
  const taken = new Set<string>()
  const place: Command[] = []
  for (const slot of slots) {
    const player = players.find((p) => !taken.has(p.id) && isBench(game, p.id) && currentPositionId(p.position) === slot.position)
    if (!player) continue
    taken.add(player.id)
    const { col, row } = mirrored(team, slot.col, slot.row)
    place.push({ type: 'place', playerId: player.id, hex: fromColRow({ col, row }) })
  }
  return [...back, ...place]
}

/** A player who can be set up: not out, a casualty or sent off. */
function isBench(game: GameState, playerId: string): boolean {
  const status = game.players[playerId]!.status
  return status !== 'out' && status !== 'casualty' && status !== 'ejected'
}
