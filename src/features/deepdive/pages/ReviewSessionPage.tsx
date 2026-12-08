import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ChevronDown, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants/routes.constant'
import { Spinner } from '@/components/ui/spinner'
import { QuizResults } from '@/features/deepdive/components/quiz/QuizResults'
import { QuizSession, type FinishedQuiz } from '@/features/deepdive/components/quiz/QuizSession'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import { gameDay } from '@/features/deepdive/game/day'
import { dueText } from '@/features/deepdive/game/describe'
import { dueReviews, nextReview, type DueReview } from '@/features/deepdive/game/selectors'
import type { GameState } from '@/features/deepdive/game/types'
import { useNow } from '@/features/deepdive/hooks/useNow'
import { useFocusOnMount } from '@/features/deepdive/hooks/useFocusOnMount'
import { useQuizBank } from '@/features/deepdive/hooks/useQuizBank'
import { hasBank } from '@/features/deepdive/quiz/banks'
import { hasSavedQuiz } from '@/features/deepdive/quiz/session'
import { useGame } from '@/features/deepdive/store/game.store'
import { cn } from '@/lib/utils'

const titleOf = (topicId: string) => CATALOG.topics[topicId]?.title ?? topicId

/** Due reviews split into those with a quiz and those still waiting for one. */
const reviewQueue = (topics: GameState['topics'], today: string) => {
  const due = dueReviews(topics, today, CATALOG, GAME_CONFIG)
  const ready = due.filter((review) => hasBank(review.topicId))
  // A review interrupted by a reload goes first, so it resumes straight away.
  ready.sort(
    (a, b) => Number(hasSavedQuiz(b.topicId, 'review')) - Number(hasSavedQuiz(a.topicId, 'review'))
  )
  return { ready, waiting: due.filter((review) => !hasBank(review.topicId)) }
}

/** `/review`: every due review back to back, then a summary (Game_Design §11). */
export function ReviewSessionPage() {
  const topics = useGame((game) => game.topics)
  const now = useNow()
  const today = gameDay(now)
  const live = useMemo(() => reviewQueue(topics, today), [topics, today])

  // The queue is fixed when the session starts: passing a review makes it no longer due.
  const [queue, setQueue] = useState<DueReview[] | null>(() =>
    live.ready.some((review) => hasSavedQuiz(review.topicId, 'review')) ? live.ready : null
  )
  const [position, setPosition] = useState(0)
  const [finished, setFinished] = useState<FinishedQuiz[]>([])
  const [skipped, setSkipped] = useState<string[]>([])

  if (queue === null) {
    return (
      <Page>
        <ReviewIntro
          ready={live.ready}
          waiting={live.waiting}
          today={today}
          topics={topics}
          onStart={() => setQueue(live.ready)}
        />
      </Page>
    )
  }

  if (position < queue.length) {
    const review = queue[position]
    return (
      <Page>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <StepHeading
            key={review.topicId}
            step={`Review ${position + 1} of ${queue.length}`}
            title={titleOf(review.topicId)}
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSkipped((list) => [...list, review.topicId])
              setPosition((value) => value + 1)
            }}
          >
            Skip for now
          </Button>
        </div>
        <ReviewStep
          key={review.topicId}
          topicId={review.topicId}
          onFinished={(result) => {
            setFinished((list) => [...list, result])
            setPosition((value) => value + 1)
            window.scrollTo({ top: 0 })
          }}
        />
      </Page>
    )
  }

  return (
    <Page>
      <ReviewSummary finished={finished} skipped={skipped} />
    </Page>
  )
}

/** Focused when it mounts, so each review is announced as it starts. */
function StepHeading({ step, title }: { step: string; title: string }) {
  const ref = useFocusOnMount<HTMLHeadingElement>()
  return (
    <div>
      <p className="text-sm text-muted-foreground">{step}</p>
      <h1 ref={ref} tabIndex={-1} className="text-lg font-semibold outline-none">
        {title}
      </h1>
    </div>
  )
}

function ReviewStep({
  topicId,
  onFinished,
}: {
  topicId: string
  onFinished: (finished: FinishedQuiz) => void
}) {
  const bank = useQuizBank(topicId)
  if (bank.status === 'loading') {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground" role="status">
        <Spinner /> Loading questions…
      </div>
    )
  }
  if (bank.status !== 'ready') {
    return (
      <div className="rounded-xl border bg-card p-6 text-sm" role="status">
        <p>The questions for this topic couldn't be loaded.</p>
        {bank.status === 'error' && (
          <Button className="mt-3" onClick={bank.retry}>
            Try again
          </Button>
        )}
      </div>
    )
  }
  return <QuizSession topicId={topicId} kind="review" bank={bank.bank} onFinished={onFinished} />
}

function ReviewIntro({
  ready,
  waiting,
  today,
  topics,
  onStart,
}: {
  ready: DueReview[]
  waiting: DueReview[]
  today: string
  topics: GameState['topics']
  onStart: () => void
}) {
  const next = useMemo(() => nextReview(topics, today, CATALOG), [topics, today])

  return (
    <section className="space-y-5 rounded-xl border bg-card p-6" aria-labelledby="reviews-title">
      <div>
        <h1 id="reviews-title" className="text-2xl font-semibold">
          {ready.length === 0
            ? 'No reviews due'
            : `${ready.length} review${ready.length === 1 ? '' : 's'} due`}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {ready.length === 0
            ? next
              ? `The next one is ${titleOf(next.topicId)}, ${dueText(next.dueDay, today)}.`
              : 'Clear a topic and its first review comes due the next day.'
            : `About ${ready.length * 2}–${ready.length * 4} minutes. Five questions each; pass with 4.`}
        </p>
      </div>

      {ready.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {ready.map((review) => (
            <li key={review.topicId} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="text-sm">{titleOf(review.topicId)}</span>
              <span
                className={cn(
                  'text-xs text-muted-foreground',
                  review.rusty && 'text-amber-700 dark:text-amber-300'
                )}
              >
                Stage {review.stage}
                {review.overdue > 0 && ` · due ${dueText(review.dueDay, today)}`}
                {review.rusty && ' · rusty'}
              </span>
            </li>
          ))}
        </ul>
      )}

      {waiting.length > 0 && (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">
            {waiting.length} more due topic{waiting.length === 1 ? ' has' : 's have'} no quiz yet
          </summary>
          <p className="mt-2">
            Their question banks are still being written. They stay due and will join the queue once
            their quiz exists.
          </p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            {waiting.map((review) => (
              <li key={review.topicId}>{titleOf(review.topicId)}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex flex-wrap gap-2">
        {ready.length > 0 ? (
          <Button onClick={onStart} autoFocus>
            Start reviews
          </Button>
        ) : (
          <Button asChild>
            <Link to={ROUTES.READER}>Go to the reader</Link>
          </Button>
        )}
      </div>
    </section>
  )
}

function ReviewSummary({ finished, skipped }: { finished: FinishedQuiz[]; skipped: string[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const passed = finished.filter((entry) => entry.outcome.passed).length
  const headingRef = useFocusOnMount<HTMLHeadingElement>()
  const earned = finished.reduce((sum, entry) => sum + entry.outcome.xp.earned, 0)

  return (
    <div className="space-y-6">
      <section className="rounded-xl border bg-card p-6" aria-labelledby="summary-title">
        <h1
          id="summary-title"
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-semibold outline-none"
        >
          Reviews done
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {finished.length === 0
            ? 'No reviews were taken.'
            : `${passed} of ${finished.length} passed.`}
          {skipped.length > 0 &&
            ` ${skipped.length} skipped; ${skipped.length === 1 ? 'it stays' : 'they stay'} due.`}
          {earned > 0 && ` +${earned.toLocaleString()} XP.`}
        </p>
      </section>

      <ul className="space-y-3">
        {finished.map((entry) => {
          const isOpen = open === entry.topicId
          return (
            <li key={entry.topicId} className="rounded-xl border bg-card">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : entry.topicId)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-3 px-4 py-3 text-left"
              >
                {entry.outcome.passed ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" aria-hidden />
                ) : (
                  <XCircle className="h-5 w-5 shrink-0 text-red-600" aria-hidden />
                )}
                <span className="flex-1">
                  <span className="block text-sm font-medium">{titleOf(entry.topicId)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {entry.outcome.correct} of {entry.outcome.total} ·{' '}
                    {[
                      ...entry.outcome.lines.map((line) => line.text),
                      ...(entry.outcome.xp.earned > 0 ? [`+${entry.outcome.xp.earned} XP.`] : []),
                    ].join(' ')}
                  </span>
                </span>
                <ChevronDown
                  className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')}
                  aria-hidden
                />
              </button>
              {isOpen && (
                <div className="border-t p-4">
                  <QuizResults
                    compact
                    topicId={entry.topicId}
                    topicTitle={titleOf(entry.topicId)}
                    items={entry.items}
                    answers={entry.answers}
                    results={entry.results}
                    outcome={entry.outcome}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <Button asChild>
        <Link to={ROUTES.READER}>Back to reading</Link>
      </Button>
    </div>
  )
}

function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-3xl space-y-6">{children}</div>
}
