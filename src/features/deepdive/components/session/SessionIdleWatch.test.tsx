import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { ActiveSession } from '@/features/deepdive/types/deepdive.types'
import { IDLE_LIMIT_MS } from '@/features/deepdive/utils/session'
import { STORAGE_KEYS } from '@/features/deepdive/utils/storage'
import { SessionIdleWatch } from './SessionIdleWatch'

vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }))

const MIN = 60_000
const T0 = new Date(2026, 4, 11, 20, 0).getTime()

const running = (at: number, lastActivityAt = at): ActiveSession => ({
  startedAtIso: new Date(at).toISOString(),
  totalMs: 0,
  resumedAt: at,
  paperMs: {},
  currentPaperId: 'paper_2_backend_java',
  currentTopicId: 'topic_jvm',
  paperChunkStart: at,
  startedAsReview: false,
  lastActivityAt,
})

const store = (session: ActiveSession) =>
  window.localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify(session))
const activeEvery = (minutes: number, times: number, event = 'mousemove') => {
  for (let step = 0; step < times; step += 1) {
    act(() => {
      vi.advanceTimersByTime(minutes * MIN)
      window.dispatchEvent(new Event(event))
    })
  }
}

const stored = (): ActiveSession =>
  JSON.parse(window.localStorage.getItem(STORAGE_KEYS.activeSession) ?? 'null')

describe('SessionIdleWatch', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  test('on load, a stale running session is paused at its last activity', () => {
    vi.setSystemTime(T0 + 3 * 60 * MIN)
    store(running(T0, T0 + 40 * MIN))

    render(<SessionIdleWatch />)

    expect(stored()).toMatchObject({ resumedAt: null, totalMs: 40 * MIN })
  })

  test('live: no activity for the idle limit pauses at the last activity', () => {
    vi.setSystemTime(T0)
    store(running(T0))
    render(<SessionIdleWatch />)

    activeEvery(1, 7) // active each minute until T0 + 7 min
    act(() => {
      vi.advanceTimersByTime(IDLE_LIMIT_MS)
    })

    expect(stored()).toMatchObject({ resumedAt: null, totalMs: 7 * MIN })
  })

  test('after sleep, the first event counts only up to the last activity', () => {
    vi.setSystemTime(T0)
    store(running(T0))
    render(<SessionIdleWatch />)

    activeEvery(2, 6, 'keydown') // active every two minutes until T0 + 12 min
    // The lid closes: the clock jumps two hours and no timer has run yet.
    act(() => {
      vi.setSystemTime(T0 + 12 * MIN + 2 * 60 * MIN)
      window.dispatchEvent(new Event('mousemove'))
    })

    expect(stored()).toMatchObject({ resumedAt: null, totalMs: 12 * MIN })
  })

  test('steady activity keeps the session running', () => {
    vi.setSystemTime(T0)
    store(running(T0))
    render(<SessionIdleWatch />)

    activeEvery(1, 30, 'scroll')

    expect(stored().resumedAt).toBe(T0)
    expect(stored().lastActivityAt).toBe(T0 + 30 * MIN)
  })

  test('hiding the page saves the exact last activity', () => {
    vi.setSystemTime(T0)
    store(running(T0))
    render(<SessionIdleWatch />)

    act(() => {
      vi.setSystemTime(T0 + 5_000)
      window.dispatchEvent(new Event('keydown'))
      window.dispatchEvent(new Event('pagehide'))
    })

    expect(stored().lastActivityAt).toBe(T0 + 5_000)
  })
})
