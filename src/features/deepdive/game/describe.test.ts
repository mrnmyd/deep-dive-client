import { describe, expect, test } from 'vitest'
import { buildCatalog } from './catalog'
import { describeEffects, dueText, questProgressText, questText, xpBreakdown } from './describe'
import type { Quest } from './types'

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

describe('quest wording', () => {
  const quest = (goal: Quest['goal'], target: number, progress = 0): Quest => ({
    slot: 'review',
    goal,
    target,
    progress,
    done: false,
  })
  const title = (paperId: string) => paperId.toUpperCase()

  test('each goal reads plainly', () => {
    expect(questText(quest({ kind: 'pass-reviews', count: 3 }, 3), title)).toBe(
      'Pass 3 due reviews'
    )
    expect(
      questText(quest({ kind: 'practice-quizzes', count: 1, clearedOnly: true }, 1), title)
    ).toBe('Do a practice quiz on a cleared topic')
    expect(questText(quest({ kind: 'learn', minutes: 30 }, 30), title)).toBe(
      'Study 30 focused minutes on new material, or clear a topic'
    )
    expect(questText(quest({ kind: 'neglected-paper', paperIds: ['a', 'b'] }, 1), title)).toBe(
      "Pass a quiz in a paper you haven't touched for a week: A or B"
    )
  })

  test('progress shows minutes where the goal is time', () => {
    expect(questProgressText(quest({ kind: 'learn', minutes: 30 }, 30, 12))).toBe('12 / 30 min')
    expect(questProgressText(quest({ kind: 'pass-reviews', count: 3 }, 3, 1))).toBe('1 / 3')
  })
})

describe('xpBreakdown', () => {
  test('totals the XP effects in award order and ignores the rest', () => {
    expect(
      xpBreakdown([
        { type: 'xp', id: 'clear:a', amount: 20, label: 'Topic cleared' },
        { type: 'level-up', level: 2 },
        { type: 'xp', id: 'quest:x:learn', amount: 15, label: 'Learn quest' },
      ])
    ).toEqual({
      earned: 35,
      items: [
        { amount: 20, label: 'Topic cleared' },
        { amount: 15, label: 'Learn quest' },
      ],
    })
    expect(xpBreakdown([{ type: 'streak-reset' }])).toEqual({ earned: 0, items: [] })
  })
})
