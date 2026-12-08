import { useEffect, useState } from 'react'
import {
  getLoadedTopicStudyGuide,
  loadTopicStudyGuide,
} from '@/features/deepdive/utils/study-content'

type Result = { topicId: string; attempt: number; markdown?: string; failed?: boolean }

export type TopicStudyGuide =
  | { status: 'loading' }
  | { status: 'ready'; markdown: string }
  | { status: 'error'; retry: () => void }

/** Loads a topic's guide on demand. A guide already fetched is returned at once. */
export function useTopicStudyGuide(topicId: string | undefined): TopicStudyGuide {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const cached = topicId ? getLoadedTopicStudyGuide(topicId) : undefined

  useEffect(() => {
    if (!topicId || cached !== undefined) return
    let cancelled = false
    loadTopicStudyGuide(topicId).then(
      (markdown) => {
        if (!cancelled) setResult({ topicId, attempt, markdown })
      },
      () => {
        if (!cancelled) setResult({ topicId, attempt, failed: true })
      }
    )
    return () => {
      cancelled = true
    }
  }, [topicId, cached, attempt])

  if (cached !== undefined) return { status: 'ready', markdown: cached }
  const current = result && result.topicId === topicId && result.attempt === attempt
  if (current && result.markdown !== undefined) {
    return { status: 'ready', markdown: result.markdown }
  }
  if (current && result.failed) {
    return { status: 'error', retry: () => setAttempt((value) => value + 1) }
  }
  return { status: 'loading' }
}
