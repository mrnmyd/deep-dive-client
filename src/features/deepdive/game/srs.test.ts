import { describe, expect, test } from 'vitest'
import { GAME_CONFIG as config } from './config'
import {
  clearTopic,
  emptyMastery,
  failReview,
  intervalFor,
  isDue,
  isOnTime,
  isRusty,
  passReview,
} from './srs'
import type { Stage, TopicMastery } from './types'

const NOW = new Date(2026, 4, 11, 20, 0).getTime()

const atStage = (stage: Stage, dueDay: string): TopicMastery => ({
  ...emptyMastery(),
  state: stage >= 4 ? 'mastered' : 'cleared',
  stage,
  dueDay,
})

describe('srs', () => {
  test('config is frozen', () => {
    expect(Object.isFrozen(config.srs.intervals)).toBe(true)
  })

  test('intervals follow the stage table', () => {
    expect(([1, 2, 3, 4, 5, 6] as Stage[]).map((stage) => intervalFor(stage, config))).toEqual([
      1, 3, 7, 16, 35, 90,
    ])
  })

  test('clearing puts the topic at stage 1, due tomorrow', () => {
    const cleared = clearTopic(emptyMastery(), '2026-05-11', NOW, config)
    expect(cleared).toMatchObject({
      state: 'cleared',
      stage: 1,
      dueDay: '2026-05-12',
      clearedAt: NOW,
    })
  })

  test('passing reviews climbs the stages; stage 4 is mastered', () => {
    let mastery = clearTopic(emptyMastery(), '2026-05-11', NOW, config)
    mastery = passReview(mastery, '2026-05-12', NOW, config)
    expect(mastery).toMatchObject({ stage: 2, dueDay: '2026-05-15', state: 'cleared' })
    mastery = passReview(mastery, '2026-05-15', NOW, config)
    expect(mastery).toMatchObject({ stage: 3, dueDay: '2026-05-22', state: 'cleared' })
    mastery = passReview(mastery, '2026-05-22', NOW + 1, config)
    expect(mastery).toMatchObject({
      stage: 4,
      dueDay: '2026-06-07',
      state: 'mastered',
      masteredAt: NOW + 1,
    })
  })

  test('stage 6 is the ceiling and repeats every 90 days', () => {
    const top = passReview(atStage(6, '2026-05-11'), '2026-05-11', NOW, config)
    expect(top).toMatchObject({ stage: 6, dueDay: '2026-08-09' })
  })

  test('failing drops two stages, never below 1, and is due tomorrow', () => {
    expect(failReview(atStage(5, '2026-05-11'), '2026-05-11', config)).toMatchObject({
      stage: 3,
      state: 'cleared',
      dueDay: '2026-05-12',
      lapses: 1,
    })
    expect(failReview(atStage(2, '2026-05-11'), '2026-05-11', config).stage).toBe(1)
  })

  test('due on the due day and after, not before', () => {
    const mastery = atStage(2, '2026-05-11')
    expect(isDue(mastery, '2026-05-10')).toBe(false)
    expect(isDue(mastery, '2026-05-11')).toBe(true)
    expect(isDue(mastery, '2026-05-20')).toBe(true)
    expect(isDue(emptyMastery(), '2026-05-20')).toBe(false)
  })

  test('rusty after max(3 days, half the interval) overdue', () => {
    const stage4 = atStage(4, '2026-05-01')
    expect(isRusty(stage4, '2026-05-08', config)).toBe(false)
    expect(isRusty(stage4, '2026-05-09', config)).toBe(true) // 8 days after the due day
    const stage1 = atStage(1, '2026-05-01')
    expect(isRusty(stage1, '2026-05-03', config)).toBe(false)
    expect(isRusty(stage1, '2026-05-04', config)).toBe(true) // the 3-day minimum
  })

  test('on time means the due day or the day after', () => {
    const mastery = atStage(2, '2026-05-11')
    expect(isOnTime(mastery, '2026-05-11')).toBe(true)
    expect(isOnTime(mastery, '2026-05-12')).toBe(true)
    expect(isOnTime(mastery, '2026-05-13')).toBe(false)
  })
})
