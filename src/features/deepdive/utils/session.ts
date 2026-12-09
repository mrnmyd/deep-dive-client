import type { ActiveSession } from '@/features/deepdive/types/deepdive.types'

/** A running session with no activity for this long is paused at its last activity. */
export const IDLE_LIMIT_MS = 5 * 60 * 1000
/** How often, at most, activity is written to storage while running. */
export const ACTIVITY_WRITE_INTERVAL_MS = 15_000

export const createSession = (
  paperId: string | null,
  topicId: string | null,
  startedAsReview: boolean
): ActiveSession => {
  const now = Date.now()
  return {
    startedAtIso: new Date(now).toISOString(),
    totalMs: 0,
    resumedAt: now,
    paperMs: {},
    topicMs: {},
    currentPaperId: paperId,
    currentTopicId: topicId,
    paperChunkStart: paperId ? now : null,
    startedAsReview,
    lastActivityAt: now,
  }
}

const accruePaperChunk = (session: ActiveSession, atTime: number): Record<string, number> => {
  if (session.currentPaperId === null || session.paperChunkStart === null) return session.paperMs
  const delta = Math.max(0, atTime - session.paperChunkStart)
  if (delta === 0) return session.paperMs
  return {
    ...session.paperMs,
    [session.currentPaperId]: (session.paperMs[session.currentPaperId] ?? 0) + delta,
  }
}

/** The current chunk's time for the open topic; it shares the paper chunk's start. */
const accrueTopicChunk = (
  session: ActiveSession,
  atTime: number
): Record<string, number> | undefined => {
  if (session.currentTopicId === null || session.paperChunkStart === null) return session.topicMs
  const delta = Math.max(0, atTime - session.paperChunkStart)
  if (delta === 0) return session.topicMs
  const topicMs = session.topicMs ?? {}
  return { ...topicMs, [session.currentTopicId]: (topicMs[session.currentTopicId] ?? 0) + delta }
}

export const pauseSession = (session: ActiveSession, atTime = Date.now()): ActiveSession => {
  if (session.resumedAt === null) return session
  const totalMs = session.totalMs + Math.max(0, atTime - session.resumedAt)
  const paperMs = accruePaperChunk(session, atTime)
  const topicMs = accrueTopicChunk(session, atTime)
  return {
    ...session,
    totalMs,
    paperMs,
    ...(topicMs ? { topicMs } : {}),
    resumedAt: null,
    paperChunkStart: null,
  }
}

export const resumeSession = (session: ActiveSession, atTime = Date.now()): ActiveSession => {
  if (session.resumedAt !== null) return session
  return {
    ...session,
    resumedAt: atTime,
    paperChunkStart: session.currentPaperId ? atTime : null,
    lastActivityAt: atTime,
  }
}

/**
 * Record that the user was active at `atTime`. Only moves forward, and skips
 * the write when the stored time is less than `minGapMs` old.
 */
export const touchActivity = (
  session: ActiveSession,
  atTime = Date.now(),
  minGapMs = ACTIVITY_WRITE_INTERVAL_MS
): ActiveSession => {
  if (session.resumedAt === null) return session
  const last = Math.max(session.resumedAt, session.lastActivityAt ?? session.resumedAt)
  if (atTime <= last || atTime - last < minGapMs) return session
  return { ...session, lastActivityAt: atTime }
}

/**
 * If a running session has seen no activity for `idleMs`, pause it at its
 * last activity, so the idle stretch is not counted. Sessions saved before
 * activity was tracked have no last activity and are left alone.
 */
export const settleIdle = (
  session: ActiveSession,
  atTime = Date.now(),
  idleMs = IDLE_LIMIT_MS
): ActiveSession => {
  if (session.resumedAt === null || session.lastActivityAt === undefined) return session
  const last = Math.max(session.resumedAt, session.lastActivityAt)
  if (atTime - last < idleMs) return session
  return pauseSession(session, last)
}

export const switchSessionContext = (
  session: ActiveSession,
  topicId: string | null,
  paperId: string | null,
  atTime = Date.now()
): ActiveSession => {
  if (session.currentTopicId === topicId && session.currentPaperId === paperId) return session
  if (session.resumedAt === null) {
    return { ...session, currentTopicId: topicId, currentPaperId: paperId, paperChunkStart: null }
  }
  const paperMs = accruePaperChunk(session, atTime)
  const topicMs = accrueTopicChunk(session, atTime)
  return {
    ...session,
    paperMs,
    ...(topicMs ? { topicMs } : {}),
    currentTopicId: topicId,
    currentPaperId: paperId,
    paperChunkStart: paperId ? atTime : null,
  }
}

export const computeLiveTotalMs = (session: ActiveSession, atTime = Date.now()): number => {
  if (session.resumedAt === null) return session.totalMs
  return session.totalMs + Math.max(0, atTime - session.resumedAt)
}

export const computeLivePaperMs = (
  session: ActiveSession,
  atTime = Date.now()
): Record<string, number> => {
  if (
    session.resumedAt === null ||
    session.currentPaperId === null ||
    session.paperChunkStart === null
  ) {
    return session.paperMs
  }
  const delta = Math.max(0, atTime - session.paperChunkStart)
  if (delta === 0) return session.paperMs
  return {
    ...session.paperMs,
    [session.currentPaperId]: (session.paperMs[session.currentPaperId] ?? 0) + delta,
  }
}

export const dominantPaperId = (paperMs: Record<string, number>): string | null => {
  let bestId: string | null = null
  let bestMs = -1
  for (const [id, ms] of Object.entries(paperMs)) {
    if (ms > bestMs) {
      bestId = id
      bestMs = ms
    }
  }
  return bestId
}

/**
 * Split a finished session's minutes by topic, for FOCUS_MINUTES. Rounding
 * leftovers, and time with no topic open, go to `null`. Sessions saved
 * before topics were tracked count wholly toward the last open topic.
 */
export const focusMinutesByTopic = (
  session: ActiveSession,
  totalMinutes: number
): Array<{ topicId: string | null; minutes: number }> => {
  const tracked = Object.entries(session.topicMs ?? {}).filter(([, ms]) => ms > 0)
  if (tracked.length === 0) return [{ topicId: session.currentTopicId, minutes: totalMinutes }]
  const parts: Array<{ topicId: string | null; minutes: number }> = []
  let left = totalMinutes
  tracked
    .sort(([, a], [, b]) => b - a)
    .forEach(([topicId, ms]) => {
      const minutes = Math.min(left, Math.round(ms / 60_000))
      if (minutes > 0) parts.push({ topicId, minutes })
      left -= minutes
    })
  if (left > 0) parts.push({ topicId: null, minutes: left })
  return parts
}

export const formatElapsed = (ms: number): string => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0)
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
