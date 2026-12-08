import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { QuizResults } from '@/features/deepdive/components/quiz/QuizResults'
import { QuizSession, type FinishedQuiz } from '@/features/deepdive/components/quiz/QuizSession'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import { emptyMastery } from '@/features/deepdive/game/srs'
import type { QuizKind } from '@/features/deepdive/game/types'
import { useNow } from '@/features/deepdive/hooks/useNow'
import { useQuizBank } from '@/features/deepdive/hooks/useQuizBank'
import { quizGate } from '@/features/deepdive/quiz/gate'
import { clearSavedQuiz, hasSavedQuiz } from '@/features/deepdive/quiz/session'
import { useGame } from '@/features/deepdive/store/game.store'
import { quizPath, readerPath } from '@/features/deepdive/utils/links'

const MODES: QuizKind[] = ['clear', 'practice', 'review']

const KIND_LABEL: Record<QuizKind, string> = {
  clear: 'Clear quiz',
  practice: 'Practice',
  review: 'Review',
}

/** `/quiz/:topicId?mode=clear|practice|review` (Technical_Design §8). */
export function QuizPage() {
  const { topicId = '' } = useParams()
  const [params] = useSearchParams()
  const raw = params.get('mode')
  const mode: QuizKind = MODES.includes(raw as QuizKind) ? (raw as QuizKind) : 'clear'
  return <QuizScreen key={`${topicId}:${mode}`} topicId={topicId} mode={mode} />
}

function QuizScreen({ topicId, mode }: { topicId: string; mode: QuizKind }) {
  const topic = CATALOG.topics[topicId]
  const bank = useQuizBank(topicId)
  const [running, setRunning] = useState(() => hasSavedQuiz(topicId, mode))
  const [finished, setFinished] = useState<FinishedQuiz | null>(null)
  const [round, setRound] = useState(0)

  if (!topic) {
    return (
      <Shell topicId={null}>
        <Notice title="No such topic" body={`There is no topic with the id "${topicId}".`} />
      </Shell>
    )
  }

  if (bank.status === 'loading') {
    return (
      <Shell topicId={topicId}>
        <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground" role="status">
          <Spinner /> Loading questions…
        </div>
      </Shell>
    )
  }
  if (bank.status === 'error') {
    return (
      <Shell topicId={topicId}>
        <Notice title="Couldn't load the questions" body="Check your connection and try again.">
          <Button onClick={bank.retry}>Try again</Button>
        </Notice>
      </Shell>
    )
  }
  if (bank.status === 'missing') {
    return (
      <Shell topicId={topicId}>
        <Notice
          title="No quiz for this topic yet"
          body="Its question bank hasn't been written. Keep reading; the quiz arrives in a later update."
        />
      </Shell>
    )
  }
  if (bank.status === 'invalid') {
    return (
      <Shell topicId={topicId}>
        <Notice
          title="The question bank for this topic has errors"
          body={`content/quizzes/${topicId}.yaml failed validation. Run npm test to see the details.`}
        >
          <ul className="max-h-48 list-disc space-y-1 overflow-y-auto pl-5 font-mono text-xs">
            {bank.errors.slice(0, 10).map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </Notice>
      </Shell>
    )
  }

  if (finished) {
    const again = () => {
      setFinished(null)
      setRunning(false)
      setRound((value) => value + 1)
    }
    return (
      <Shell topicId={topicId}>
        <QuizResults
          topicId={topicId}
          topicTitle={topic.title}
          items={finished.items}
          answers={finished.answers}
          results={finished.results}
          outcome={finished.outcome}
          actions={
            <>
              <Button asChild>
                <Link to={readerPath(topicId)}>Back to the topic</Link>
              </Button>
              {finished.outcome.kind === 'practice' ? (
                <Button variant="outline" onClick={again}>
                  Practice again
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <Link to={quizPath(topicId, 'practice')}>Practice</Link>
                </Button>
              )}
            </>
          }
        />
      </Shell>
    )
  }

  if (running) {
    return (
      <Shell topicId={topicId} title={`${KIND_LABEL[mode]}: ${topic.title}`} quit={mode}>
        <QuizSession
          key={round}
          topicId={topicId}
          kind={mode}
          bank={bank.bank}
          focusFirst
          onFinished={(result) => {
            setFinished(result)
            window.scrollTo({ top: 0 })
          }}
        />
      </Shell>
    )
  }

  return (
    <Shell topicId={topicId}>
      <QuizIntro
        topicId={topicId}
        title={topic.title}
        mode={mode}
        available={bank.bank.questions.length}
        onStart={() => setRunning(true)}
      />
    </Shell>
  )
}

function QuizIntro({
  topicId,
  title,
  mode,
  available,
  onStart,
}: {
  topicId: string
  title: string
  mode: QuizKind
  available: number
  onStart: () => void
}) {
  const mastery = useGame((game) => game.topics[topicId]) ?? emptyMastery()
  const now = useNow()
  const gate = quizGate(mode, mastery, now, GAME_CONFIG)
  const config = GAME_CONFIG.quiz[mode]
  const count = Math.min(config.size, available)
  const passMark = 'passMark' in config ? Math.ceil(count * config.passMark) : null

  if (!gate.open) {
    return (
      <Notice title={gate.title} body={gate.body}>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to={quizPath(topicId, 'practice')}>Practice instead</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to={readerPath(topicId)}>Back to the topic</Link>
          </Button>
        </div>
      </Notice>
    )
  }

  const about: Record<QuizKind, string> = {
    clear: 'Pass to clear the topic. Your first review is due the next day.',
    review: 'Pass to move the topic up a stage, so the next review is further away.',
    practice: 'For drilling only: no stage change and no XP.',
  }

  return (
    <section className="rounded-xl border bg-card p-6" aria-labelledby="quiz-intro">
      <p className="text-sm text-muted-foreground">{KIND_LABEL[mode]}</p>
      <h1 id="quiz-intro" className="mt-1 text-2xl font-semibold">
        {title}
      </h1>
      <ul className="mt-4 space-y-1 text-sm">
        <li>
          {count} questions{passMark !== null && `, pass with ${passMark} correct`}.
        </li>
        <li>No timer. Answers are shown after you submit the whole quiz.</li>
        <li>{about[mode]}</li>
      </ul>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button onClick={onStart} autoFocus>
          Start
        </Button>
        <Button variant="outline" asChild>
          <Link to={readerPath(topicId)}>Back to the topic</Link>
        </Button>
      </div>
    </section>
  )
}

function Shell({
  topicId,
  title,
  quit,
  children,
}: {
  topicId: string | null
  title?: string
  /** Show a Quit button that drops the saved quiz of this kind. */
  quit?: QuizKind
  children: ReactNode
}) {
  const navigate = useNavigate()
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        {topicId ? (
          <Link
            to={readerPath(topicId)}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Topic
          </Link>
        ) : (
          <span />
        )}
        {quit && topicId && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              clearSavedQuiz(topicId, quit)
              navigate(readerPath(topicId))
            }}
          >
            Quit quiz
          </Button>
        )}
      </div>
      {title && <h1 className="text-lg font-semibold">{title}</h1>}
      {children}
    </div>
  )
}

function Notice({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border bg-card p-6" role="status">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{body}</p>
      {children}
    </section>
  )
}
