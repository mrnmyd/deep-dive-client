import { Link } from 'react-router-dom'
import { ClipboardCheck, Dumbbell, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { dueText } from '@/features/deepdive/game/describe'
import type { TopicStatus } from '@/features/deepdive/game/selectors'
import { hasBank } from '@/features/deepdive/quiz/banks'
import { quizPath } from '@/features/deepdive/utils/links'

/**
 * The end-of-topic quiz buttons that replace v2's "Mark done"
 * (Game_Design §11): the clear quiz until the topic is cleared, its review
 * when due, and practice any time.
 */
export function TopicQuizActions({
  topicId,
  status,
  today,
}: {
  topicId: string
  status: TopicStatus
  today: string
}) {
  if (!hasBank(topicId)) {
    return (
      <p className="text-sm text-muted-foreground">
        No quiz for this topic yet. Its questions are still being written.
      </p>
    )
  }

  const cleared = status.state === 'cleared' || status.state === 'mastered'
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!cleared && (
        <Button asChild>
          <Link to={quizPath(topicId, 'clear')}>
            <ClipboardCheck /> Take the clear quiz
          </Link>
        </Button>
      )}
      {status.due && (
        <Button asChild>
          <Link to={quizPath(topicId, 'review')}>
            <RotateCcw /> Take the review
          </Link>
        </Button>
      )}
      <Button variant="outline" asChild>
        <Link to={quizPath(topicId, 'practice')}>
          <Dumbbell /> Practice
        </Link>
      </Button>
      {cleared && !status.due && status.dueDay && (
        <span className="text-sm text-muted-foreground">
          Next review {dueText(status.dueDay, today)}.
        </span>
      )}
    </div>
  )
}
