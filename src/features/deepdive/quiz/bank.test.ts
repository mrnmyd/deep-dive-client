import { describe, expect, test } from 'vitest'
import guide from '../../../../docs/Quiz_Authoring.md?raw'
import { parseBank } from './bank'

// The example bank in docs/Quiz_Authoring.md §3, read from the guide itself.
const GUIDE_EXAMPLE = /## 3\. File format\n\n```yaml\n([\s\S]*?)```/.exec(guide)?.[1] ?? ''

const bank = (questions: string, header = 'topic: topic_x\nstatus: draft\n') =>
  `${header}questions:\n${questions}`

const errorsOf = (source: string) => {
  const result = parseBank(source)
  return result.ok ? [] : result.errors
}

const single = (extra = '', answer = '0') => `
  - id: q-one
    type: single
    difficulty: recall
    source: some-section
    prompt: Pick one
    choices: [a, b, c]
    answer: ${answer}
    explanation: Because.${extra}
`

describe('parseBank', () => {
  test('accepts the example from the authoring guide', () => {
    const result = parseBank(GUIDE_EXAMPLE)
    expect(result.ok ? [] : result.errors).toEqual([])
    expect(result.ok && result.bank.questions.map((question) => question.type)).toEqual([
      'single',
      'output',
      'fill',
      'truefalse',
    ])
  })

  test('reports YAML syntax errors', () => {
    expect(errorsOf('topic: [unclosed')[0]).toMatch(/^YAML:/)
  })

  test('rejects duplicate keys', () => {
    expect(errorsOf('topic: topic_x\ntopic: topic_y\nstatus: draft\nquestions: []')[0]).toMatch(
      /^YAML:/
    )
  })

  test('names the question by number and id', () => {
    expect(errorsOf(bank(single('', '3')))).toEqual([
      'question 1 (q-one) › answer: answer 3 is out of range (3 choices)',
    ])
  })

  test('rejects unknown fields, so typos are caught', () => {
    expect(errorsOf(bank(single('\n    answers: 1')))[0]).toMatch(/question 1 \(q-one\)/)
  })

  test('rejects unquoted numeric choices', () => {
    const source = bank(single()).replace('choices: [a, b, c]', 'choices: [0, -1, 2]')
    expect(errorsOf(source).join()).toMatch(/choices\[0\]/)
  })

  test('rejects "None of the above" and duplicate choices', () => {
    const none = bank(single()).replace('choices: [a, b, c]', 'choices: [a, b, None of the above]')
    expect(errorsOf(none).join()).toMatch(/not allowed/)
    const twice = bank(single()).replace('choices: [a, b, c]', 'choices: [a, b, " A "]')
    expect(errorsOf(twice).join()).toMatch(/duplicate choice/)
  })

  test('multi needs 2+ correct answers and at least one wrong choice', () => {
    const multi = (answer: string) =>
      bank(
        single().replace('type: single', 'type: multi').replace('answer: 0', `answer: ${answer}`)
      )
    expect(errorsOf(multi('[0]')).join()).toMatch(/at least 2 correct/)
    expect(errorsOf(multi('[0, 1, 2]')).join()).toMatch(/at least one wrong/)
    expect(errorsOf(multi('[0, 0]')).join()).toMatch(/twice/)
    expect(errorsOf(multi('[0, 2]'))).toEqual([])
  })

  test('order needs 3+ items and no answer field', () => {
    const order = (choices: string) =>
      bank(
        single()
          .replace('type: single', 'type: order')
          .replace('    answer: 0\n', '')
          .replace('choices: [a, b, c]', `choices: ${choices}`)
      )
    expect(errorsOf(order('[a, b, c]'))).toEqual([])
    expect(errorsOf(order('[a, b]')).join()).toMatch(/at least 3 items/)
  })

  test('output needs code', () => {
    expect(errorsOf(bank(single().replace('type: single', 'type: output'))).join()).toMatch(/code/)
  })

  test('fill needs accept, without repeats', () => {
    const fill = (accept: string) =>
      bank(
        single()
          .replace('type: single', 'type: fill')
          .replace('    choices: [a, b, c]\n    answer: 0\n', `    accept: ${accept}\n`)
      )
    expect(errorsOf(fill('[O(1), constant]'))).toEqual([])
    expect(errorsOf(fill('[O(1), " o(1) "]')).join()).toMatch(/twice/)
  })

  test('ids are kebab-case and unique', () => {
    expect(errorsOf(bank(single().replace('q-one', 'Q_One'))).join()).toMatch(/kebab-case/)
    expect(errorsOf(bank(single() + single())).join()).toMatch(/duplicate id "q-one"/)
  })
})
