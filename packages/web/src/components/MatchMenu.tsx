import { useEffect, useRef, useState } from 'react'
import { toggleFullscreen, useFullscreen } from '../fullscreen'
import { usePrefs } from '../prefs'
import { useMatch } from '../store'
import { useNarrow } from '../wide'
import { FullscreenHint } from './FullscreenButton'

/**
 * The header's "⋯" menu (#128): the rarely used tools, a new match (#253), saving the match to
 * or from a file, icons or initials, and grass or a flat pitch. On a phone or an upright tablet, also full screen
 * (#370), which on an iPhone shows a hint in the menu's place. It closes on a choice, Escape or a tap
 * anywhere else.
 */
export function MatchMenu() {
  const exportJson = useMatch((s) => s.exportJson)
  const importJson = useMatch((s) => s.importJson)
  const file = useMatch((s) => s.file)
  const quit = useMatch((s) => s.quit)
  const openLog = useMatch((s) => s.openLog)
  const icons = usePrefs((s) => s.icons)
  const toggleIcons = usePrefs((s) => s.toggleIcons)
  const dice = usePrefs((s) => s.dice)
  const toggleDice = usePrefs((s) => s.toggleDice)
  const grass = usePrefs((s) => s.grass)
  const toggleGrass = usePrefs((s) => s.toggleGrass)
  const narrow = useNarrow()
  const { support, active } = useFullscreen()
  const [open, setOpen] = useState(false)
  const [hint, setHint] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open && !hint) return
    const close = () => {
      setOpen(false)
      setHint(false)
    }
    const onDown = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, hint])

  const download = () => {
    const json = exportJson()
    if (!json || !file) return
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `orcball-${file.seed}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`
    link.click()
    URL.revokeObjectURL(url)
  }
  const choose = (action: () => void) => () => {
    setOpen(false)
    action()
  }

  return (
    <div className="match-menu" ref={menu}>
      <button
        type="button"
        className="quiet"
        id="menu-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More"
        onClick={() => {
          setHint(false)
          setOpen(!open)
        }}
      >
        ⋯
      </button>
      {open && (
        <div className="menu" role="menu">
          <button type="button" role="menuitem" id="new-match" onClick={choose(quit)}>
            New match
          </button>
          <button type="button" role="menuitem" id="menu-log" onClick={choose(openLog)}>
            Match log
          </button>
          <button type="button" role="menuitem" onClick={choose(download)}>
            Export match
          </button>
          <button type="button" role="menuitem" onClick={choose(() => picker.current?.click())}>
            Import match
          </button>
          <button type="button" role="menuitem" id="icons" aria-pressed={icons} onClick={choose(toggleIcons)} title="Show players as sprites or as initials">
            {icons ? 'Show initials' : 'Show sprites'}
          </button>
          <button type="button" role="menuitem" id="dice" aria-pressed={dice} onClick={choose(toggleDice)} title="Show the dice rolled by the players, or not">
            {dice ? 'Hide dice' : 'Show dice'}
          </button>
          <button type="button" role="menuitem" id="grass" aria-pressed={grass} onClick={choose(toggleGrass)} title="Show the pitch as grass or in flat colours">
            {grass ? 'Flat pitch' : 'Grass pitch'}
          </button>
          {narrow && support !== 'none' && (
            <button
              type="button"
              role="menuitem"
              id="menu-fullscreen"
              aria-pressed={support === 'api' ? active : undefined}
              onClick={choose(support === 'api' ? toggleFullscreen : () => setHint(true))}
            >
              {active ? 'Exit full screen' : 'Full screen'}
            </button>
          )}
        </div>
      )}
      {narrow && hint && <FullscreenHint />}
      <input
        ref={picker}
        id="import"
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const chosen = e.target.files?.[0]
          if (chosen) importJson(await chosen.text())
          e.target.value = ''
        }}
      />
    </div>
  )
}
