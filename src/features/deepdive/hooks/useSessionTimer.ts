import { useCallback, useEffect, useState } from 'react'
import { useActiveSession, useDailyLog } from '@/features/deepdive/hooks/useDeepDive'
import { blockForPaper } from '@/features/deepdive/utils/progress'
import {
  computeLivePaperMs,
  computeLiveTotalMs,
  createSession,
  dominantPaperId,
  focusMinutesByTopic,
  pauseSession,
  resumeSession,
  settleIdle,
  switchSessionContext,
} from '@/features/deepdive/utils/session'
import type { ActiveSession } from '@/features/deepdive/types/deepdive.types'
import { readStorage, STORAGE_KEYS } from '@/features/deepdive/utils/storage'
import type { GameEffect } from '@/features/deepdive/game/types'
import { dispatchGame } from '@/features/deepdive/store/game.store'

const TICK_INTERVAL_MS = 1000

export type SessionStatus = 'idle' | 'running' | 'paused'

export function useSessionTimer() {
  const { session, setSession, clearSession } = useActiveSession()
  const dailyLog = useDailyLog()
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!session || session.resumedAt === null) return
    const id = window.setInterval(() => setTick((value) => value + 1), TICK_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [session?.resumedAt, session])

  const status: SessionStatus = !session
    ? 'idle'
    : session.resumedAt === null
      ? 'paused'
      : 'running'
  const liveTotalMs = session ? computeLiveTotalMs(session) : 0
  const livePaperMs = session ? computeLivePaperMs(session) : {}

  const start = useCallback(
    (paperId: string | null, topicId: string | null, startedAsReview = false) => {
      setSession(() => createSession(paperId, topicId, startedAsReview))
    },
    [setSession]
  )

  const pause = useCallback(() => {
    setSession((previous) => (previous ? pauseSession(previous) : previous))
  }, [setSession])

  const resume = useCallback(() => {
    setSession((previous) => (previous ? resumeSession(previous) : previous))
  }, [setSession])

  const switchContext = useCallback(
    (topicId: string | null, paperId: string | null) => {
      setSession((previous) =>
        previous ? switchSessionContext(previous, topicId, paperId) : previous
      )
    },
    [setSession]
  )

  const stop = useCallback(() => {
    // Read the stored session, not this render's copy: the idle watch may
    // have paused it a moment ago.
    const latest = readStorage<ActiveSession | null>(STORAGE_KEYS.activeSession, null)
    if (!latest) return null
    const now = Date.now()
    const settled = settleIdle(latest, now)
    const finalised = settled.resumedAt === null ? settled : pauseSession(settled, now)
    if (finalised.totalMs <= 0) {
      clearSession()
      return null
    }
    const minutes = Math.max(1, Math.round(finalised.totalMs / 60000))
    const winningPaper = dominantPaperId(finalised.paperMs) ?? finalised.currentPaperId
    const block = blockForPaper(winningPaper ?? undefined, finalised.startedAsReview)
    dailyLog.addMinutesToBlock(block, minutes)
    // Focused minutes feed XP and the Learn and Stretch quests (Game_Design §6.1, §9).
    const effects: GameEffect[] = focusMinutesByTopic(finalised, minutes).flatMap((part) =>
      dispatchGame({ type: 'FOCUS_MINUTES', minutes: part.minutes, topicId: part.topicId })
    )
    clearSession()
    return { minutes, block, paperId: winningPaper, effects }
  }, [clearSession, dailyLog])

  void tick

  return { session, status, liveTotalMs, livePaperMs, start, pause, resume, stop, switchContext }
}
