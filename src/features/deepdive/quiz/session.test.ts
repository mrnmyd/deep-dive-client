import { afterEach, describe, expect, test } from 'vitest'
import type { QuizBank } from './schema'
import type { QuizItem } from './select'
import {
  clearSavedQuiz,
  createQuiz,
  quizStorageKey,
  readSavedQuiz,
  restoreItems,
  resultsFor,
  writeSavedQuiz,
} from './session'

const bank: QuizBank = {
  topic: 'topic_x',
  status: 'reviewed',
  questions: [
    {
      id: 'pick',
      type: 'single',
      difficulty: 'recall',
      source: 's',
      prompt: 'p',
      explanation: 'e',
      choices: ['a', 'b', 'c'],
      answer: 1,
    },
    {
      id: 'steps',
      type: 'order',
      difficulty: 'apply',
      source: 's',
      prompt: 'p',
      explanation: 'e',
      choices: ['first', 'second', 'third'],
    },
    {
      id: 'word',
      type: 'fill',
      difficulty: 'apply',
      source: 's',
      prompt: 'p',
      explanation: 'e',
      accept: ['volatile'],
    },
  ],
}

const items: QuizItem[] = [
  { question: bank.questions[0], choiceOrder: [2, 0, 1] },
  { question: bank.questions[1], choiceOrder: [2, 1, 0] },
  { question: bank.questions[2], choiceOrder: [] },
]

describe('quiz session', () => {
  afterEach(() => window.sessionStorage.clear())

  test('a new quiz starts on question 1 with order questions answered as shown', () => {
    const quiz = createQuiz('topic_x', 'clear', items, 1000)
    expect(quiz.index).toBe(0)
    expect(quiz.items).toEqual([
      { id: 'pick', choiceOrder: [2, 0, 1] },
      { id: 'steps', choiceOrder: [2, 1, 0] },
      { id: 'word', choiceOrder: [] },
    ])
    expect(quiz.answers).toEqual({ steps: { type: 'order', order: [2, 1, 0] } })
  })

  test('restores the same questions and choice order from the bank', () => {
    const quiz = createQuiz('topic_x', 'clear', items, 1000)
    expect(restoreItems(bank, quiz)).toEqual(items)
  })

  test('gives up when the bank changed under the saved quiz', () => {
    const quiz = createQuiz('topic_x', 'clear', items, 1000)
    const removed = { ...bank, questions: bank.questions.slice(1) }
    expect(restoreItems(removed, quiz)).toBeNull()

    const moreChoices = {
      ...bank,
      questions: [
        { ...bank.questions[0], choices: ['a', 'b', 'c', 'd'] },
        ...bank.questions.slice(1),
      ],
    } as QuizBank
    expect(restoreItems(moreChoices, quiz)).toBeNull()
  })

  test('scores each question; unanswered counts as wrong', () => {
    const results = resultsFor(items, {
      pick: { type: 'single', choice: 1 },
      steps: { type: 'order', order: [2, 1, 0] },
    })
    expect(results).toEqual([
      { questionId: 'pick', correct: true },
      { questionId: 'steps', correct: false },
      { questionId: 'word', correct: false },
    ])
  })

  test('survives a reload through sessionStorage, per topic and kind', () => {
    const quiz = { ...createQuiz('topic_x', 'clear', items, 1000), index: 2 }
    writeSavedQuiz(quiz)
    expect(readSavedQuiz('topic_x', 'clear')).toEqual(quiz)
    expect(readSavedQuiz('topic_x', 'practice')).toBeNull()

    clearSavedQuiz('topic_x', 'clear')
    expect(readSavedQuiz('topic_x', 'clear')).toBeNull()
  })

  test('ignores a corrupt saved quiz', () => {
    window.sessionStorage.setItem(quizStorageKey('topic_x', 'clear'), '{not json')
    expect(readSavedQuiz('topic_x', 'clear')).toBeNull()
    window.sessionStorage.setItem(quizStorageKey('topic_x', 'clear'), '{"v":2}')
    expect(readSavedQuiz('topic_x', 'clear')).toBeNull()
  })
})
