import { parseBank } from '@/features/deepdive/quiz/bank'
import { loadBankText } from '@/features/deepdive/quiz/banks'
import type { QuizBank } from '@/features/deepdive/quiz/schema'

export type LoadResult =
  | { ok: true; bank: QuizBank }
  | { ok: false; reason: 'missing' }
  | { ok: false; reason: 'invalid'; errors: string[] }

const cache = new Map<string, Promise<LoadResult>>()

/** Fetch, parse and validate one bank; the result is cached per topic. */
export const loadBank = (topicId: string): Promise<LoadResult> => {
  const cached = cache.get(topicId)
  if (cached) return cached
  const request = loadBankText(topicId).then((text): LoadResult => {
    if (text === null) return { ok: false, reason: 'missing' }
    const parsed = parseBank(text)
    return parsed.ok ? parsed : { ok: false, reason: 'invalid', errors: parsed.errors }
  })
  // A failed fetch (offline, new deploy) can be retried.
  request.catch(() => cache.delete(topicId))
  cache.set(topicId, request)
  return request
}
