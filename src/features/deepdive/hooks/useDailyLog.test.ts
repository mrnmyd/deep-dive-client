import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { useDailyLog } from '@/features/deepdive/hooks/useDeepDive'
import type { DailyLogMap } from '@/features/deepdive/types/deepdive.types'
import { STORAGE_KEYS } from '@/features/deepdive/utils/storage'

const storedLog = (): DailyLogMap =>
  JSON.parse(window.localStorage.getItem(STORAGE_KEYS.dailyLog) ?? '{}')

const theoryTopicId = syllabus
  .filter((paper) => paper.id !== 'paper_1_dsa')
  .flatMap((paper) => paper.modules.flatMap((module) => module.topics))[0].id

describe('useDailyLog', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 4, 12, 1, 0)) // 01:00 local, game day 2026-05-11
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('logging a topic and its block in one go keeps both', () => {
    const { result } = renderHook(() => ({ dailyLog: useDailyLog() }))

    act(() => {
      result.current.dailyLog.addTopicStudied(theoryTopicId)
      result.current.dailyLog.logBlock('theory', true)
    })

    const entry = storedLog()['2026-05-11']
    expect(entry.topicsStudied).toEqual([theoryTopicId])
    expect(entry.theoryDone).toBe(true)
    expect(result.current.dailyLog.todayLog.topicsStudied).toEqual([theoryTopicId])
  })

  test('several writes from one render all land', () => {
    const { result } = renderHook(() => useDailyLog())
    const api = result.current

    act(() => {
      api.addMinutesToBlock('dsa', 20)
      api.addMinutesToBlock('dsa', 15)
      api.addProblemAttempted('two_sum')
      api.logBlock('revision', true)
    })

    expect(storedLog()['2026-05-11']).toMatchObject({
      minutesStudied: 35,
      problemsAttempted: ['two_sum'],
      dsaDone: true,
      revisionDone: true,
    })
  })

  test('two hook instances do not overwrite each other', () => {
    const first = renderHook(() => useDailyLog())
    const second = renderHook(() => useDailyLog())

    act(() => {
      first.result.current.addTopicStudied('a')
      second.result.current.addMinutesToBlock('theory', 30)
    })

    expect(storedLog()['2026-05-11']).toMatchObject({ topicsStudied: ['a'], minutesStudied: 30 })
  })

  test('writes go to the game day at the time of writing', () => {
    const { result } = renderHook(() => useDailyLog())
    const api = result.current
    vi.setSystemTime(new Date(2026, 4, 12, 4, 30)) // past 04:00, now 2026-05-12

    act(() => api.addMinutesToBlock('theory', 10))

    expect(Object.keys(storedLog())).toEqual(['2026-05-12'])
  })
})
