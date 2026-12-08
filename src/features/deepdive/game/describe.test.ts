import { describe, expect, test } from 'vitest'
import { buildCatalog } from './catalog'
import { describeEffects, dueText } from './describe'

const catalog = buildCatalog([])
catalog.topics.topic_x = {
  id: 'topic_x',
  title: 'Caching',
  paperId: 'p',
  moduleId: 'm',
  tier: 'core',
  priority: 'high',
  estimatedHours: 4,
} as (typeof catalog.topics)[string]

describe('dueText', () => {
  test('names near days and dates far ones', () => {
    expect(dueText('2026-12-08', '2026-12-08')).toBe('today')
    expect(dueText('2026-12-09', '2026-12-08')).toBe('tomorrow')
    expect(dueText('2026-12-11', '2026-12-08')).toBe('in 3 days (Fri 11 Dec)')
    expect(dueText('2026-12-05', '2026-12-08')).toBe('3 days ago (Sat 5 Dec)')
  })
})

describe('describeEffects', () => {
  const today = '2026-12-08'

  test('a passed clear quiz', () => {
    const lines = describeEffects(
      [
        { type: 'quiz-scored', kind: 'clear', passed: true, correct: 9, total: 10 },
        { type: 'topic-cleared', topicId: 'topic_x' },
        { type: 'stage-changed', topicId: 'topic_x', from: 0, to: 1, dueDay: '2026-12-09' },
      ],
      { today, catalog }
    )
    expect(lines).toEqual([
      { tone: 'celebrate', text: 'Caching is cleared.' },
      { tone: 'info', text: 'Stage 1. Next review tomorrow.' },
    ])
  })

  test('a failed review steps down plainly', () => {
    const lines = describeEffects(
      [{ type: 'stage-changed', topicId: 'topic_x', from: 5, to: 3, dueDay: '2026-12-09' }],
      { today, catalog }
    )
    expect(lines).toEqual([{ tone: 'warn', text: 'Stage 5 → 3. Next review tomorrow.' }])
  })
})
