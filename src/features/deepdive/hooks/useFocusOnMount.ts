import { useEffect, useRef } from 'react'

/**
 * Focus an element when it mounts, for screens that replace the one the
 * user was on (submitting a quiz, the next review). Without it, focus falls
 * back to the page and screen readers announce nothing. The element needs
 * `tabIndex={-1}` unless it's focusable already.
 */
export function useFocusOnMount<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (enabled) ref.current?.focus({ preventScroll: true })
  }, [enabled])
  return ref
}
