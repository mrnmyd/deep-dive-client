import { useEffect, useRef } from 'react'
import { IDLE_LIMIT_MS } from '@/features/deepdive/utils/session'

const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  'keydown',
  'mousemove',
  'mousedown',
  'scroll',
  'focus',
  'touchstart',
  'wheel',
]

export type IdleDetectorHandlers = {
  /** The user did something at `at`. `flush` asks for the time to be saved now. */
  onActivity: (at: number, flush: boolean) => void
  /** No activity since `lastActiveAt` for the idle limit. */
  onIdle: (lastActiveAt: number) => void
}

/**
 * Watches for user activity while `enabled`. Reports the exact time of the
 * last activity when the user goes idle, including when the machine slept:
 * a timer that fires late, or the first event after a long gap, both count.
 */
export function useIdleDetector(
  enabled: boolean,
  handlers: IdleDetectorHandlers,
  idleMs = IDLE_LIMIT_MS
) {
  const handlersRef = useRef(handlers)
  useEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    if (!enabled) return

    let lastActiveAt = Date.now()
    let fired = false
    let timer = 0

    const fire = () => {
      if (fired) return
      fired = true
      window.clearTimeout(timer)
      handlersRef.current.onIdle(lastActiveAt)
    }

    const arm = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(fire, Math.max(0, lastActiveAt + idleMs - Date.now()))
    }

    const onEvent = () => {
      const now = Date.now()
      if (now - lastActiveAt >= idleMs) fire()
      fired = false
      lastActiveAt = now
      handlersRef.current.onActivity(now, false)
      arm()
    }

    const flush = () => handlersRef.current.onActivity(lastActiveAt, true)

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
      else if (Date.now() - lastActiveAt >= idleMs) fire()
    }

    arm()
    ACTIVITY_EVENTS.forEach((event) => window.addEventListener(event, onEvent, { passive: true }))
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)

    return () => {
      window.clearTimeout(timer)
      ACTIVITY_EVENTS.forEach((event) => window.removeEventListener(event, onEvent))
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
    }
  }, [enabled, idleMs])
}
