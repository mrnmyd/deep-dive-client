import type { GameConfig } from '@/features/deepdive/game/config'
import { daysBetween } from '@/features/deepdive/game/day'
import { isCleared, isDue, isRusty, overdueDays } from '@/features/deepdive/game/srs'
import type {
  Catalog,
  GameDay,
  GameState,
  MasteryState,
  QuizKind,
  Stage,
  TopicId,
  TopicMastery,
} from '@/features/deepdive/game/types'

/** Values derived from the game state (Technical_Design §5.5). Pure; never stored. */

export type DueReview = {
  topicId: TopicId
  dueDay: GameDay
  stage: Stage
  overdue: number
  rusty: boolean
}

const pathIndex = (catalog: Catalog) => {
  const index = new Map(catalog.order.map((topicId, position) => [topicId, position]))
  return (topicId: string) => index.get(topicId) ?? Number.MAX_SAFE_INTEGER
}

/** Every review due today, most overdue first, then in path order. */
export function dueReviews(
  topics: GameState['topics'],
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
): DueReview[] {
  const position = pathIndex(catalog)
  return Object.entries(topics)
    .filter(([topicId, mastery]) => catalog.topics[topicId] && isDue(mastery, today))
    .map(([topicId, mastery]) => ({
      topicId,
      dueDay: mastery.dueDay!,
      stage: mastery.stage,
      overdue: overdueDays(mastery, today),
      rusty: isRusty(mastery, today, config),
    }))
    .sort((a, b) => b.overdue - a.overdue || position(a.topicId) - position(b.topicId))
}

/** The next review that isn't due yet, if any. */
export function nextReview(
  topics: GameState['topics'],
  today: GameDay,
  catalog: Catalog
): { topicId: TopicId; dueDay: GameDay } | null {
  const position = pathIndex(catalog)
  let best: { topicId: TopicId; dueDay: GameDay } | null = null
  Object.entries(topics).forEach(([topicId, mastery]) => {
    if (!catalog.topics[topicId] || mastery.dueDay === null) return
    if (mastery.state !== 'cleared' && mastery.state !== 'mastered') return
    if (daysBetween(today, mastery.dueDay) <= 0) return
    if (
      !best ||
      mastery.dueDay < best.dueDay ||
      (mastery.dueDay === best.dueDay && position(topicId) < position(best.topicId))
    ) {
      best = { topicId, dueDay: mastery.dueDay }
    }
  })
  return best
}

export type TopicStatus = {
  state: MasteryState
  stage: Stage
  dueDay: GameDay | null
  due: boolean
  rusty: boolean
}

/** What the reader shows for one topic: state, stage, and due and rusty markers. */
export const topicStatus = (
  mastery: TopicMastery | undefined,
  today: GameDay,
  config: GameConfig
): TopicStatus => ({
  state: mastery?.state ?? 'new',
  stage: mastery?.stage ?? 0,
  dueDay: mastery?.dueDay ?? null,
  due: isDue(mastery, today),
  rusty: isRusty(mastery, today, config),
})

/** The quiz a topic offers now: its review when due, the clear quiz until cleared, else practice. */
export const quizModeFor = (mastery: TopicMastery | undefined, today: GameDay): QuizKind => {
  if (isDue(mastery, today)) return 'review'
  return isCleared(mastery) ? 'practice' : 'clear'
}

/** Share of a paper's core topics that are cleared or mastered, 0–100 (Game_Design §8). */
export const paperCompletion = (
  topics: GameState['topics'],
  paperId: string,
  catalog: Catalog
): number => {
  const ids = catalog.order.filter(
    (topicId) =>
      catalog.topics[topicId].paperId === paperId && catalog.topics[topicId].tier === 'core'
  )
  if (ids.length === 0) return 0
  const cleared = ids.filter((topicId) => isCleared(topics[topicId])).length
  return Math.round((cleared / ids.length) * 100)
}

/**
 * A module or paper is complete when every core topic in it is cleared
 * (Game_Design §8). One with no core topics is never complete.
 */
export const isGroupComplete = (
  topics: GameState['topics'],
  catalog: Catalog,
  belongs: (topicId: TopicId) => boolean
): boolean => {
  const core = catalog.order.filter((id) => catalog.topics[id].tier === 'core' && belongs(id))
  return core.length > 0 && core.every((id) => isCleared(topics[id]))
}
