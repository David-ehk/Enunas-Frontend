import { useCallback, useRef } from 'react'

/**
 * The buttons that open the search: the phone and the desktop one, never both on screen. Put `ref` on
 * each; `focus` goes back to the visible one when the search closes.
 */
export function useSearchTrigger() {
  const buttons = useRef(new Set<HTMLButtonElement>())
  const ref = useCallback((button: HTMLButtonElement) => {
    const all = buttons.current
    all.add(button)
    return () => { all.delete(button) }
  }, [])
  const focus = useCallback(() => [...buttons.current].find(b => b.offsetParent)?.focus(), [])
  return { ref, focus }
}
