import type { Answer } from '@/features/deepdive/quiz/score'
import type { QuizQuestion } from '@/features/deepdive/quiz/schema'
import type { QuizItem } from '@/features/deepdive/quiz/select'

/**
 * Pure helpers behind the quiz screen: picking a choice by its shown
 * position, moving order items, and describing answers on the results screen.
 */

/** The choices as shown, with their original index. */
export const shownChoices = ({ question, choiceOrder }: QuizItem) =>
  'choices' in question
    ? choiceOrder.map((original) => ({ original, text: question.choices[original] }))
    : []

/**
 * The answer after picking the choice shown at `position` (0-based), as the
 * number keys and clicks do. Null when the position doesn't exist or the
 * question has no choices to pick.
 */
export function pickChoice(
  item: QuizItem,
  current: Answer | undefined,
  position: number
): Answer | null {
  const { question, choiceOrder } = item
  if (question.type === 'truefalse') {
    if (position > 1) return null
    return { type: 'truefalse', value: position === 0 }
  }
  if (question.type === 'order' || question.type === 'fill') return null
  const original = choiceOrder[position]
  if (original === undefined) return null
  if (question.type === 'multi') {
    const picked = current?.type === 'multi' ? current.choices : []
    return {
      type: 'multi',
      choices: picked.includes(original)
        ? picked.filter((index) => index !== original)
        : [...picked, original].sort((a, b) => a - b),
    }
  }
  return { type: question.type, choice: original }
}

/** Move the item at `from` to `to` in an order answer. */
export const moveItem = (order: number[], from: number, to: number): number[] => {
  if (to < 0 || to >= order.length || from === to) return order
  const next = [...order]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

export type AnswerText = { label: string; lines: string[]; ordered?: boolean }

/** What the learner answered, in words. */
export function describeAnswer(question: QuizQuestion, answer: Answer | undefined): AnswerText {
  const none = { label: 'Your answer', lines: [] }
  if (!answer) return none
  switch (answer.type) {
    case 'single':
    case 'output':
      return 'choices' in question
        ? { label: 'Your answer', lines: [question.choices[answer.choice] ?? ''] }
        : none
    case 'multi':
      return 'choices' in question
        ? { label: 'Your answers', lines: answer.choices.map((index) => question.choices[index]) }
        : none
    case 'truefalse':
      return { label: 'Your answer', lines: [answer.value ? 'True' : 'False'] }
    case 'order':
      return 'choices' in question
        ? {
            label: 'Your order',
            lines: answer.order.map((index) => question.choices[index]),
            ordered: true,
          }
        : none
    case 'fill':
      return answer.text.trim() ? { label: 'Your answer', lines: [answer.text.trim()] } : none
  }
}

/** The correct answer, in words. */
export function describeCorrect(question: QuizQuestion): AnswerText {
  switch (question.type) {
    case 'single':
    case 'output':
      return { label: 'Correct answer', lines: [question.choices[question.answer]] }
    case 'multi':
      return {
        label: 'Correct answers',
        lines: question.answer.map((index) => question.choices[index]),
      }
    case 'truefalse':
      return { label: 'Correct answer', lines: [question.answer ? 'True' : 'False'] }
    case 'order':
      return { label: 'Correct order', lines: question.choices, ordered: true }
    case 'fill':
      return {
        label: question.accept.length > 1 ? 'Accepted answers' : 'Correct answer',
        lines: question.accept,
      }
  }
}

export const instructionFor = (question: QuizQuestion): string => {
  switch (question.type) {
    case 'single':
      return 'Choose one.'
    case 'output':
      return 'What does this print? Choose one.'
    case 'multi':
      return 'Choose all that apply.'
    case 'truefalse':
      return 'True or false?'
    case 'order':
      return 'Put these in order, first at the top.'
    case 'fill':
      return 'Type a short answer.'
  }
}
