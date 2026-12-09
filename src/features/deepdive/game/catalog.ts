import { syllabus } from '@/features/deepdive/data/syllabus'
import { bankTopicIds } from '@/features/deepdive/quiz/banks'
import type { Catalog, CatalogTopic } from '@/features/deepdive/game/types'
import type { Paper } from '@/features/deepdive/types/deepdive.types'

/**
 * Syllabus facts the game rules need, built once from data/syllabus.ts.
 * `quizTopics` lists the topics with a question bank; left out, every topic
 * counts as having one (handy in tests).
 */
export const buildCatalog = (papers: Paper[], quizTopics?: ReadonlySet<string>): Catalog => {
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
          hasQuiz: quizTopics ? quizTopics.has(topic.id) : true,
          ...(topic.dsaTier ? { dsaTier: topic.dsaTier } : {}),
        }
      })
    )
  )
  return { topics, order, paperPath: sortedPapers.map((paper) => paper.id) }
}

export const CATALOG = buildCatalog(syllabus, new Set(bankTopicIds()))
