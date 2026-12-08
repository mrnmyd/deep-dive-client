import { useCallback, useEffect } from 'react'
import { toast } from 'sonner'
import { useActiveSession } from '@/features/deepdive/hooks/useDeepDive'
import { useIdleDetector } from '@/features/deepdive/hooks/useIdleDetector'
import type { ActiveSession } from '@/features/deepdive/types/deepdive.types'
import {
  ACTIVITY_WRITE_INTERVAL_MS,
  resumeSession,
  settleIdle,
  touchActivity,
} from '@/features/deepdive/utils/session'

const formatTime = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/**
 * Keeps the session timer honest on every page: a running session with no
 * activity for the idle limit is paused at the last activity, whether the
 * gap was noticed live, after the machine slept, or when the app reopened.
 */
export function SessionIdleWatch() {
  const { session, setSession } = useActiveSession()
  const running = session !== null && session.resumedAt !== null

  // Applies a change and reports whether it paused a running session.
  const apply = useCallback(
    (change: (current: ActiveSession) => ActiveSession) => {
      let pausedAt: number | null = null
      setSession((previous) => {
        if (!previous) return previous
        const next = change(previous)
        if (previous.resumedAt !== null && next.resumedAt === null) {
          pausedAt = previous.resumedAt + (next.totalMs - previous.totalMs)
        }
        return next
      })
      if (pausedAt !== null) {
        toast.warning(`Paused at ${formatTime(pausedAt)}, your last activity`, {
          description: 'The idle time was not counted.',
          action: {
            label: 'Resume',
            onClick: () => setSession((current) => (current ? resumeSession(current) : current)),
          },
          duration: 12_000,
        })
      }
    },
    [setSession]
  )

  // On load, and when the tab comes back, settle from the stored activity time.
  useEffect(() => {
    const settle = () => apply((current) => settleIdle(current, Date.now()))
    settle()
    const onVisible = () => {
      if (document.visibilityState === 'visible') settle()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [apply])

  useIdleDetector(running, {
    onActivity: (at, flush) =>
      setSession((current) =>
        current ? touchActivity(current, at, flush ? 0 : ACTIVITY_WRITE_INTERVAL_MS) : current
      ),
    // Another tab may have seen activity since, so check against the stored time too.
    onIdle: (lastActiveAt) =>
      apply((current) => settleIdle(touchActivity(current, lastActiveAt, 0), Date.now())),
  })

  return null
}
