import { describe, expect, test } from 'vitest'
import { GAME_CONFIG as config } from '@/features/deepdive/game/config'
import type { QuizBank, QuizQuestion } from './schema'
import { seededRng, selectQuestions, statsForTopic } from './select'

const question = (
  id: string,
  difficulty: QuizQuestion['difficulty'],
  type = 'single'
): QuizQuestion =>
  (type === 'order'
    ? {
        id,
        type,
        difficulty,
        source: 's',
        prompt: 'p',
        explanation: 'e',
        choices: ['a', 'b', 'c', 'd'],
      }
    : {
        id,
        type: 'single',
        difficulty,
        source: 's',
        prompt: 'p',
        explanation: 'e',
        choices: ['a', 'b', 'c'],
        answer: 0,
      }) as QuizQuestion

const bank = (counts: { recall: number; apply: number; analyse: number }): QuizBank => ({
  topic: 'topic_x',
  status: 'reviewed',
  questions: (Object.entries(counts) as [QuizQuestion['difficulty'], number][]).flatMap(
    ([level, count]) =>
      Array.from({ length: count }, (_, index) => question(`${level}-${index}`, level))
  ),
})

const levels = (items: { question: QuizQuestion }[]) =>
  items.reduce<Record<string, number>>((tally, { question }) => {
    tally[question.difficulty] = (tally[question.difficulty] ?? 0) + 1
    return tally
  }, {})

describe('selectQuestions', () => {
  const full = bank({ recall: 8, apply: 11, analyse: 5 })

  test('a clear quiz draws 10 questions: 3 recall, 5 apply, 2 analyse', () => {
    const items = selectQuestions(full, 'clear', {}, seededRng(1), config)
    expect(items).toHaveLength(10)
    expect(levels(items)).toEqual({ recall: 3, apply: 5, analyse: 2 })
  })

  test('the same seed gives the same quiz; another seed a different one', () => {
    const ids = (seed: number) =>
      selectQuestions(full, 'clear', {}, seededRng(seed), config).map((item) => item.question.id)
    expect(ids(7)).toEqual(ids(7))
    expect(ids(7)).not.toEqual(ids(8))
  })

  test('a clear quiz prefers questions not seen yet', () => {
    const stats = Object.fromEntries(
      ['recall-0', 'recall-1', 'recall-2', 'recall-3'].map((id) => [
        id,
        { seen: 1, wrong: 0, lastSeenAt: 5 },
      ])
    )
    const items = selectQuestions(full, 'clear', stats, seededRng(3), config)
    const recall = items
      .filter((item) => item.question.difficulty === 'recall')
      .map((item) => item.question.id)
    expect(recall.every((id) => !(id in stats))).toBe(true)
  })

  test('a short difficulty level is topped up from the others', () => {
    const items = selectQuestions(
      bank({ recall: 9, apply: 9, analyse: 1 }),
      'clear',
      {},
      seededRng(2),
      config
    )
    expect(items).toHaveLength(10)
    expect(levels(items).analyse).toBe(1)
  })

  test('a bank smaller than the quiz uses the whole bank', () => {
    expect(
      selectQuestions(bank({ recall: 2, apply: 3, analyse: 1 }), 'clear', {}, seededRng(1), config)
    ).toHaveLength(6)
  })

  test('a review draws 5, wrong-before first, with at least one analyse', () => {
    const stats = {
      'recall-0': { seen: 3, wrong: 2, lastSeenAt: 50 },
      'apply-0': { seen: 2, wrong: 1, lastSeenAt: 60 },
      'apply-1': { seen: 2, wrong: 1, lastSeenAt: 70 },
      'apply-2': { seen: 2, wrong: 1, lastSeenAt: 80 },
      'apply-3': { seen: 2, wrong: 1, lastSeenAt: 90 },
    }
    const items = selectQuestions(full, 'review', stats, seededRng(4), config)
    const ids = items.map((item) => item.question.id)
    expect(ids).toHaveLength(5)
    expect(ids).toEqual(expect.arrayContaining(['recall-0', 'apply-0', 'apply-1', 'apply-2']))
    expect(levels(items).analyse).toBe(1)
  })

  test('choices are shuffled, and an order question is never shown solved', () => {
    const orderBank: QuizBank = {
      topic: 'topic_x',
      status: 'reviewed',
      questions: [question('o', 'recall', 'order')],
    }
    for (let seed = 0; seed < 50; seed += 1) {
      const [item] = selectQuestions(orderBank, 'practice', {}, seededRng(seed), config)
      expect([...item.choiceOrder].sort()).toEqual([0, 1, 2, 3])
      expect(item.choiceOrder).not.toEqual([0, 1, 2, 3])
    }
  })

  test('statsForTopic strips the topic prefix and ignores other topics', () => {
    const stats = statsForTopic(
      {
        'topic_x/a': { seen: 1, wrong: 0, lastSeenAt: 1 },
        'topic_y/a': { seen: 9, wrong: 9, lastSeenAt: 9 },
      },
      'topic_x'
    )
    expect(stats).toEqual({ a: { seen: 1, wrong: 0, lastSeenAt: 1 } })
  })
})
