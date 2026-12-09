import { describe, expect, test } from 'vitest'
import { GAME_CONFIG as config } from './config'
import { addDays } from './day'
import { emptyGameState } from './reducer'
import { countDay, settleStreak } from './streak'
import type { GameState } from './types'

const start = '2026-05-01'
const empty = emptyGameState().streak

/** Count `days` days in a row from `start`. */
const run = (days: number, from = empty, first = start) => {
  let streak = from
  const milestones: number[] = []
  for (let offset = 0; offset < days; offset += 1) {
    const counted = countDay(streak, addDays(first, offset), config)
    streak = counted.streak
    if (counted.milestone) milestones.push(counted.milestone)
  }
  return { streak, milestones }
}

describe('countDay', () => {
  test('counts a day once', () => {
    const once = countDay(empty, start, config).streak
    expect(once).toMatchObject({ current: 1, longest: 1, lastCountedDay: start, startDay: start })
    expect(countDay(once, start, config).streak).toBe(once)
  })

  test('earns a freeze every 7 days, holding at most 2, with milestones at 7 and 30', () => {
    const week = run(7)
    expect(week.streak.freezes).toBe(1)
    expect(week.milestones).toEqual([7])

    const month = run(30)
    expect(month.streak.freezes).toBe(2)
    expect(month.streak).toMatchObject({ current: 30, longest: 30, startDay: start })
    expect(month.milestones).toEqual([7, 30])
  })
})

describe('settleStreak', () => {
  const week = run(7).streak // counted 1–7 May, holds 1 freeze

  test('nothing is missed when yesterday counted', () => {
    expect(settleStreak(week, '2026-05-08')).toEqual({ streak: week, effects: [] })
  })

  test('a missed day uses a freeze and the streak carries on', () => {
    const settled = settleStreak(week, '2026-05-09')
    expect(settled.effects).toEqual([{ type: 'freeze-used', day: '2026-05-08' }])
    expect(settled.streak).toMatchObject({ current: 7, freezes: 0, frozenDays: ['2026-05-08'] })

    // Settling again later doesn't spend the same day twice.
    expect(settleStreak(settled.streak, '2026-05-09').effects).toEqual([])
    const next = countDay(settled.streak, '2026-05-09', config).streak
    expect(next.current).toBe(8)
  })

  test('a missed day with no freeze resets the streak; longest is kept', () => {
    const settled = settleStreak(week, '2026-05-10')
    expect(settled.effects).toEqual([
      { type: 'freeze-used', day: '2026-05-08' },
      { type: 'streak-reset' },
    ])
    expect(settled.streak).toMatchObject({ current: 0, longest: 7, startDay: null })

    const restarted = countDay(settled.streak, '2026-05-10', config).streak
    expect(restarted).toMatchObject({ current: 1, longest: 7, startDay: '2026-05-10' })
  })

  test('a new streak pays its milestones again, under its own start day', () => {
    const reset: GameState['streak'] = { ...week, current: 0, startDay: null, freezes: 0 }
    const again = run(7, reset, '2026-06-01')
    expect(again.milestones).toEqual([7])
    expect(again.streak.startDay).toBe('2026-06-01')
  })
})
