import { describe, expect, test } from 'vitest'
import type { QuizQuestion } from './schema'
import { isAnswered, isCorrect, normaliseFill } from './score'

const base = { id: 'q', difficulty: 'recall', source: 's', prompt: 'p', explanation: 'e' } as const

describe('isCorrect', () => {
  test('single and output: the chosen original index', () => {
    const single = { ...base, type: 'single', choices: ['a', 'b', 'c'], answer: 1 } as QuizQuestion
    expect(isCorrect(single, { type: 'single', choice: 1 })).toBe(true)
    expect(isCorrect(single, { type: 'single', choice: 0 })).toBe(false)
    const output = {
      ...base,
      type: 'output',
      code: { lang: 'js', text: 'x' },
      choices: ['a', 'b', 'c'],
      answer: 2,
    } as QuizQuestion
    expect(isCorrect(output, { type: 'output', choice: 2 })).toBe(true)
  })

  test('multi: all correct and no wrong ones, no partial credit', () => {
    const multi = {
      ...base,
      type: 'multi',
      choices: ['a', 'b', 'c', 'd'],
      answer: [0, 2],
    } as QuizQuestion
    expect(isCorrect(multi, { type: 'multi', choices: [2, 0] })).toBe(true)
    expect(isCorrect(multi, { type: 'multi', choices: [0] })).toBe(false)
    expect(isCorrect(multi, { type: 'multi', choices: [0, 2, 3] })).toBe(false)
  })

  test('truefalse', () => {
    const tf = { ...base, type: 'truefalse', answer: false } as QuizQuestion
    expect(isCorrect(tf, { type: 'truefalse', value: false })).toBe(true)
    expect(isCorrect(tf, { type: 'truefalse', value: true })).toBe(false)
  })

  test('order: exactly the written order', () => {
    const order = { ...base, type: 'order', choices: ['a', 'b', 'c'] } as QuizQuestion
    expect(isCorrect(order, { type: 'order', order: [0, 1, 2] })).toBe(true)
    expect(isCorrect(order, { type: 'order', order: [1, 0, 2] })).toBe(false)
    expect(isCorrect(order, { type: 'order', order: [0, 1] })).toBe(false)
  })

  test('fill: case-insensitive, whitespace-collapsed, any accepted answer', () => {
    const fill = { ...base, type: 'fill', accept: ['O(1)', 'constant space'] } as QuizQuestion
    expect(isCorrect(fill, { type: 'fill', text: ' o(1) ' })).toBe(true)
    expect(isCorrect(fill, { type: 'fill', text: 'Constant   SPACE' })).toBe(true)
    expect(isCorrect(fill, { type: 'fill', text: 'O(n)' })).toBe(false)
  })

  test('a missing or mismatched answer is wrong', () => {
    const tf = { ...base, type: 'truefalse', answer: true } as QuizQuestion
    expect(isCorrect(tf, null)).toBe(false)
    expect(isCorrect(tf, { type: 'fill', text: 'true' })).toBe(false)
  })

  test('helpers', () => {
    expect(normaliseFill('  A\tB  c ')).toBe('a b c')
    expect(isAnswered({ type: 'multi', choices: [] })).toBe(false)
    expect(isAnswered({ type: 'fill', text: '  ' })).toBe(false)
    expect(isAnswered({ type: 'truefalse', value: false })).toBe(true)
  })
})
