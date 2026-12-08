export type TopicStatus = 'not_started' | 'in_progress' | 'done' | 'needs_review'

export type ProblemStatus = 'unsolved' | 'attempted' | 'solved' | 'needs_retry'

export type StudyBlockId = 'dsa' | 'theory' | 'revision' | 'build'

export type PaperColor = 'purple' | 'teal' | 'blue' | 'amber' | 'gray'

export type TopicPriority = 'high' | 'medium' | 'low'

/** core topics count toward ranks and paper %; optional topics are extra study. */
export type TopicTier = 'core' | 'optional'

/** DSA study order: tier 1 is the must-know base, tier 2 builds on it. */
export type DsaTier = 1 | 2

export type Topic = {
  id: string
  title: string
  priority: TopicPriority
  estimatedHours: number
  tags: string[]
  tier: TopicTier
  dsaTier?: DsaTier
}

export type Module = {
  id: string
  title: string
  topics: Topic[]
}

export type Paper = {
  id: string
  title: string
  subtitle: string
  priority: number
  color: PaperColor
  modules: Module[]
}

export type Problem = {
  id: string
  title: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  pattern: string
  week: number
  leetcodeUrl: string
  insight: string
  relatedTopicId: string
}

export type TopicProgress = {
  status: TopicStatus
  lastUpdated: string
  timeSpentMins: number
}

export type ProblemProgress = {
  status: ProblemStatus
  solveCount: number
  lastSolved: string | null
  insight: string
}

export type DailyBlock = {
  done: boolean
  minutes: number
  reflection: string
}

export type DailyLogEntry = {
  dsaDone: boolean
  theoryDone: boolean
  revisionDone: boolean
  buildDone: boolean
  minutesStudied: number
  topicsStudied: string[]
  problemsAttempted: string[]
  blocks: Record<StudyBlockId, DailyBlock>
}

export type Settings = {
  userName: string
  dailyGoalMins: number
  theme: 'light' | 'dark' | 'system'
  startDate: string
  currentPaper: string
  lastReadTopicId?: string
}

export type Streaks = {
  currentStreak: number
  longestStreak: number
  lastActiveDate: string | null
}

export type ActiveSession = {
  startedAtIso: string
  totalMs: number
  resumedAt: number | null
  paperMs: Record<string, number>
  /** Time per topic, for focused-minutes quests. Missing in sessions saved before v3. */
  topicMs?: Record<string, number>
  currentPaperId: string | null
  currentTopicId: string | null
  paperChunkStart: number | null
  startedAsReview: boolean
  /** Last time the user was seen active while running. Written at most every few seconds. */
  lastActivityAt?: number
}

export type TopicProgressMap = Record<string, TopicProgress>
export type ProblemProgressMap = Record<string, ProblemProgress>
export type DailyLogMap = Record<string, DailyLogEntry>
export type TopicNotesMap = Record<string, string>

export type BackupConfig = {
  intervalMinutes: number
  keepLast: number
  lastBackupAt: string | null
  lastBackupHash: string | null
  lastBackupFilename: string | null
  lastFolderName: string | null
}
