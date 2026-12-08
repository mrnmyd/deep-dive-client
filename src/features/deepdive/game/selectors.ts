import type { GameConfig } from '@/features/deepdive/game/config'
import { daysBetween } from '@/features/deepdive/game/day'
import { isDue, isRusty, overdueDays } from '@/features/deepdive/game/srs'
import type { Catalog, GameDay, GameState, Stage, TopicId } from '@/features/deepdive/game/types'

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
