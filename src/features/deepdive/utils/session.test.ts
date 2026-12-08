import { describe, expect, test } from 'vitest'
import type { ActiveSession } from '@/features/deepdive/types/deepdive.types'
import {
  createSession,
  IDLE_LIMIT_MS,
  pauseSession,
  resumeSession,
  settleIdle,
  touchActivity,
} from './session'

const MIN = 60_000
const T0 = new Date(2026, 4, 11, 20, 0).getTime()

const startedAt = (at: number): ActiveSession => {
  const session = createSession('paper_2_backend_java', 'topic_jvm', false)
  return { ...session, resumedAt: at, paperChunkStart: at, lastActivityAt: at }
}

describe('touchActivity', () => {
  test('records activity, but not more often than the write interval', () => {
    const session = startedAt(T0)
    expect(touchActivity(session, T0 + 5_000)).toBe(session)
    expect(touchActivity(session, T0 + 20_000).lastActivityAt).toBe(T0 + 20_000)
    expect(touchActivity(session, T0 + 5_000, 0).lastActivityAt).toBe(T0 + 5_000)
  })

  test('never moves back in time, and ignores a paused session', () => {
    const session = { ...startedAt(T0), lastActivityAt: T0 + 10 * MIN }
    expect(touchActivity(session, T0 + 5 * MIN, 0)).toBe(session)
    const paused = pauseSession(session, T0 + 11 * MIN)
    expect(touchActivity(paused, T0 + 12 * MIN, 0)).toBe(paused)
  })
})

describe('settleIdle', () => {
  test('leaves a session alone inside the idle limit', () => {
    const session = { ...startedAt(T0), lastActivityAt: T0 + 10 * MIN }
    expect(settleIdle(session, T0 + 10 * MIN + IDLE_LIMIT_MS - 1)).toBe(session)
  })

  test('a closed lid counts only up to the last activity', () => {
    const session = { ...startedAt(T0), lastActivityAt: T0 + 25 * MIN }
    const settled = settleIdle(session, T0 + 3 * 60 * MIN)
    expect(settled.resumedAt).toBeNull()
    expect(settled.totalMs).toBe(25 * MIN)
    expect(settled.paperMs).toEqual({ paper_2_backend_java: 25 * MIN })
  })

  test('adds to time from earlier chunks', () => {
    let session = startedAt(T0)
    session = pauseSession({ ...session, lastActivityAt: T0 + 10 * MIN }, T0 + 10 * MIN)
    session = resumeSession(session, T0 + 30 * MIN)
    expect(session.lastActivityAt).toBe(T0 + 30 * MIN)
    const settled = settleIdle(session, T0 + 2 * 60 * MIN)
    expect(settled.totalMs).toBe(10 * MIN)
  })

  test('a session saved before activity tracking is left alone', () => {
    const legacy: ActiveSession = { ...startedAt(T0), lastActivityAt: undefined }
    expect(settleIdle(legacy, T0 + 3 * 60 * MIN)).toBe(legacy)
  })

  test('a new session starts with its activity time set', () => {
    const session = createSession(null, null, false)
    expect(session.lastActivityAt).toBe(session.resumedAt)
  })
})
