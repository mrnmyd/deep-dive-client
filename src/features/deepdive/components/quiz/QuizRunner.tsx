import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { QuestionCard } from '@/features/deepdive/components/quiz/QuestionCard'
import { ProgressBar } from '@/features/deepdive/components/ui-helpers'
import { useShortcuts } from '@/features/deepdive/hooks/useShortcuts'
import { pickChoice } from '@/features/deepdive/quiz/answer'
import { isAnswered, type Answer } from '@/features/deepdive/quiz/score'
import type { QuizItem } from '@/features/deepdive/quiz/select'
import type { ShortcutBinding } from '@/stores/shortcuts.store'
import { cn } from '@/lib/utils'

type Props = {
  items: QuizItem[]
  answers: Record<string, Answer>
  index: number
  onAnswer: (questionId: string, answer: Answer) => void
  onIndex: (index: number) => void
  onSubmit: () => void
  /** Focus the first question too, when the quiz replaces a Start button. */
  focusFirst?: boolean
}

/**
 * Runs a quiz one question per screen (Game_Design §4.3). No answers are
 * shown until the whole quiz is submitted.
 */
export function QuizRunner({
  items,
  answers,
  index,
  onAnswer,
  onIndex,
  onSubmit,
  focusFirst = false,
}: Props) {
  const item = items[index]
  const total = items.length
  const isLast = index === total - 1
  const unanswered = items.filter(({ question }) => !isAnswered(answers[question.id])).length
  const [confirming, setConfirming] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)

  // Move focus to the new question so screen readers announce it.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      if (!focusFirst) return
    }
    headingRef.current?.focus()
  }, [index, focusFirst])

  const goTo = (next: number) => {
    setConfirming(false)
    onIndex(Math.min(total - 1, Math.max(0, next)))
  }

  const submit = () => {
    if (unanswered > 0 && !confirming) {
      setConfirming(true)
      return
    }
    onSubmit()
  }

  const bindings: ShortcutBinding[] = useMemo(
    () => [
      ...[1, 2, 3, 4, 5].map((key) => ({
        keys: String(key),
        description: `Pick answer ${key}`,
        category: 'Quiz',
        handler: () => {
          const next = pickChoice(item, answers[item.question.id], key - 1)
          if (next) onAnswer(item.question.id, next)
        },
      })),
      {
        keys: 'ArrowRight',
        description: 'Next question',
        category: 'Quiz',
        handler: () => {
          setConfirming(false)
          onIndex(Math.min(total - 1, index + 1))
        },
      },
      {
        keys: 'ArrowLeft',
        description: 'Previous question',
        category: 'Quiz',
        handler: () => {
          setConfirming(false)
          onIndex(Math.max(0, index - 1))
        },
      },
    ],
    [item, answers, onAnswer, onIndex, index, total]
  )
  useShortcuts('quiz', bindings)

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <ProgressBar
          value={((index + 1) / total) * 100}
          label="Quiz progress"
          valueText={`Question ${index + 1} of ${total}, ${total - unanswered} answered`}
        />
        <nav aria-label="Questions" className="flex flex-wrap gap-1.5">
          {items.map(({ question }, position) => {
            const done = isAnswered(answers[question.id])
            return (
              <button
                key={question.id}
                type="button"
                onClick={() => goTo(position)}
                aria-label={`Question ${position + 1}${done ? ', answered' : ''}`}
                aria-current={position === index ? 'step' : undefined}
                className={cn(
                  'h-7 w-7 rounded-md border text-xs font-medium tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  done ? 'bg-muted text-foreground' : 'text-muted-foreground',
                  position === index && 'border-primary ring-1 ring-primary'
                )}
              >
                {position + 1}
              </button>
            )
          })}
        </nav>
      </div>

      <div className="rounded-xl border bg-card p-5 sm:p-6">
        <QuestionCard
          key={item.question.id}
          item={item}
          answer={answers[item.question.id]}
          number={index + 1}
          total={total}
          onChange={(answer) => {
            setConfirming(false)
            onAnswer(item.question.id, answer)
          }}
          onEnter={() => (isLast ? submit() : goTo(index + 1))}
          headingRef={headingRef}
        />
      </div>

      {confirming && (
        <p
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
        >
          {unanswered === 1 ? '1 question is' : `${unanswered} questions are`} unanswered and will
          count as wrong. Submit anyway?
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <Button variant="outline" onClick={() => goTo(index - 1)} disabled={index === 0}>
          <ArrowLeft /> Back
        </Button>
        <div className="flex gap-2">
          {!isLast && (
            <Button variant="outline" onClick={submit}>
              {confirming ? 'Submit anyway' : 'Submit quiz'}
            </Button>
          )}
          {isLast ? (
            <Button onClick={submit}>{confirming ? 'Submit anyway' : 'Submit quiz'}</Button>
          ) : (
            <Button onClick={() => goTo(index + 1)}>
              Next <ArrowRight />
            </Button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Keys: <kbd>1</kbd>–<kbd>5</kbd> pick an answer, <kbd>←</kbd> <kbd>→</kbd> move between
        questions.
      </p>
    </div>
  )
}
