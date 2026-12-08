import { syllabus } from '@/features/deepdive/data/syllabus'
import type { Catalog, CatalogTopic } from '@/features/deepdive/game/types'
import type { Paper } from '@/features/deepdive/types/deepdive.types'

/** Syllabus facts the game rules need, built once from data/syllabus.ts. */
export const buildCatalog = (papers: Paper[]): Catalog => {
  const topics: Record<string, CatalogTopic> = {}
  const order: string[] = []
  const sortedPapers = [...papers].sort((a, b) => a.priority - b.priority)
  sortedPapers.forEach((paper) =>
    paper.modules.forEach((module) =>
      module.topics.forEach((topic) => {
        order.push(topic.id)
        topics[topic.id] = {
          id: topic.id,
          title: topic.title,
          paperId: paper.id,
          moduleId: module.id,
          tier: topic.tier,
          priority: topic.priority,
          estimatedHours: topic.estimatedHours,
          ...(topic.dsaTier ? { dsaTier: topic.dsaTier } : {}),
        }
      })
    )
  )
  return { topics, order, paperPath: sortedPapers.map((paper) => paper.id) }
}

export const CATALOG = buildCatalog(syllabus)
