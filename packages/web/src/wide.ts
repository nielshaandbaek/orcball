import { useEffect, useState } from 'react'

/**
 * When the match fills the window, the board over a bar (#128): wider than
 * 900px, or a phone in landscape (#258), where everything has to fit on one
 * screen. Matches styles.css.
 */
export const WIDE_QUERY = '(min-width: 901px), (orientation: landscape) and (max-height: 500px)'

/** A phone, upright or in landscape (#370). Matches styles.css. */
export const PHONE_QUERY = '(max-width: 600px), (orientation: landscape) and (max-height: 500px)'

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

/** Whether the window is a phone's, following resizes. */
export const usePhone = (): boolean => useQuery(PHONE_QUERY)
