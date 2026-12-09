import { describe, expect, test } from 'vitest'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { buildCatalog } from './catalog'
import { GAME_CONFIG as config } from './config'
import {
  dueReviews,
  nextReview,
  paperCompletion,
  quizModeFor,
  reviewForecast,
  topicStatus,
  xpHistory,
} from './selectors'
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

describe('topic status for the reader', () => {
  const today = '2026-05-20'

  test('a topic never opened is new, with nothing due', () => {
    expect(topicStatus(undefined, today, config)).toEqual({
      state: 'new',
      stage: 0,
      dueDay: null,
      due: false,
      rusty: false,
    })
    expect(quizModeFor(undefined, today)).toBe('clear')
  })

  test('a due topic offers its review; a cleared one not yet due offers practice', () => {
    expect(quizModeFor(cleared(2, '2026-05-20'), today)).toBe('review')
    expect(quizModeFor(cleared(2, '2026-05-23'), today)).toBe('practice')
    expect(topicStatus(cleared(1, '2026-05-10'), today, config)).toMatchObject({
      due: true,
      rusty: true,
    })
  })

  test('paper completion counts cleared and mastered core topics', () => {
    const paperId = catalog.topics[first].paperId
    const total = catalog.order.filter(
      (id) => catalog.topics[id].paperId === paperId && catalog.topics[id].tier === 'core'
    ).length
    const topics = {
      [first]: cleared(1, '2026-05-21'),
      [second]: { ...emptyMastery(), state: 'reading' as const },
    }
    expect(paperCompletion(topics, paperId, catalog)).toBe(Math.round(100 / total))
    expect(paperCompletion({}, paperId, catalog)).toBe(0)
  })
})

describe('profile series', () => {
  test('the forecast counts overdue reviews toward today', () => {
    const topics = {
      [first]: cleared(1, '2026-05-15'),
      [second]: cleared(2, '2026-05-20'),
      [third]: cleared(2, '2026-05-22'),
      [fourth]: { ...emptyMastery(), state: 'reading' as const },
    }
    const forecast = reviewForecast(topics, '2026-05-20', catalog, 14)
    expect(forecast).toHaveLength(14)
    expect(forecast[0]).toEqual({ day: '2026-05-20', count: 2 })
    expect(forecast[2]).toEqual({ day: '2026-05-22', count: 1 })
    expect(forecast.reduce((sum, entry) => sum + entry.count, 0)).toBe(3)
  })

  test('XP history fills missing days with 0 and ends today', () => {
    const history = xpHistory({ '2026-05-19': 40, '2026-05-20': 15 }, '2026-05-20', 3)
    expect(history).toEqual([
      { day: '2026-05-18', xp: 0 },
      { day: '2026-05-19', xp: 40 },
      { day: '2026-05-20', xp: 15 },
    ])
  })
})
