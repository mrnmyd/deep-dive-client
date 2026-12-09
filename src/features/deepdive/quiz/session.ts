import type { QuestionResult, QuizKind } from '@/features/deepdive/game/types'
import { isCorrect, type Answer } from '@/features/deepdive/quiz/score'
import type { QuizBank } from '@/features/deepdive/quiz/schema'
import type { QuizItem } from '@/features/deepdive/quiz/select'

/**
 * A quiz in progress (Technical_Design §6.2). It is kept in sessionStorage
 * so a reload doesn't lose answers; a quiz that is never submitted gives
 * nothing.
 */
export type SavedQuiz = {
  v: 1
  topicId: string
  kind: QuizKind
  startedAt: number
  items: Array<{ id: string; choiceOrder: number[] }>
  answers: Record<string, Answer>
  index: number
}

export const createQuiz = (
  topicId: string,
  kind: QuizKind,
  items: QuizItem[],
  now: number
): SavedQuiz => ({
  v: 1,
  topicId,
  kind,
  startedAt: now,
  items: items.map(({ question, choiceOrder }) => ({ id: question.id, choiceOrder })),
  // An order question starts as shown, so leaving it untouched is an answer too.
  answers: Object.fromEntries(
    items
      .filter(({ question }) => question.type === 'order')
      .map(({ question, choiceOrder }) => [question.id, { type: 'order', order: choiceOrder }])
  ),
  index: 0,
})

/**
 * The saved quiz's questions from the current bank, or null when the bank
 * changed underneath it (a question was removed or its choices changed).
 */
export const restoreItems = (bank: QuizBank, saved: SavedQuiz): QuizItem[] | null => {
  const byId = new Map(bank.questions.map((question) => [question.id, question]))
  const items: QuizItem[] = []
  for (const { id, choiceOrder } of saved.items) {
    const question = byId.get(id)
    if (!question) return null
    const count = 'choices' in question ? question.choices.length : 0
    const valid =
      choiceOrder.length === count &&
      [...choiceOrder].sort((a, b) => a - b).every((value, position) => value === position)
    if (!valid) return null
    items.push({ question, choiceOrder })
  }
  return items.length > 0 ? items : null
}

export const resultsFor = (
  items: QuizItem[],
  answers: Record<string, Answer | undefined>
): QuestionResult[] =>
  items.map(({ question }) => ({
    questionId: question.id,
    correct: isCorrect(question, answers[question.id]),
  }))

// --- sessionStorage -------------------------------------------------------

export const quizStorageKey = (topicId: string, kind: QuizKind) =>
  `deepdive-quiz:${topicId}:${kind}`

const isSavedQuiz = (value: unknown): value is SavedQuiz => {
  if (!value || typeof value !== 'object') return false
  const quiz = value as Partial<SavedQuiz>
  return (
    quiz.v === 1 &&
    typeof quiz.topicId === 'string' &&
    typeof quiz.kind === 'string' &&
    typeof quiz.startedAt === 'number' &&
    Array.isArray(quiz.items) &&
    typeof quiz.answers === 'object' &&
    quiz.answers !== null &&
    typeof quiz.index === 'number'
  )
}

export const readSavedQuiz = (topicId: string, kind: QuizKind): SavedQuiz | null => {
  try {
    const raw = window.sessionStorage.getItem(quizStorageKey(topicId, kind))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isSavedQuiz(parsed) && parsed.topicId === topicId && parsed.kind === kind ? parsed : null
  } catch {
    return null
  }
}

/** True when this tab has an unfinished quiz to resume. */
export const hasSavedQuiz = (topicId: string, kind: QuizKind) =>
  readSavedQuiz(topicId, kind) !== null

export const writeSavedQuiz = (quiz: SavedQuiz) => {
  try {
    window.sessionStorage.setItem(quizStorageKey(quiz.topicId, quiz.kind), JSON.stringify(quiz))
  } catch {
    // Storage full or blocked: the quiz still works, it just won't survive a reload.
  }
}

export const clearSavedQuiz = (topicId: string, kind: QuizKind) => {
  try {
    window.sessionStorage.removeItem(quizStorageKey(topicId, kind))
  } catch {
    // Nothing to clear.
  }
}
