import { ROUTES } from '@/constants/routes.constant'
import type { QuizKind } from '@/features/deepdive/game/types'

/** The reader on a topic, optionally at one heading. */
export const readerPath = (topicId: string, slug?: string) =>
  `${ROUTES.READER}?topic=${encodeURIComponent(topicId)}${slug ? `#${slug}` : ''}`

export const quizPath = (topicId: string, mode: QuizKind) =>
  `${ROUTES.QUIZ.replace(':topicId', encodeURIComponent(topicId))}?mode=${mode}`
