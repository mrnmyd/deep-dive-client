import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ChevronDown, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { MarkdownContent } from '@/features/deepdive/components/markdown-content'
import { StatusBadge } from '@/features/deepdive/components/ui-helpers'
import { allTopics, findNeighbourTopic } from '@/features/deepdive/utils/progress'
import { paperColorTokens } from '@/features/deepdive/utils/paper-color'
import { useTopicStudyGuide } from '@/features/deepdive/hooks/useTopicStudyGuide'
import { getModuleSupplement, loadTopicStudyGuide } from '@/features/deepdive/utils/study-content'
import { Spinner } from '@/components/ui/spinner'
import { MasteryIcon } from '@/features/deepdive/components/game/MasteryIcon'
import { TopicQuizActions } from '@/features/deepdive/components/reader/TopicQuizActions'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import { statusText } from '@/features/deepdive/game/describe'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { isOffPath } from '@/features/deepdive/game/recommend'
import { quizModeFor, topicStatus } from '@/features/deepdive/game/selectors'
import { useToday } from '@/features/deepdive/hooks/useNow'
import { hasBank } from '@/features/deepdive/quiz/banks'
import { dispatchGame, useGame, useGameStore } from '@/features/deepdive/store/game.store'
import { quizPath } from '@/features/deepdive/utils/links'
import { RelatedProblems } from '@/features/deepdive/components/reader/RelatedProblems'
import { cn } from '@/lib/utils'

/** Scrolled this far, the topic counts as read to the end. */
const READ_TO_END_SHARE = 0.9
const READING_TICK_MS = 15_000

export type TopicViewProps = {
  topicId: string | undefined
  onNavigate: (topicId: string) => void
}

export function TopicView({ topicId, onNavigate }: TopicViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const [showSuggestion, setShowSuggestion] = useState(false)
  const [suggestionDismissed, setSuggestionDismissed] = useState(false)
  const [trackedTopicId, setTrackedTopicId] = useState<string | undefined>(topicId)

  if (trackedTopicId !== topicId) {
    setTrackedTopicId(topicId)
    setShowSuggestion(false)
    setSuggestionDismissed(false)
  }

  const topic = useMemo(() => allTopics.find((entry) => entry.id === topicId), [topicId])
  const paper = useMemo(() => syllabus.find((item) => item.id === topic?.paperId), [topic])
  const module = useMemo(
    () => paper?.modules.find((item) => item.id === topic?.moduleId),
    [paper, topic]
  )

  const mastery = useGame((game) => (topic ? game.topics[topic.id] : undefined))
  const offPath = useGame((game) => (topic ? isOffPath(game.topics, topic.id, CATALOG) : false))
  const today = useToday()
  const status = topicStatus(mastery, today, GAME_CONFIG)
  const quizMode = quizModeFor(mastery, today)
  const tokens = paper ? paperColorTokens[paper.color] : null
  const guide = useTopicStudyGuide(topic?.id)
  const supplement = useMemo(() => (module ? getModuleSupplement(module.id) : null), [module])
  const previous = useMemo(() => (topic ? findNeighbourTopic(topic.id, -1) : undefined), [topic])
  const next = useMemo(() => (topic ? findNeighbourTopic(topic.id, +1) : undefined), [topic])
  const [supplementOpen, setSupplementOpen] = useState(false)

  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0 })
  }, [topicId])

  // A link to one section (`#slug`, e.g. from quiz results) scrolls there once the page is in.
  const { hash } = useLocation()
  useEffect(() => {
    if (guide.status !== 'ready' || !hash) return
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [guide.status, hash, topicId])

  // Fetch the next guide in the background once this one is showing.
  useEffect(() => {
    if (guide.status === 'ready' && next) void loadTopicStudyGuide(next.id).catch(() => {})
  }, [guide.status, next])

  // Reading (Game_Design §3): past 25% of the page, or 3 minutes on it with the tab visible.
  useEffect(() => {
    const node = scrollContainerRef.current
    if (!node || !topic) return
    const topicId = topic.id
    const stored = () => useGameStore.getState().game.topics[topicId]
    const markReading = () => {
      if ((stored()?.state ?? 'new') === 'new') dispatchGame({ type: 'TOPIC_READING', topicId })
    }

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = node
      const total = scrollHeight - clientHeight
      if (total <= 0) return
      const ratio = scrollTop / total
      if (ratio >= GAME_CONFIG.reading.scrollShare) markReading()
      if (ratio >= READ_TO_END_SHARE) {
        if (!stored()?.readToEnd) dispatchGame({ type: 'TOPIC_READ_TO_END', topicId })
        setShowSuggestion(true)
      }
    }

    let visibleMs = 0
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      visibleMs += READING_TICK_MS
      if (visibleMs >= GAME_CONFIG.reading.minutes * 60_000) {
        markReading()
        window.clearInterval(timer)
      }
    }, READING_TICK_MS)

    node.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      node.removeEventListener('scroll', handleScroll)
      window.clearInterval(timer)
    }
  }, [topic])

  if (!topic || !paper || !module || !tokens) {
    return <EmptyState />
  }

  const quizReady = hasBank(topic.id)
  // At the end of the page, offer the quiz that counts: the clear quiz or a due review.
  const suggestQuiz = showSuggestion && !suggestionDismissed && quizReady && quizMode !== 'practice'

  const dismissSuggestion = () => {
    setShowSuggestion(false)
    setSuggestionDismissed(true)
  }

  return (
    <div ref={scrollContainerRef} className="relative h-full overflow-y-auto">
      <article className="mx-auto max-w-[72ch] px-6 pb-32 pt-6 md:px-10">
        <header
          className={cn(
            'sticky top-0 z-10 -mx-6 mb-6 flex flex-wrap items-start justify-between gap-3 border-b bg-background/95 px-6 py-4 backdrop-blur md:-mx-10 md:px-10'
          )}
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              <span
                className={cn('mr-2 inline-block h-2 w-2 rounded-full', tokens.bar)}
                aria-hidden
              />
              {paper.title} · {module.title}
            </p>
            <h1
              className={cn(
                'mt-1 text-2xl font-semibold tracking-tight',
                topic.priority === 'high' && 'text-foreground'
              )}
            >
              {topic.title}
            </h1>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {topic.tier === 'optional' && <StatusBadge label="Optional" tone="purple" />}
            {offPath && <StatusBadge label="Off path" tone="gray" />}
            <StatusBadge
              label={topic.priority}
              tone={
                topic.priority === 'high' ? 'red' : topic.priority === 'medium' ? 'amber' : 'gray'
              }
            />
            <span className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium">
              <MasteryIcon status={status} className="[&_svg]:h-3.5 [&_svg]:w-3.5" />
              <span aria-hidden>{statusText(status)}</span>
            </span>
          </div>
        </header>

        {guide.status === 'ready' && <MarkdownContent content={guide.markdown} />}
        {guide.status === 'loading' && (
          <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
            <Spinner />
            Loading study guide…
          </div>
        )}
        {guide.status === 'error' && (
          <div role="alert" className="rounded-md border border-destructive/40 p-4 text-sm">
            <p className="font-medium">This study guide could not be loaded.</p>
            <p className="mt-1 text-muted-foreground">
              Check the connection and try again. If the app was just updated, reload the page.
            </p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={guide.retry}>
                Try again
              </Button>
              <Button size="sm" variant="ghost" onClick={() => window.location.reload()}>
                Reload page
              </Button>
            </div>
          </div>
        )}

        {supplement && (
          <section className="mt-10 rounded-lg border bg-muted/30">
            <button
              type="button"
              onClick={() => setSupplementOpen((open) => !open)}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium"
              aria-expanded={supplementOpen}
            >
              <span>Module-wide notes — {module.title}</span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 transition-transform duration-200 motion-reduce:transition-none',
                  supplementOpen && 'rotate-180'
                )}
                aria-hidden
              />
            </button>
            <div
              className={cn(
                'grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none',
                supplementOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
              )}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="border-t px-4 py-4">
                  <MarkdownContent content={supplement} />
                </div>
              </div>
            </div>
          </section>
        )}

        <RelatedProblems topicId={topic.id} variant="inline" />

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t pt-6">
          <TopicQuizActions topicId={topic.id} status={status} today={today} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              disabled={!previous}
              onClick={() => previous && onNavigate(previous.id)}
            >
              <ArrowLeft className="h-4 w-4" />
              {previous ? previous.title : 'Start of syllabus'}
            </Button>
            <Button variant="ghost" disabled={!next} onClick={() => next && onNavigate(next.id)}>
              {next ? next.title : 'End of syllabus'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </footer>
      </article>

      {suggestQuiz && (
        <div className="pointer-events-none sticky bottom-4 flex justify-center px-4">
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg border bg-popover px-4 py-2 shadow-lg">
            <span className="text-sm">
              {quizMode === 'review' ? 'Its review is due.' : 'Finished reading?'}
            </span>
            <Button size="sm" asChild>
              <Link to={quizPath(topic.id, quizMode)}>
                {quizMode === 'review' ? 'Take the review' : 'Take the clear quiz'}
              </Link>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={dismissSuggestion}
              aria-label="Dismiss suggestion"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex h-full items-center justify-center p-10 text-center">
      <div className="max-w-md space-y-2">
        <h2 className="text-lg font-semibold">Pick a topic</h2>
        <p className="text-sm text-muted-foreground">
          Choose any topic from the syllabus on the left to start reading. Your last position is
          restored automatically when you return.
        </p>
      </div>
    </div>
  )
}
