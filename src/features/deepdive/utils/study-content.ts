import { syllabus } from '@/features/deepdive/data/syllabus'
import type { Module, Paper } from '@/features/deepdive/types/deepdive.types'

// Topic guides are about 1 MB of markdown, so each one is its own chunk,
// fetched when the topic opens. Module supplements are small and stay eager.
const topicGuideLoaders = import.meta.glob<string>('../content/topics/*.md', {
  query: '?raw',
  import: 'default',
})

const moduleSupplements = import.meta.glob<string>('../content/supplements/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

export type ModuleWithContext = Module & {
  paper: Paper
}

export const getAllModules = (): ModuleWithContext[] =>
  syllabus.flatMap((paper) => paper.modules.map((module) => ({ ...module, paper })))

const MISSING_GUIDE =
  '# Study guide missing\n\nCreate this topic guide as a markdown file in `src/features/deepdive/content/topics`.'

const loadedGuides = new Map<string, string>()
const pendingGuides = new Map<string, Promise<string>>()

/** The guide if it has already been fetched, so a revisit renders at once. */
export const getLoadedTopicStudyGuide = (topicId: string): string | undefined =>
  loadedGuides.get(topicId)

/** Fetch a topic guide once; later calls share the same result. */
export const loadTopicStudyGuide = (topicId: string): Promise<string> => {
  const loaded = loadedGuides.get(topicId)
  if (loaded !== undefined) return Promise.resolve(loaded)
  const pending = pendingGuides.get(topicId)
  if (pending) return pending

  const loader = topicGuideLoaders[`../content/topics/${topicId}.md`]
  if (!loader) {
    loadedGuides.set(topicId, MISSING_GUIDE)
    return Promise.resolve(MISSING_GUIDE)
  }

  const request = loader().then(
    (markdown) => {
      loadedGuides.set(topicId, markdown)
      pendingGuides.delete(topicId)
      return markdown
    },
    (error: unknown) => {
      pendingGuides.delete(topicId)
      throw error
    }
  )
  pendingGuides.set(topicId, request)
  return request
}

export const getModuleSupplement = (moduleId: string): string | null =>
  moduleSupplements[`../content/supplements/${moduleId}.md`] ?? null

export const hasModuleSupplement = (moduleId: string): boolean =>
  Boolean(moduleSupplements[`../content/supplements/${moduleId}.md`])
