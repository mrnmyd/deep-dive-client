import { describe, expect, test } from 'vitest'
import { GAME_CONFIG as config } from '@/features/deepdive/game/config'
import { emptyMastery } from '@/features/deepdive/game/srs'
import type { TopicMastery } from '@/features/deepdive/game/types'
import { quizGate } from './gate'

const at = (day: number, hour = 20, minute = 0) => new Date(2026, 4, day, hour, minute).getTime()

const cleared = (dueDay: string): TopicMastery => ({
  ...emptyMastery(),
  state: 'cleared',
  stage: 1,
  dueDay,
})

describe('quizGate', () => {
  test('practice is always open', () => {
    expect(quizGate('practice', cleared('2026-05-20'), at(11), config)).toEqual({ open: true })
  })

  test('a clear quiz is open on a new or reading topic', () => {
    expect(quizGate('clear', emptyMastery(), at(11), config)).toEqual({ open: true })
  })

  test('a cleared topic refuses the clear quiz and says when the review is due', () => {
    const gate = quizGate('clear', cleared('2026-05-12'), at(11), config)
    expect(gate).toMatchObject({ open: false, reason: 'already-cleared' })
    expect(gate.open === false && gate.body).toContain('tomorrow')
  })

  test('after a failed clear, the next attempt waits 30 minutes', () => {
    const failed: TopicMastery = {
      ...emptyMastery(),
      state: 'reading',
      clearFails: 1,
      lastClearAttemptAt: at(11, 20, 0),
    }
    const gate = quizGate('clear', failed, at(11, 20, 10), config)
    expect(gate).toMatchObject({ open: false, reason: 'cooldown' })
    expect(gate.open === false && gate.title).toContain('20:30')
    expect(gate.open === false && gate.body).toContain('20 minutes')
    expect(quizGate('clear', failed, at(11, 20, 30), config)).toEqual({ open: true })
  })

  test('a review is open only once it is due', () => {
    const topic = cleared('2026-05-12')
    expect(quizGate('review', topic, at(11), config)).toMatchObject({ reason: 'not-due' })
    expect(quizGate('review', topic, at(12, 3, 59), config)).toMatchObject({ reason: 'not-due' })
    expect(quizGate('review', topic, at(12, 4, 0), config)).toEqual({ open: true })
    expect(quizGate('review', topic, at(20), config)).toEqual({ open: true })
    expect(quizGate('review', emptyMastery(), at(20), config)).toMatchObject({
      reason: 'not-cleared',
    })
  })
})
