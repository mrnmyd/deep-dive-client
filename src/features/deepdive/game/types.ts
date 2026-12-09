import type { Intensity } from '@/features/deepdive/game/config'

/** 'YYYY-MM-DD' game day (game/day.ts). */
export type GameDay = string
export type TopicId = string

export type MasteryState = 'new' | 'reading' | 'cleared' | 'mastered'
export type Stage = 0 | 1 | 2 | 3 | 4 | 5 | 6

/** Technical_Design §5.3. 'rusty' is derived, never stored. */
export type TopicMastery = {
  state: MasteryState
  stage: Stage
  dueDay: GameDay | null
  clearedAt?: number
  masteredAt?: number
  /** When the last clear attempt finished, for the retry cooldown. */
  lastClearAttemptAt?: number
  /** Failed clear attempts before the topic was cleared. */
  clearFails: number
  lapses: number
  readToEnd: boolean
}

export type QuizKind = 'clear' | 'review' | 'practice'

export type QuestionResult = { questionId: string; correct: boolean }

export type QuizAttempt = {
  topicId: TopicId
  /** What the quiz counted as. A clear or review that wasn't allowed counts as practice. */
  kind: QuizKind
  at: number
  day: GameDay
  correct: number
  total: number
  passed: boolean
  durationMs: number
  wrong: string[]
}

export type QuestionStats = {
  seen: number
  wrong: number
  lastSeenAt: number
  lastWrongAt?: number
}

export type RankId = 'intern' | 'junior' | 'mid' | 'senior' | 'staff' | 'principal'
export const RANKS: RankId[] = ['intern', 'junior', 'mid', 'senior', 'staff', 'principal']

export type QuestSlot = 'review' | 'learn' | 'stretch'

export type QuestGoal =
  | { kind: 'pass-reviews'; count: number }
  | { kind: 'practice-quizzes'; count: number; clearedOnly: boolean }
  | { kind: 'learn'; minutes: number }
  | { kind: 'solve-problem' }
  | { kind: 'focus-minutes'; minutes: number }
  | { kind: 'neglected-paper'; paperIds: string[] }
  | { kind: 'perfect-quiz' }

export type Quest = {
  slot: QuestSlot
  goal: QuestGoal
  progress: number
  target: number
  done: boolean
}

export type Flag = { topicId: TopicId; questionId: string; at: number; note?: string }

export type GameState = {
  schemaVersion: 3
  topics: Record<TopicId, TopicMastery>
  /** Key: `${topicId}/${questionId}`. */
  questions: Record<string, QuestionStats>
  /** Newest last, capped. */
  attempts: QuizAttempt[]
  xp: { total: number; awarded: Record<string, number>; daily: Record<GameDay, number> }
  quests: {
    day: GameDay
    intensity: Intensity
    items: Quest[]
    bonusAwarded: boolean
  } | null
  /** Focused minutes per day, used by quests. */
  focus: Record<GameDay, { total: number; uncleared: number }>
  streak: {
    current: number
    longest: number
    lastCountedDay: GameDay | null
    /** First day of the current streak, so milestone ids are unique per streak. */
    startDay: GameDay | null
    freezes: number
    frozenDays: GameDay[]
  }
  rank: {
    current: RankId
    atRiskSince: GameDay | null
    history: { day: GameDay; rank: RankId }[]
  }
  flags: Flag[]
  settings: { intensity: Intensity }
  /** Last game day a DAY_OPENED was handled. */
  lastOpenedDay: GameDay | null
}

/** What the reducer needs to know about the syllabus; passed in so it stays pure. */
export type CatalogTopic = {
  id: TopicId
  title: string
  paperId: string
  moduleId: string
  tier: 'core' | 'optional'
  priority: 'high' | 'medium' | 'low'
  estimatedHours: number
  dsaTier?: 1 | 2
  /** The topic has a question bank, so it can be quizzed and reviewed. */
  hasQuiz: boolean
}

export type Catalog = {
  topics: Record<TopicId, CatalogTopic>
  /** Every topic id in syllabus order. */
  order: TopicId[]
  /** Paper ids in path priority order (Game_Design §8). */
  paperPath: string[]
}

export type GameEvent =
  | { type: 'DAY_OPENED' }
  | { type: 'TOPIC_READING'; topicId: TopicId }
  | { type: 'TOPIC_READ_TO_END'; topicId: TopicId }
  | {
      type: 'QUIZ_COMPLETED'
      topicId: TopicId
      kind: QuizKind
      results: QuestionResult[]
      durationMs: number
    }
  | { type: 'FOCUS_MINUTES'; minutes: number; topicId: TopicId | null }
  | {
      type: 'PROBLEM_SOLVED'
      problemId: string
      difficulty: 'Easy' | 'Medium' | 'Hard'
      topicId: TopicId | null
    }
  | { type: 'QUESTION_FLAGGED'; topicId: TopicId; questionId: string; note?: string }
  | { type: 'QUESTION_UNFLAGGED'; topicId: TopicId; questionId: string }
  | { type: 'SETTINGS_CHANGED'; intensity: Intensity }

export type GameEffect =
  | { type: 'xp'; id: string; amount: number; label: string }
  | { type: 'level-up'; level: number }
  | { type: 'rank-changed'; from: RankId; to: RankId }
  | { type: 'rank-at-risk'; rank: RankId }
  | { type: 'topic-cleared'; topicId: TopicId }
  | { type: 'topic-mastered'; topicId: TopicId }
  | { type: 'stage-changed'; topicId: TopicId; from: Stage; to: Stage; dueDay: GameDay }
  | { type: 'quiz-scored'; kind: QuizKind; passed: boolean; correct: number; total: number }
  | { type: 'quest-completed'; slot: QuestSlot }
  | { type: 'all-quests-completed' }
  | { type: 'streak-milestone'; days: number }
  | { type: 'freeze-used'; day: GameDay }
  | { type: 'streak-reset' }
