import { describe, expect, test } from 'vitest'
import type { DailyLogMap } from '@/features/deepdive/types/deepdive.types'
import { calculateStreaks } from './progress'
import { emptyDailyLog } from './storage'

const logFor = (...days: string[]): DailyLogMap =>
  Object.fromEntries(days.map((day) => [day, { ...emptyDailyLog(), minutesStudied: 30 }]))

describe('calculateStreaks', () => {
  test('counts consecutive game days', () => {
    const log = logFor('2026-05-08', '2026-05-09', '2026-05-10')
    expect(calculateStreaks(log, '2026-05-10')).toEqual({
      currentStreak: 3,
      longestStreak: 3,
      lastActiveDate: '2026-05-10',
    })
  })

  test('a streak is still current when the last active day was yesterday', () => {
    const log = logFor('2026-05-08', '2026-05-09')
    expect(calculateStreaks(log, '2026-05-10').currentStreak).toBe(2)
    expect(calculateStreaks(log, '2026-05-11').currentStreak).toBe(0)
  })

  test('a gap restarts the count, and the longest run is kept', () => {
    const log = logFor('2026-05-01', '2026-05-02', '2026-05-03', '2026-05-05', '2026-05-06')
    const streaks = calculateStreaks(log, '2026-05-06')
    expect(streaks.currentStreak).toBe(2)
    expect(streaks.longestStreak).toBe(3)
  })

  test('runs across DST changes without breaking', () => {
    const spring = logFor('2026-03-07', '2026-03-08', '2026-03-09')
    expect(calculateStreaks(spring, '2026-03-09').currentStreak).toBe(3)
    const fall = logFor('2026-10-31', '2026-11-01', '2026-11-02')
    expect(calculateStreaks(fall, '2026-11-02').currentStreak).toBe(3)
  })

  test('days with no activity are ignored', () => {
    const log: DailyLogMap = { ...logFor('2026-05-09'), '2026-05-10': emptyDailyLog() }
    expect(calculateStreaks(log, '2026-05-10')).toMatchObject({
      currentStreak: 1,
      lastActiveDate: '2026-05-09',
    })
  })
})
