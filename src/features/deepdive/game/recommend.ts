import type { GameConfig } from '@/features/deepdive/game/config'
import { dueReviews } from '@/features/deepdive/game/selectors'
import { isCleared } from '@/features/deepdive/game/srs'
import type { Catalog, GameDay, GameState, TopicId } from '@/features/deepdive/game/types'

/**
 * The recommended path and "Next up" (Game_Design §8). Pure. Optional
 * topics are never on the path and never suggested.
 */

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const

/**
 * Core topics in path order: papers in path priority (DSA last); inside a
 * paper, modules in syllabus order with high-priority topics first; inside
 * DSA, every tier-1 topic before any tier-2 topic.
 */
const pathCache = new WeakMap<Catalog, TopicId[]>()

export function pathOrder(catalog: Catalog): TopicId[] {
  const cached = pathCache.get(catalog)
  if (cached) return cached
  const path = catalog.paperPath.flatMap((paperId) => {
    const inPaper = catalog.order.filter(
      (id) => catalog.topics[id].paperId === paperId && catalog.topics[id].tier === 'core'
    )
    const moduleOrder = [...new Set(inPaper.map((id) => catalog.topics[id].moduleId))]
    const position = new Map(inPaper.map((id, index) => [id, index]))
    return [...inPaper].sort((a, b) => {
      const x = catalog.topics[a]
      const y = catalog.topics[b]
      return (
        (x.dsaTier ?? 1) - (y.dsaTier ?? 1) ||
        moduleOrder.indexOf(x.moduleId) - moduleOrder.indexOf(y.moduleId) ||
        PRIORITY_RANK[x.priority] - PRIORITY_RANK[y.priority] ||
        position.get(a)! - position.get(b)!
      )
    })
  })
  pathCache.set(catalog, path)
  return path
}

export type NextUp =
  | { kind: 'review'; topicId: TopicId; dueDay: GameDay; rusty: boolean; count: number }
  | { kind: 'continue'; topicId: TopicId }
  | { kind: 'start'; topicId: TopicId }

/**
 * 1. Due reviews, rusty first, then oldest due. 2. A core topic being read
 * but not cleared. 3. The next New core topic on the path.
 */
export function nextUp(
  topics: GameState['topics'],
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
): NextUp | null {
  const reviews = dueReviews(topics, today, catalog, config)
    .filter((review) => catalog.topics[review.topicId].hasQuiz)
    .sort((a, b) => Number(b.rusty) - Number(a.rusty))
  if (reviews.length > 0) {
    const [first] = reviews
    return {
      kind: 'review',
      topicId: first.topicId,
      dueDay: first.dueDay,
      rusty: first.rusty,
      count: reviews.length,
    }
  }

  const path = pathOrder(catalog)
  const reading = path.find((id) => topics[id]?.state === 'reading')
  if (reading) return { kind: 'continue', topicId: reading }

  const fresh = path.find((id) => (topics[id]?.state ?? 'new') === 'new')
  return fresh ? { kind: 'start', topicId: fresh } : null
}

/**
 * A core topic is off the path when it isn't cleared and sits in a later
 * paper than the first uncleared core topic on the path. No penalty; the
 * reader only labels it.
 */
export function isOffPath(
  topics: GameState['topics'],
  topicId: TopicId,
  catalog: Catalog
): boolean {
  const topic = catalog.topics[topicId]
  if (!topic || topic.tier !== 'core' || isCleared(topics[topicId])) return false
  const frontier = pathOrder(catalog).find((id) => !isCleared(topics[id]))
  if (!frontier) return false
  const papers = catalog.paperPath
  return papers.indexOf(topic.paperId) > papers.indexOf(catalog.topics[frontier].paperId)
}
