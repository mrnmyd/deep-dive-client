import { useMemo } from 'react'
import { problems } from '@/features/deepdive/data/problems'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { useLocalStorage } from '@/features/deepdive/hooks/useLocalStorage'
import type {
  ActiveSession,
  DailyLogMap,
  ProblemProgressMap,
  ProblemStatus,
  Settings,
  StudyBlockId,
  TopicNotesMap,
  TopicProgressMap,
  TopicStatus,
} from '@/features/deepdive/types/deepdive.types'
import {
  calculateStreaks,
  getPaperCompletion,
  getPatternStats,
  getProblemStatus,
  getTopicStatus,
  problemStatusOrder,
  topicStatusOrder,
} from '@/features/deepdive/utils/progress'
import { defaultSettings, emptyDailyLog, STORAGE_KEYS } from '@/features/deepdive/utils/storage'
import { gameDay } from '@/features/deepdive/game/day'
import {
  addBlockMinutes,
  addProblem,
  addTopic,
  changeDay,
  setBlockDone,
  type DailyLogChange,
} from '@/features/deepdive/utils/daily-log'

export function useSettings() {
  const [settings, setSettings] = useLocalStorage<Settings>(STORAGE_KEYS.settings, defaultSettings)

  return {
    settings,
    updateSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => {
      setSettings((previous) => ({ ...previous, [key]: value }))
    },
    updateSettings: (value: Partial<Settings>) =>
      setSettings((previous) => ({ ...previous, ...value })),
  }
}

export function useTopicProgress() {
  const [progress, setProgress] = useLocalStorage<TopicProgressMap>(STORAGE_KEYS.topicProgress, {})

  const updateTopic = (topicId: string, status: TopicStatus) => {
    setProgress((previous) => ({
      ...previous,
      [topicId]: {
        status,
        lastUpdated: new Date().toISOString(),
        timeSpentMins: previous[topicId]?.timeSpentMins ?? 0,
      },
    }))
  }

  const cycleTopicStatus = (topicId: string) => {
    const current = getTopicStatus(progress, topicId)
    const next = topicStatusOrder[(topicStatusOrder.indexOf(current) + 1) % topicStatusOrder.length]
    updateTopic(topicId, next)
  }

  return {
    progress,
    updateTopic,
    cycleTopicStatus,
    getTopicStatus: (topicId: string) => getTopicStatus(progress, topicId),
    getPaperCompletion: (paperId: string) => getPaperCompletion(progress, paperId),
  }
}

export function useProblemTracker() {
  const [progress, setProgress] = useLocalStorage<ProblemProgressMap>(
    STORAGE_KEYS.problemStatus,
    {}
  )

  const updateProblem = (problemId: string, status: ProblemStatus) => {
    setProgress((previous) => {
      const existing = previous[problemId] ?? {
        status: 'unsolved' as ProblemStatus,
        solveCount: 0,
        lastSolved: null,
        insight: '',
      }
      const solvedNow = status === 'solved' && existing.status !== 'solved'

      return {
        ...previous,
        [problemId]: {
          ...existing,
          status,
          solveCount: solvedNow ? existing.solveCount + 1 : existing.solveCount,
          lastSolved: solvedNow ? new Date().toISOString() : existing.lastSolved,
        },
      }
    })
  }

  const cycleProblemStatus = (problemId: string) => {
    const current = getProblemStatus(progress, problemId)
    const next =
      problemStatusOrder[(problemStatusOrder.indexOf(current) + 1) % problemStatusOrder.length]
    updateProblem(problemId, next)
  }

  return {
    problems,
    progress,
    updateProblem,
    cycleProblemStatus,
    getProblemStatus: (problemId: string) => getProblemStatus(progress, problemId),
    getSolvedCount: () =>
      problems.filter((problem) => getProblemStatus(progress, problem.id) === 'solved').length,
    getPatternStats: () => getPatternStats(progress),
  }
}

export function useDailyLog() {
  const [dailyLog, setDailyLog] = useLocalStorage<DailyLogMap>(STORAGE_KEYS.dailyLog, {})
  const today = gameDay()
  const todayLog = dailyLog[today] ?? emptyDailyLog()

  // The day is worked out when the write happens, and the change is applied
  // to the latest stored log, not to the one this render saw.
  const changeToday = (change: DailyLogChange) => {
    setDailyLog((previous) => changeDay(previous, gameDay(), change))
  }

  const logBlock = (blockId: StudyBlockId, done: boolean, reflection?: string) =>
    changeToday(setBlockDone(blockId, done, reflection))

  const addMinutesToBlock = (blockId: StudyBlockId, minutes: number) =>
    changeToday(addBlockMinutes(blockId, minutes))

  const addTopicStudied = (topicId: string) => changeToday(addTopic(topicId))

  const addProblemAttempted = (problemId: string) => changeToday(addProblem(problemId))

  return {
    dailyLog,
    today,
    todayLog,
    logBlock,
    addMinutesToBlock,
    addTopicStudied,
    addProblemAttempted,
    getLogForDate: (date: string) => dailyLog[date],
    getStreak: () => calculateStreaks(dailyLog),
  }
}

export function useStreaks() {
  const [dailyLog] = useLocalStorage<DailyLogMap>(STORAGE_KEYS.dailyLog, {})
  return useMemo(() => calculateStreaks(dailyLog), [dailyLog])
}

export function useActiveSession() {
  const [session, setSession] = useLocalStorage<ActiveSession | null>(
    STORAGE_KEYS.activeSession,
    null
  )

  return {
    session,
    setSession,
    clearSession: () => setSession(null),
  }
}

export function useTopicNotes() {
  const [notes, setNotes] = useLocalStorage<TopicNotesMap>(STORAGE_KEYS.topicNotes, {})

  return {
    notes,
    getNote: (topicId: string) => notes[topicId] ?? '',
    setNote: (topicId: string, value: string) => {
      setNotes((previous) => {
        if (!value) {
          if (!(topicId in previous)) return previous
          const { [topicId]: _omit, ...rest } = previous
          return rest
        }
        return { ...previous, [topicId]: value }
      })
    },
  }
}

export { syllabus }
