import { describe, expect, test } from 'vitest'
import { describeAnswer, describeCorrect, moveItem, pickChoice, shownChoices } from './answer'
import type { QuizQuestion } from './schema'
import type { QuizItem } from './select'

const base = { difficulty: 'recall', source: 's', prompt: 'p', explanation: 'e' } as const

const single: QuizQuestion = {
  ...base,
  id: 'single',
  type: 'single',
  choices: ['a', 'b', 'c'],
  answer: 2,
}
const multi: QuizQuestion = {
  ...base,
  id: 'multi',
  type: 'multi',
  choices: ['a', 'b', 'c', 'd'],
  answer: [0, 3],
}
const truefalse: QuizQuestion = { ...base, id: 'tf', type: 'truefalse', answer: false }
const order: QuizQuestion = { ...base, id: 'order', type: 'order', choices: ['x', 'y', 'z'] }
const fill: QuizQuestion = { ...base, id: 'fill', type: 'fill', accept: ['heap', 'the heap'] }

const item = (question: QuizQuestion, choiceOrder: number[] = []): QuizItem => ({
  question,
  choiceOrder,
})

describe('pickChoice', () => {
  test('maps the shown position to the original choice', () => {
    const shown = item(single, [2, 0, 1])
    expect(shownChoices(shown).map((choice) => choice.text)).toEqual(['c', 'a', 'b'])
    expect(pickChoice(shown, undefined, 0)).toEqual({ type: 'single', choice: 2 })
    expect(pickChoice(shown, undefined, 3)).toBeNull()
  })

  test('toggles multi choices and keeps them sorted', () => {
    const shown = item(multi, [3, 2, 1, 0])
    const first = pickChoice(shown, undefined, 0)
    expect(first).toEqual({ type: 'multi', choices: [3] })
    const second = pickChoice(shown, first!, 3)
    expect(second).toEqual({ type: 'multi', choices: [0, 3] })
    expect(pickChoice(shown, second!, 0)).toEqual({ type: 'multi', choices: [0] })
  })

  test('1 is true and 2 is false', () => {
    expect(pickChoice(item(truefalse), undefined, 0)).toEqual({ type: 'truefalse', value: true })
    expect(pickChoice(item(truefalse), undefined, 1)).toEqual({ type: 'truefalse', value: false })
    expect(pickChoice(item(truefalse), undefined, 2)).toBeNull()
  })

  test('order and fill questions ignore number keys', () => {
    expect(pickChoice(item(order, [2, 1, 0]), undefined, 0)).toBeNull()
    expect(pickChoice(item(fill), undefined, 0)).toBeNull()
  })
})

test('moveItem moves one item and ignores moves off the ends', () => {
  expect(moveItem([2, 1, 0], 0, 1)).toEqual([1, 2, 0])
  expect(moveItem([2, 1, 0], 2, 0)).toEqual([0, 2, 1])
  expect(moveItem([2, 1, 0], 0, -1)).toEqual([2, 1, 0])
  expect(moveItem([2, 1, 0], 2, 3)).toEqual([2, 1, 0])
})

describe('describing answers', () => {
  test('uses the choice text', () => {
    expect(describeAnswer(single, { type: 'single', choice: 1 }).lines).toEqual(['b'])
    expect(describeCorrect(single).lines).toEqual(['c'])
    expect(describeAnswer(multi, { type: 'multi', choices: [1, 2] }).lines).toEqual(['b', 'c'])
    expect(describeCorrect(multi).lines).toEqual(['a', 'd'])
  })

  test('order answers list the items in order', () => {
    expect(describeAnswer(order, { type: 'order', order: [1, 0, 2] })).toEqual({
      label: 'Your order',
      lines: ['y', 'x', 'z'],
      ordered: true,
    })
    expect(describeCorrect(order).lines).toEqual(['x', 'y', 'z'])
  })

  test('an unanswered question has no lines', () => {
    expect(describeAnswer(fill, undefined).lines).toEqual([])
    expect(describeAnswer(fill, { type: 'fill', text: '  ' }).lines).toEqual([])
    expect(describeCorrect(fill)).toEqual({
      label: 'Accepted answers',
      lines: ['heap', 'the heap'],
    })
    expect(describeCorrect(truefalse).lines).toEqual(['False'])
  })
})
