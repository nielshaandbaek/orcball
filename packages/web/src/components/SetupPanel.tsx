import { TEAM_SIDES } from '@orcball/engine'
import { type FormEvent, useEffect, useState } from 'react'
import { choicesFor, rosterOf, sideOf, slotsOf, useFormations } from '../formations'
import { playerName, skillsText } from '../labels'
import { useMatch } from '../store'
import { ReasonButton } from './ReasonButton'

/** How long Peek hides the bench for. */
export const PEEK_MS = 2000

/**
 * Setup: the team's bench, back-to-reserves, and End setup (greyed out with
 * the engine's reason as its tooltip when it isn't allowed).
 *
 * On wide screens (#128) it lies over the other team's half of the board, see-through,
 * instead of in the bar under it, so the bar stays one size; Peek hides it for
 * a moment to see how the other team has set up.
 */
export function SetupPanel({ overlay = false }: { overlay?: boolean }) {
  const [peeking, setPeeking] = useState(false)
  useEffect(() => {
    if (!peeking) return
    const timer = setTimeout(() => setPeeking(false), PEEK_MS)
    return () => clearTimeout(timer)
  }, [peeking])
  const game = useMatch((s) => s.game)!
  const file = useMatch((s) => s.file)!
  const options = useMatch((s) => s.options)
  const selected = useMatch((s) => s.selected)
  const select = useMatch((s) => s.select)
  const send = useMatch((s) => s.send)
  if (game.pending) return null

  const team = game.turnOwner
  const kicking = team === game.kickingTeam
  const bench = Object.values(game.players).filter(
    (p) => p.team === team && p.hex === null && options.some((o) => o.command.type === 'place' && o.command.playerId === p.id),
  )
  const onPitch = Object.values(game.players).filter((p) => p.team === team && p.hex !== null).length
  const end = options.find((o) => o.command.type === 'endSetup')
  const unplace = selected ? options.find((o) => o.command.type === 'unplace' && o.command.playerId === selected) : undefined

  return (
    <section
      className={`setup${overlay ? ` setup-overlay over-${TEAM_SIDES[team] === 'left' ? 'right' : 'left'}` : ''}${peeking ? ' peeking' : ''}`}
      data-setup-overlay={overlay || undefined}
    >
      <h2>
        {game.teams[team].name} set up {kicking ? '(kicking)' : '(receiving)'}
      </h2>
      <p className="hint">
        Tap a highlighted hex in your half to place the selected player, or pick another first. {onPitch} of {game.config.match.playersOnPitch} on the pitch.
      </p>
      <ul className="bench">
        {bench.map((p) => (
          <li key={p.id}>
            <button type="button" className={p.id === selected ? 'selected' : ''} data-bench={p.id} onClick={() => select(p.id)}>
              {playerName(file, p)}
              <span className="stats">
                MA {p.ma} · ST {p.st} · AG {p.ag}+ · TO {p.to}
                {p.skills.length > 0 && ` · ${skillsText(file, p)}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <FormationRow key={`${team}-${kicking}`} onPitch={onPitch} />
      <div className="row">
        {unplace && (
          <button type="button" onClick={() => send(unplace.command)}>
            Back to reserves
          </button>
        )}
        {overlay && (
          <button type="button" className="quiet" data-peek onClick={() => setPeeking(true)} title="Hide this for a moment to see the pitch under it">
            Peek
          </button>
        )}
        {end && (
          <ReasonButton className="primary" reason={end.available ? null : end.reason} onClick={() => send(end.command)}>
            End setup
          </ReasonButton>
        )}
      </div>
    </section>
  )
}

/**
 * Formations (#360): set the team up in a saved formation, or one of the
 * computer's (a preset), in one go; save the setup as it stands by name;
 * delete a saved one. Only those for this roster and this side of the
 * kick-off are listed.
 */
function FormationRow({ onPitch }: { onPitch: number }) {
  const game = useMatch((s) => s.game)!
  const setUpIn = useMatch((s) => s.setUpIn)
  const { saved, save, remove } = useFormations()
  const [chosen, setChosen] = useState('')
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const team = game.turnOwner
  const roster = rosterOf(game, team)
  const side = sideOf(game, team)
  const choices = choicesFor(saved, roster, side)
  const picked = choices.find((c) => c.id === chosen) ?? null

  const use = () => {
    if (!picked) return
    const { placed, of } = setUpIn(picked.slots)
    setNote(placed === of ? null : `${placed} of ${of} placed: place the rest by hand`)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || !roster) return
    save({ name: trimmed, roster, side, slots: slotsOf(game, team) })
    setNaming(false)
    setName('')
    setNote(`Saved "${trimmed}"`)
  }

  if (naming) {
    return (
      <form className="row formations" onSubmit={submit} data-formation-save>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Formation name" aria-label="Formation name" autoFocus maxLength={40} />
        <button type="submit" className="primary" disabled={!name.trim()}>
          Save
        </button>
        <button type="button" className="quiet" onClick={() => setNaming(false)}>
          Cancel
        </button>
      </form>
    )
  }
  return (
    <div className="formations" data-formations>
      <div className="row">
        <select value={chosen} onChange={(e) => setChosen(e.target.value)} aria-label="Formation">
          <option value="">Formation…</option>
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.preset ? `${c.name} (preset)` : c.name}
            </option>
          ))}
        </select>
        <button type="button" disabled={!picked} onClick={use}>
          Use
        </button>
        {picked && !picked.preset && (
          <button
            type="button"
            className="quiet"
            onClick={() => {
              remove(picked.id)
              setChosen('')
            }}
          >
            Delete
          </button>
        )}
        <button type="button" className="quiet" disabled={onPitch === 0 || !roster} onClick={() => setNaming(true)}>
          Save formation
        </button>
      </div>
      {note && <p className="hint">{note}</p>}
    </div>
  )
}
