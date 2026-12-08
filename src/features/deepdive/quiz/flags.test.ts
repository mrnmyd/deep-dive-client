import { describe, expect, test } from 'vitest'
import { flagExport } from './flags'

describe('flagExport', () => {
  test('groups by bank, oldest first, with the file to fix', () => {
    const flags = [
      { topicId: 'topic_jvm', questionId: 'q2', at: Date.UTC(2026, 4, 3) },
      { topicId: 'topic_caching', questionId: 'q9', at: Date.UTC(2026, 4, 2), note: 'two right' },
      { topicId: 'topic_jvm', questionId: 'q1', at: Date.UTC(2026, 4, 1) },
    ]
    const prompts: Record<string, string> = { 'topic_jvm/q1': 'What does the JIT do?' }
    expect(flagExport(flags, (topicId, id) => prompts[`${topicId}/${id}`])).toEqual([
      {
        topicId: 'topic_caching',
        questionId: 'q9',
        file: 'src/features/deepdive/content/quizzes/topic_caching.yaml',
        note: 'two right',
        flaggedAt: '2026-05-02T00:00:00.000Z',
      },
      {
        topicId: 'topic_jvm',
        questionId: 'q1',
        file: 'src/features/deepdive/content/quizzes/topic_jvm.yaml',
        prompt: 'What does the JIT do?',
        flaggedAt: '2026-05-01T00:00:00.000Z',
      },
      {
        topicId: 'topic_jvm',
        questionId: 'q2',
        file: 'src/features/deepdive/content/quizzes/topic_jvm.yaml',
        flaggedAt: '2026-05-03T00:00:00.000Z',
      },
    ])
  })
})
