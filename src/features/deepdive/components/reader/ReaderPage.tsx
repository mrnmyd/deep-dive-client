import { useCallback, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { effectsSummary } from '@/features/deepdive/game/describe'
import { ReaderTopBar } from '@/features/deepdive/components/reader/ReaderTopBar'
import { SyllabusTree } from '@/features/deepdive/components/reader/SyllabusTree'
import { TopicView } from '@/features/deepdive/components/reader/TopicView'
import { RightRail } from '@/features/deepdive/components/reader/RightRail'
import { useSettings } from '@/features/deepdive/hooks/useDeepDive'
import { useSessionTimer } from '@/features/deepdive/hooks/useSessionTimer'
import { useShortcuts } from '@/features/deepdive/hooks/useShortcuts'
import {
  findNeighbourTopic,
  findResumeTopicId,
  paperIdForTopic,
} from '@/features/deepdive/utils/progress'
import { gameDay } from '@/features/deepdive/game/day'
import { quizModeFor } from '@/features/deepdive/game/selectors'
import { isDue } from '@/features/deepdive/game/srs'
import { hasBank } from '@/features/deepdive/quiz/banks'
import { useGame, useGameStore } from '@/features/deepdive/store/game.store'
import { quizPath } from '@/features/deepdive/utils/links'
import { useShortcutStore, type ShortcutBinding } from '@/stores/shortcuts.store'

export function ReaderPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { settings, updateSetting } = useSettings()
  const navigate = useNavigate()
  const topics = useGame((game) => game.topics)
  const timer = useSessionTimer()
  const toggleNotes = useShortcutStore((state) => state.toggleNotes)
  const triggerNotesFocus = useShortcutStore((state) => state.triggerNotesFocus)

  const topicFromUrl = searchParams.get('topic') ?? undefined
  const resolvedTopicId = useMemo(() => {
    const isStarted = (topicId: string) => (topics[topicId]?.state ?? 'new') !== 'new'
    return findResumeTopicId(isStarted, topicFromUrl ?? settings.lastReadTopicId)
  }, [topicFromUrl, settings.lastReadTopicId, topics])

  useEffect(() => {
    if (!resolvedTopicId) return
    if (topicFromUrl !== resolvedTopicId) {
      setSearchParams({ topic: resolvedTopicId }, { replace: true })
    }
    if (settings.lastReadTopicId !== resolvedTopicId) {
      updateSetting('lastReadTopicId', resolvedTopicId)
    }
  }, [resolvedTopicId, topicFromUrl, setSearchParams, settings.lastReadTopicId, updateSetting])

  const onSelect = useCallback(
    (topicId: string) => {
      setSearchParams({ topic: topicId }, { replace: false })
      updateSetting('lastReadTopicId', topicId)
    },
    [setSearchParams, updateSetting]
  )

  const goNeighbour = useCallback(
    (direction: 1 | -1) => {
      if (!resolvedTopicId) return
      const next = findNeighbourTopic(resolvedTopicId, direction)
      if (next) onSelect(next.id)
    },
    [resolvedTopicId, onSelect]
  )

  const toggleTimer = useCallback(() => {
    if (!timer.session) {
      if (!resolvedTopicId) {
        toast.info('Open a topic first to start a session.')
        return
      }
      const paperId = paperIdForTopic(resolvedTopicId) ?? null
      const isReview = isDue(topics[resolvedTopicId], gameDay())
      timer.start(paperId, resolvedTopicId, isReview)
      toast.success('Session started')
      return
    }
    if (timer.status === 'running') {
      timer.pause()
      toast.info('Session paused')
    } else {
      timer.resume()
      toast.success('Session resumed')
    }
  }, [timer, resolvedTopicId, topics])

  const stopTimer = useCallback(() => {
    if (!timer.session) {
      toast.info('No active session.')
      return
    }
    const result = timer.stop()
    if (result) {
      toast.success(`Session saved — ${result.minutes} min`, {
        description: [`Logged to ${result.block} block.`, effectsSummary(result.effects)]
          .filter(Boolean)
          .join(' '),
      })
    } else {
      toast.info('Session discarded — no time logged')
    }
  }, [timer])

  const readerBindings: ShortcutBinding[] = useMemo(
    () => [
      { keys: 'j', description: 'Next topic', category: 'Reader', handler: () => goNeighbour(1) },
      {
        keys: 'k',
        description: 'Previous topic',
        category: 'Reader',
        handler: () => goNeighbour(-1),
      },
      {
        keys: 'q',
        description: 'Take the quiz for this topic',
        category: 'Reader',
        handler: () => {
          if (!resolvedTopicId) return
          if (!hasBank(resolvedTopicId)) {
            toast.info('No quiz for this topic yet.')
            return
          }
          const mastery = useGameStore.getState().game.topics[resolvedTopicId]
          navigate(quizPath(resolvedTopicId, quizModeFor(mastery, gameDay())))
        },
      },
      {
        keys: 'n',
        description: 'Toggle notes',
        category: 'Reader',
        handler: () => {
          toggleNotes()
          window.requestAnimationFrame(() => triggerNotesFocus())
        },
      },
      { keys: 't', description: 'Start / pause session', category: 'Reader', handler: toggleTimer },
      { keys: 's', description: 'Stop session', category: 'Reader', handler: stopTimer },
    ],
    [goNeighbour, resolvedTopicId, navigate, toggleNotes, triggerNotesFocus, toggleTimer, stopTimer]
  )

  useShortcuts('reader', readerBindings)

  const renderTreeDrawer = (close: () => void) => (
    <SyllabusTree
      currentTopicId={resolvedTopicId}
      onSelect={(id) => {
        onSelect(id)
        close()
      }}
    />
  )

  const renderRailDrawer = () => <RightRail topicId={resolvedTopicId} />

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <ReaderTopBar renderTreeDrawer={renderTreeDrawer} renderRailDrawer={renderRailDrawer} />
      <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-[280px_1fr] xl:grid-cols-[280px_1fr_320px]">
        <aside className="hidden overflow-y-auto border-r md:block">
          <SyllabusTree currentTopicId={resolvedTopicId} onSelect={onSelect} />
        </aside>
        <main className="overflow-hidden">
          <TopicView topicId={resolvedTopicId} onNavigate={onSelect} />
        </main>
        <aside className="hidden overflow-y-auto border-l xl:block">
          <RightRail topicId={resolvedTopicId} />
        </aside>
      </div>
    </div>
  )
}
