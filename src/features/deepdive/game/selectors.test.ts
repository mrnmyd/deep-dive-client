import { describe, expect, test } from 'vitest'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { buildCatalog } from './catalog'
import { GAME_CONFIG as config } from './config'
import { dueReviews, nextReview } from './selectors'
import { emptyMastery } from './srs'
import type { Stage } from './types'

const catalog = buildCatalog(syllabus)
const [first, second, third, fourth] = catalog.order

const cleared = (stage: Stage, dueDay: string) => ({
  ...emptyMastery(),
  state: stage >= 4 ? ('mastered' as const) : ('cleared' as const),
  stage,
  dueDay,
})

describe('dueReviews', () => {
  const today = '2026-05-20'

  test('lists due topics, most overdue first, then in path order', () => {
    const topics = {
      [fourth]: cleared(1, '2026-05-20'),
      [second]: cleared(2, '2026-05-20'),
      [third]: cleared(4, '2026-05-10'),
      [first]: cleared(1, '2026-05-21'),
      topic_unknown: cleared(1, '2026-05-01'),
    }
    expect(dueReviews(topics, today, catalog, config)).toEqual([
      { topicId: third, dueDay: '2026-05-10', stage: 4, overdue: 10, rusty: true },
      { topicId: second, dueDay: '2026-05-20', stage: 2, overdue: 0, rusty: false },
      { topicId: fourth, dueDay: '2026-05-20', stage: 1, overdue: 0, rusty: false },
    ])
  })

  test('topics that are not cleared are never due', () => {
    const topics = { [first]: { ...emptyMastery(), state: 'reading' as const } }
    expect(dueReviews(topics, today, catalog, config)).toEqual([])
  })
})

describe('nextReview', () => {
  test('is the earliest review after today', () => {
    const topics = {
      [first]: cleared(1, '2026-05-20'),
      [second]: cleared(2, '2026-05-25'),
      [third]: cleared(3, '2026-05-22'),
    }
    expect(nextReview(topics, '2026-05-20', catalog)).toEqual({
      topicId: third,
      dueDay: '2026-05-22',
    })
    expect(nextReview({}, '2026-05-20', catalog)).toBeNull()
  })
})
