import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ActiveSession, DailyLogMap } from '@/features/deepdive/types/deepdive.types'
import { STORAGE_KEYS } from '@/features/deepdive/utils/storage'
import { useSessionTimer } from './useSessionTimer'

const MIN = 60_000
const T0 = new Date(2026, 4, 11, 22, 0).getTime()

beforeEach(() => {
  window.localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => vi.useRealTimers())

test('stopping a session left running over a closed lid logs only real minutes', () => {
  const session: ActiveSession = {
    startedAtIso: new Date(T0).toISOString(),
    totalMs: 0,
    resumedAt: T0,
    paperMs: {},
    currentPaperId: 'paper_2_backend_java',
    currentTopicId: 'topic_jvm',
    paperChunkStart: T0,
    startedAsReview: false,
    lastActivityAt: T0 + 35 * MIN,
  }
  window.localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify(session))
  vi.setSystemTime(T0 + 9 * 60 * MIN) // next morning, 07:00

  const { result } = renderHook(() => useSessionTimer())
  let outcome: ReturnType<typeof result.current.stop> = null
  act(() => {
    outcome = result.current.stop()
  })

  expect(outcome).toMatchObject({ minutes: 35, block: 'theory' })
  const log: DailyLogMap = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.dailyLog) ?? '{}')
  expect(log['2026-05-12'].minutesStudied).toBe(35)
  expect(window.localStorage.getItem(STORAGE_KEYS.activeSession)).toBe('null')
})
