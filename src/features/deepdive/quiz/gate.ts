import { format } from 'date-fns'
import type { GameConfig } from '@/features/deepdive/game/config'
import { gameDay } from '@/features/deepdive/game/day'
import { dueText } from '@/features/deepdive/game/describe'
import { canTakeClear } from '@/features/deepdive/game/reducer'
import { isCleared, isDue } from '@/features/deepdive/game/srs'
import type { QuizKind, TopicMastery } from '@/features/deepdive/game/types'

export type QuizGate =
  | { open: true }
  | {
      open: false
      reason: 'already-cleared' | 'cooldown' | 'not-cleared' | 'not-due'
      title: string
      body: string
    }

/**
 * Whether a quiz of this kind can count right now, and if not, what to tell
 * the learner (Technical_Design §8: clear mode refuses with a message).
 * Practice is always open.
 */
export function quizGate(
  kind: QuizKind,
  mastery: TopicMastery,
  now: number,
  config: GameConfig
): QuizGate {
  const today = gameDay(now)
  if (kind === 'clear') {
    const check = canTakeClear(mastery, now, config)
    if (check.ok) return { open: true }
    if (check.reason === 'already-cleared') {
      return {
        open: false,
        reason: 'already-cleared',
        title: 'You have already cleared this topic',
        body: `Its next review is due ${dueText(mastery.dueDay ?? today, today)}. Practice is open any time.`,
      }
    }
    const minutes = Math.max(1, Math.ceil((check.opensAt - now) / 60_000))
    return {
      open: false,
      reason: 'cooldown',
      title: `The next clear attempt opens at ${format(check.opensAt, 'HH:mm')}`,
      body: `That's in ${minutes} minute${minutes === 1 ? '' : 's'}: time to re-read the sections you missed. Practice is open meanwhile.`,
    }
  }
  if (kind === 'review') {
    if (!isCleared(mastery)) {
      return {
        open: false,
        reason: 'not-cleared',
        title: 'This topic has no reviews yet',
        body: 'Reviews start the day after you pass the clear quiz.',
      }
    }
    if (!isDue(mastery, today)) {
      return {
        open: false,
        reason: 'not-due',
        title: 'This review is not due yet',
        body: `It's due ${dueText(mastery.dueDay ?? today, today)}. Reviews can't be taken early, but practice is open any time.`,
      }
    }
  }
  return { open: true }
}
