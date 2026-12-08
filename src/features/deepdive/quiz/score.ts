import type { QuizQuestion } from '@/features/deepdive/quiz/schema'

/**
 * Scoring per question type (Quiz_Authoring §4). Pure.
 *
 * Answers use the bank's original choice indices, whatever order the
 * choices were shown in.
 */
export type Answer =
  | { type: 'single' | 'output'; choice: number }
  | { type: 'multi'; choices: number[] }
  | { type: 'truefalse'; value: boolean }
  | { type: 'order'; order: number[] }
  | { type: 'fill'; text: string }

/** Trim, lower-case and collapse whitespace (Technical_Design §6.2). */
export const normaliseFill = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ')

export function isCorrect(question: QuizQuestion, answer: Answer | null | undefined): boolean {
  if (!answer) return false
  switch (question.type) {
    case 'single':
    case 'output':
      return (
        (answer.type === 'single' || answer.type === 'output') && answer.choice === question.answer
      )
    case 'multi': {
      if (answer.type !== 'multi') return false
      const picked = new Set(answer.choices)
      return (
        picked.size === question.answer.length &&
        question.answer.every((index) => picked.has(index))
      )
    }
    case 'truefalse':
      return answer.type === 'truefalse' && answer.value === question.answer
    case 'order':
      return (
        answer.type === 'order' &&
        answer.order.length === question.choices.length &&
        answer.order.every((index, position) => index === position)
      )
    case 'fill':
      return (
        answer.type === 'fill' &&
        question.accept.some((accepted) => normaliseFill(accepted) === normaliseFill(answer.text))
      )
  }
}

export const isAnswered = (answer: Answer | null | undefined): boolean => {
  if (!answer) return false
  switch (answer.type) {
    case 'multi':
      return answer.choices.length > 0
    case 'fill':
      return answer.text.trim().length > 0
    default:
      return true
  }
}
