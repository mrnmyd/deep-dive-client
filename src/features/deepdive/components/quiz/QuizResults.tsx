import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, CheckCircle2, Sparkles, XCircle } from 'lucide-react'
import { FlagButton } from '@/features/deepdive/components/quiz/FlagButton'
import { QuizCode, QuizText } from '@/features/deepdive/components/quiz/QuizText'
import { useFocusOnMount } from '@/features/deepdive/hooks/useFocusOnMount'
import { useTopicStudyGuide } from '@/features/deepdive/hooks/useTopicStudyGuide'
import { ProgressBar } from '@/features/deepdive/components/ui-helpers'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import type { OutcomeLine, XpBreakdown } from '@/features/deepdive/game/describe'
import { levelProgress } from '@/features/deepdive/game/xp'
import type { QuestionResult, QuizKind } from '@/features/deepdive/game/types'
import { describeAnswer, describeCorrect, type AnswerText } from '@/features/deepdive/quiz/answer'
import type { Answer } from '@/features/deepdive/quiz/score'
import type { QuizItem } from '@/features/deepdive/quiz/select'
import { pageHeadings } from '@/features/deepdive/utils/headings'
import { readerPath } from '@/features/deepdive/utils/links'
import { cn } from '@/lib/utils'

export type QuizOutcome = {
  /** What the learner asked for. */
  requested: QuizKind
  /** What it counted as (a clear that wasn't open counts as practice). */
  kind: QuizKind
  passed: boolean
  correct: number
  total: number
  /** Everything but XP, which `xp` carries. */
  lines: OutcomeLine[]
  /** XP earned by this quiz, and the total right after it. */
  xp: XpBreakdown & { total: number }
}

type Props = {
  topicId: string
  topicTitle: string
  items: QuizItem[]
  answers: Record<string, Answer>
  results: QuestionResult[]
  outcome: QuizOutcome
  /** Buttons under the summary (try again, back to reading…). */
  actions?: ReactNode
  /** Smaller heading, for one topic among several in a review session. */
  compact?: boolean
}

/** Heading slug → heading text for a topic page, once the page has loaded. */
const useSectionTitles = (topicId: string) => {
  const guide = useTopicStudyGuide(topicId)
  return useMemo(() => {
    if (guide.status !== 'ready') return new Map<string, string>()
    return new Map(pageHeadings(guide.markdown).map((heading) => [heading.slug, heading.text]))
  }, [guide])
}

const humanise = (slug: string) => {
  const words = slug.replace(/-+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const verdict = ({ requested, kind, passed, correct, total }: QuizOutcome): string => {
  const prefix = requested !== kind ? 'Counted as practice. ' : ''
  if (kind === 'practice') return `${prefix}Practice only: no stage change.`
  if (kind === 'clear') {
    return passed ? 'Passed. Topic cleared.' : `Not yet: ${correct} of ${total}, you need 80%.`
  }
  return passed ? 'Review passed.' : `Review missed: ${correct} of ${total}, you need 80%.`
}

export function QuizResults({
  topicId,
  topicTitle,
  items,
  answers,
  results,
  outcome,
  actions,
  compact = false,
}: Props) {
  const titles = useSectionTitles(topicId)
  const sectionTitle = (slug: string) => titles.get(slug) ?? humanise(slug)
  const correctById = new Map(results.map((result) => [result.questionId, result.correct]))
  const missedSections = [
    ...new Set(
      items
        .filter(({ question }) => !correctById.get(question.id))
        .map(({ question }) => question.source)
    ),
  ]
  const Heading = compact ? 'h2' : 'h1'
  // The submit button is gone, so focus the score (an expanded review result is left alone).
  const headingRef = useFocusOnMount<HTMLHeadingElement>(!compact)

  return (
    <div className="space-y-6">
      <section
        aria-labelledby={`summary-${topicId}`}
        className={cn(
          'rounded-xl border p-5 sm:p-6',
          outcome.passed && outcome.kind !== 'practice'
            ? 'border-green-300 bg-green-50/60 dark:border-green-900 dark:bg-green-950/30'
            : 'bg-card'
        )}
      >
        <p className="text-sm text-muted-foreground">{topicTitle}</p>
        <Heading
          id={`summary-${topicId}`}
          ref={headingRef}
          tabIndex={-1}
          className={cn('mt-1 font-semibold outline-none', compact ? 'text-xl' : 'text-2xl')}
        >
          {outcome.correct} of {outcome.total} correct
        </Heading>
        <p className="mt-1 text-sm">{verdict(outcome)}</p>
        {outcome.lines.length > 0 && (
          <ul className="mt-4 space-y-1.5" aria-label="What changed">
            {outcome.lines.map((line, position) => (
              <li
                key={position}
                className={cn(
                  'flex items-center gap-2 text-sm',
                  line.tone === 'celebrate' && 'font-medium',
                  line.tone === 'warn' && 'text-amber-800 dark:text-amber-200'
                )}
              >
                {line.tone === 'celebrate' && (
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
                )}
                {line.text}
              </li>
            ))}
          </ul>
        )}
        {outcome.xp.earned > 0 && <XpPanel xp={outcome.xp} />}
        {!outcome.passed && missedSections.length > 0 && (
          <div className="mt-4">
            <p className="text-sm font-medium">Sections to re-read</p>
            <ul className="mt-1 space-y-1">
              {missedSections.map((slug) => (
                <li key={slug}>
                  <Link
                    to={readerPath(topicId, slug)}
                    className="text-sm text-primary underline underline-offset-2"
                  >
                    {sectionTitle(slug)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {actions && <div className="mt-5 flex flex-wrap gap-2">{actions}</div>}
      </section>

      <ol className="space-y-4" aria-label="Questions and answers">
        {items.map(({ question }, position) => {
          const correct = correctById.get(question.id) ?? false
          return (
            <li key={question.id} className="rounded-xl border bg-card p-5">
              <div className="flex items-start gap-3">
                {correct ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" aria-hidden />
                ) : (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
                )}
                <div className="min-w-0 flex-1 space-y-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Question {position + 1} · {correct ? 'Correct' : 'Wrong'}
                  </p>
                  <QuizText text={question.prompt} />
                  {question.code && (
                    <QuizCode lang={question.code.lang} text={question.code.text} />
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <AnswerBlock
                      text={describeAnswer(question, answers[question.id])}
                      tone={correct ? 'right' : 'wrong'}
                    />
                    {!correct && <AnswerBlock text={describeCorrect(question)} tone="right" />}
                  </div>
                  <QuizText text={question.explanation} className="text-sm text-muted-foreground" />
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Link
                      to={readerPath(topicId, question.source)}
                      className="inline-flex items-center gap-1.5 text-sm text-primary underline-offset-2 hover:underline"
                    >
                      <BookOpen className="h-4 w-4" aria-hidden />
                      Read this section: {sectionTitle(question.source)}
                    </Link>
                    <FlagButton topicId={topicId} questionId={question.id} />
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function AnswerBlock({ text, tone }: { text: AnswerText; tone: 'right' | 'wrong' }) {
  const List = text.ordered ? 'ol' : 'ul'
  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2 text-sm',
        tone === 'right'
          ? 'border-green-200 bg-green-50/50 dark:border-green-900 dark:bg-green-950/20'
          : 'border-red-200 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20'
      )}
    >
      <p className="text-xs font-medium text-muted-foreground">{text.label}</p>
      {text.lines.length === 0 ? (
        <p className="mt-1 italic text-muted-foreground">No answer</p>
      ) : (
        <List className={cn('mt-1 space-y-0.5', text.ordered && 'list-decimal pl-5')}>
          {text.lines.map((line, position) => (
            <li key={position}>
              <QuizText text={line} inline />
            </li>
          ))}
        </List>
      )}
    </div>
  )
}

/** XP earned, what for, and how far into the level it leaves you. */
function XpPanel({ xp }: { xp: QuizOutcome['xp'] }) {
  const { level, into, span, toNext } = levelProgress(xp.total, GAME_CONFIG)
  return (
    <div className="mt-4 rounded-lg border bg-background/60 p-4">
      <p className="text-lg font-semibold tabular-nums">+{xp.earned.toLocaleString()} XP</p>
      {xp.items.length > 1 && (
        <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground" aria-label="XP earned">
          {xp.items.map((item, position) => (
            <li key={position} className="tabular-nums">
              +{item.amount} · {item.label}
            </li>
          ))}
        </ul>
      )}
      {xp.items.length === 1 && (
        <p className="text-sm text-muted-foreground">{xp.items[0].label}</p>
      )}
      <div className="mt-3 space-y-1">
        <ProgressBar
          value={(into / span) * 100}
          label={`Level ${level} progress`}
          valueText={`${toNext.toLocaleString()} XP to level ${level + 1}`}
        />
        <p className="text-xs text-muted-foreground tabular-nums">
          Level {level} · {toNext.toLocaleString()} XP to level {level + 1}
        </p>
      </div>
    </div>
  )
}
