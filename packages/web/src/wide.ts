import { useEffect, useState } from 'react'

/**
 * When the match fills the window, the board over a bar (#128): wider than
 * 900px, or a phone in landscape (#258), where everything has to fit on one
 * screen. Matches styles.css.
 */
export const WIDE_QUERY = '(min-width: 901px), (orientation: landscape) and (max-height: 500px)'

/** A narrow score bar, with no room for Full screen (#370): a phone either way up, or a tablet held upright. Matches styles.css. */
export const NARROW_QUERY = '(max-width: 900px), (orientation: landscape) and (max-height: 500px)'

/** Whether a media query matches, following resizes. */
function useQuery(media: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(media).matches)
  useEffect(() => {
    const query = window.matchMedia(media)
    const onChange = () => setMatches(query.matches)
    onChange()
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [media])
  return matches
}

/** Whether the window is wide (the board over a bar), following resizes. */
export const useWide = (): boolean => useQuery(WIDE_QUERY)

/** Whether the score bar is narrow, following resizes. */
export const useNarrow = (): boolean => useQuery(NARROW_QUERY)
