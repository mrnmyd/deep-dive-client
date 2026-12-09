import { useEffect, useState } from 'react'
import { loadBank, type LoadResult } from '@/features/deepdive/quiz/load'

export type QuizBankState =
  | { status: 'loading' }
  | (Extract<LoadResult, { ok: true }> & { status: 'ready' })
  | { status: 'missing' }
  | { status: 'invalid'; errors: string[] }
  | { status: 'error'; retry: () => void }

type Settled = { topicId: string; attempt: number; result?: LoadResult; failed?: boolean }

/** Loads one topic's question bank on demand (Technical_Design §6.1). */
export function useQuizBank(topicId: string): QuizBankState {
  const [attempt, setAttempt] = useState(0)
  const [settled, setSettled] = useState<Settled | null>(null)

  useEffect(() => {
    let cancelled = false
    loadBank(topicId).then(
      (result) => {
        if (!cancelled) setSettled({ topicId, attempt, result })
      },
      () => {
        if (!cancelled) setSettled({ topicId, attempt, failed: true })
      }
    )
    return () => {
      cancelled = true
    }
  }, [topicId, attempt])

  if (!settled || settled.topicId !== topicId || settled.attempt !== attempt) {
    return { status: 'loading' }
  }
  if (settled.failed || !settled.result) {
    return { status: 'error', retry: () => setAttempt((value) => value + 1) }
  }
  const { result } = settled
  if (result.ok) return { status: 'ready', ok: true, bank: result.bank }
  return result.reason === 'missing'
    ? { status: 'missing' }
    : { status: 'invalid', errors: result.errors }
}
