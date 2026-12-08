import { ROUTES } from '@/constants/routes.constant'
import { CATALOG } from '@/features/deepdive/game/catalog'
import type { NextUp } from '@/features/deepdive/game/recommend'
import type { QuizKind } from '@/features/deepdive/game/types'

/** The reader on a topic, optionally at one heading. */
export const readerPath = (topicId: string, slug?: string) =>
  `${ROUTES.READER}?topic=${encodeURIComponent(topicId)}${slug ? `#${slug}` : ''}`

export const quizPath = (topicId: string, mode: QuizKind) =>
  `${ROUTES.QUIZ.replace(':topicId', encodeURIComponent(topicId))}?mode=${mode}`

/** Where Next up leads and how to say it. */
export const nextUpTarget = (next: NextUp): { to: string; verb: string; title: string } => {
  const title = CATALOG.topics[next.topicId]?.title ?? next.topicId
  switch (next.kind) {
    case 'review':
      return next.count > 1
        ? { to: ROUTES.REVIEW, verb: `${next.count} reviews due`, title: `starting with ${title}` }
        : { to: quizPath(next.topicId, 'review'), verb: 'Review', title }
    case 'continue':
      return { to: readerPath(next.topicId), verb: 'Continue', title }
    case 'start':
      return { to: readerPath(next.topicId), verb: 'Start', title }
  }
}
