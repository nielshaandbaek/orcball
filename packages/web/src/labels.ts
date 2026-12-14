import { type ActionType, type GameState, type MatchFile, type Player, type TeamId, traitsFor } from '@orcball/engine'

// Names for players and teams, taken from the rosters in the match file.

const TEAM_INDEX: Record<TeamId, 0 | 1> = { home: 0, away: 1 }

export function positionName(file: MatchFile, player: Player): string {
  return file.rosters[TEAM_INDEX[player.team]].positions[player.position]?.name ?? player.position
}

/** "Brute 2" */
export function playerName(file: MatchFile, player: Player): string {
  const n = player.id.split('-').at(-1)
  return `${positionName(file, player)} ${n}`
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0]!.toUpperCase())
    .join('')

/**
 * A position's letters on a token: its initials ("Troll Slayer": TS), or, where
 * another position on the team has the same initials, as many of its first
 * letters as tell them apart (#332): the Orc Blitzer BL, the Brute BR.
 */
export function positionLetters(names: readonly string[], name: string): string {
  const own = initials(name)
  const clashes = names.filter((other) => other !== name && initials(other) === own)
  if (clashes.length === 0) return own
  const plain = (n: string) => n.replace(/\s+/g, '').toUpperCase()
  for (let length = 2; length < plain(name).length; length++) {
    const prefix = plain(name).slice(0, length)
    if (clashes.every((other) => plain(other).slice(0, length) !== prefix)) return prefix
  }
  return plain(name)
}

/** Short label for a token: the position's letters and his number, e.g. "TS1", "BR2" (#332). */
export function tokenLabel(file: MatchFile, player: Player): string {
  const names = Object.values(file.rosters[TEAM_INDEX[player.team]].positions).map((p) => p.name)
  return `${positionLetters(names, positionName(file, player))}${player.id.split('-').at(-1)}`
}

export function teamName(state: GameState, team: TeamId): string {
  return state.teams[team].name
}

export const ACTION_NAMES: Record<ActionType, string> = {
  move: 'Move',
  block: 'Block',
  blitz: 'Blitz',
  pass: 'Pass',
  handOff: 'Hand-off',
  foul: 'Foul',
}

/**
 * A player's skills as shown on his card and the bench: his position's, then
 * his team's traits marked as such, e.g. "Frenzy, Thick Skull (team)" (#211).
 */
export function skillsText(file: MatchFile, player: Player): string {
  const traits: readonly string[] = traitsFor(file.rosters[TEAM_INDEX[player.team]], player.position)
  return player.skills.map((skill) => (traits.includes(skill) ? `${skill} (team)` : skill)).join(', ')
}
