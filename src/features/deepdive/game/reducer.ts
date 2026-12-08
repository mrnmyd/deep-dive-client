import type { GameConfig, Intensity } from '@/features/deepdive/game/config'
import { gameDay } from '@/features/deepdive/game/day'
import {
  clearTopic,
  emptyMastery,
  failReview,
  isCleared,
  isDue,
  passReview,
} from '@/features/deepdive/game/srs'
import type {
  Catalog,
  GameEffect,
  GameEvent,
  GameState,
  QuizKind,
  TopicMastery,
} from '@/features/deepdive/game/types'

/**
 * The only way game state changes (Technical_Design §5.1): one pure function
 * from (state, event) to (next state, effects). `now` and the config come in
 * through the context, so the same input always gives the same output.
 */

export type GameContext = { now: number; config: GameConfig; catalog: Catalog }
export type ApplyResult = { state: GameState; effects: GameEffect[] }

export const emptyGameState = (intensity: Intensity = 'standard'): GameState => ({
  schemaVersion: 3,
  topics: {},
  questions: {},
  attempts: [],
  xp: { total: 0, awarded: {}, daily: {} },
  quests: null,
  focus: {},
  streak: {
    current: 0,
    longest: 0,
    lastCountedDay: null,
    startDay: null,
    freezes: 0,
    frozenDays: [],
  },
  rank: { current: 'intern', atRiskSince: null, history: [] },
  flags: [],
  settings: { intensity },
  lastOpenedDay: null,
})

export const masteryOf = (state: GameState, topicId: string): TopicMastery =>
  state.topics[topicId] ?? emptyMastery()

export type ClearCheck =
  | { ok: true }
  | { ok: false; reason: 'already-cleared' }
  | { ok: false; reason: 'cooldown'; opensAt: number }

/** Can a clear quiz count right now (Game_Design §4.1, §4.4)? */
export const canTakeClear = (
  mastery: TopicMastery,
  now: number,
  config: GameConfig
): ClearCheck => {
  if (isCleared(mastery)) return { ok: false, reason: 'already-cleared' }
  const last = mastery.lastClearAttemptAt
  if (last !== undefined && mastery.clearFails > 0) {
    const opensAt = last + config.quiz.clearRetryCooldownMs
    if (now < opensAt) return { ok: false, reason: 'cooldown', opensAt }
  }
  return { ok: true }
}

/** The kind a finished quiz actually counts as. Disallowed clears and early reviews are practice. */
export const effectiveKind = (
  kind: QuizKind,
  mastery: TopicMastery,
  now: number,
  ctx: GameContext
): QuizKind => {
  if (kind === 'clear') return canTakeClear(mastery, now, ctx.config).ok ? 'clear' : 'practice'
  if (kind === 'review') return isDue(mastery, gameDay(now)) ? 'review' : 'practice'
  return 'practice'
}

const withTopic = (state: GameState, topicId: string, mastery: TopicMastery): GameState => ({
  ...state,
  topics: { ...state.topics, [topicId]: mastery },
})

type Step = (result: ApplyResult, event: GameEvent, ctx: GameContext) => ApplyResult

const markReading = (state: GameState, topicId: string): GameState => {
  const mastery = masteryOf(state, topicId)
  return mastery.state === 'new'
    ? withTopic(state, topicId, { ...mastery, state: 'reading' })
    : state
}

const onQuizCompleted: Step = (result, event, ctx) => {
  if (event.type !== 'QUIZ_COMPLETED') return result
  const { now, config } = ctx
  const today = gameDay(now)
  const effects = [...result.effects]
  let state = result.state

  const total = event.results.length
  const correct = event.results.filter((item) => item.correct).length
  const before = masteryOf(state, event.topicId)
  const kind = effectiveKind(event.kind, before, now, ctx)
  const passMark = kind === 'review' ? config.quiz.review.passMark : config.quiz.clear.passMark
  const passed = total > 0 && correct / total >= passMark

  // Question stats, for picking questions later.
  const questions = { ...state.questions }
  event.results.forEach(({ questionId, correct: right }) => {
    const key = `${event.topicId}/${questionId}`
    const stats = questions[key] ?? { seen: 0, wrong: 0, lastSeenAt: 0 }
    questions[key] = {
      seen: stats.seen + 1,
      wrong: stats.wrong + (right ? 0 : 1),
      lastSeenAt: now,
      ...(right
        ? stats.lastWrongAt
          ? { lastWrongAt: stats.lastWrongAt }
          : {}
        : { lastWrongAt: now }),
    }
  })

  const attempts = [
    ...state.attempts,
    {
      topicId: event.topicId,
      kind,
      at: now,
      day: today,
      correct,
      total,
      passed,
      durationMs: event.durationMs,
      wrong: event.results.filter((item) => !item.correct).map((item) => item.questionId),
    },
  ].slice(-config.attemptsCap)

  state = { ...state, questions, attempts }
  effects.push({ type: 'quiz-scored', kind, passed, correct, total })

  if (kind === 'clear') {
    let mastery: TopicMastery = {
      ...before,
      state: before.state === 'new' ? 'reading' : before.state,
      lastClearAttemptAt: now,
    }
    if (passed) {
      mastery = clearTopic(mastery, today, now, config)
      effects.push({ type: 'topic-cleared', topicId: event.topicId })
      effects.push({
        type: 'stage-changed',
        topicId: event.topicId,
        from: before.stage,
        to: mastery.stage,
        dueDay: mastery.dueDay!,
      })
    } else {
      mastery = { ...mastery, clearFails: mastery.clearFails + 1 }
    }
    state = withTopic(state, event.topicId, mastery)
  }

  if (kind === 'review') {
    const mastery = passed
      ? passReview(before, today, now, config)
      : failReview(before, today, config)
    state = withTopic(state, event.topicId, mastery)
    effects.push({
      type: 'stage-changed',
      topicId: event.topicId,
      from: before.stage,
      to: mastery.stage,
      dueDay: mastery.dueDay!,
    })
    if (mastery.state === 'mastered' && before.state !== 'mastered' && !before.masteredAt) {
      effects.push({ type: 'topic-mastered', topicId: event.topicId })
    }
  }

  return { state, effects }
}

const onSimpleEvents: Step = (result, event, ctx) => {
  const { state } = result
  switch (event.type) {
    case 'DAY_OPENED':
      return { ...result, state: { ...state, lastOpenedDay: gameDay(ctx.now) } }
    case 'TOPIC_READING':
      return { ...result, state: markReading(state, event.topicId) }
    case 'TOPIC_READ_TO_END': {
      const reading = markReading(state, event.topicId)
      const mastery = masteryOf(reading, event.topicId)
      if (mastery.readToEnd) return { ...result, state: reading }
      return {
        ...result,
        state: withTopic(reading, event.topicId, { ...mastery, readToEnd: true }),
      }
    }
    case 'QUESTION_FLAGGED': {
      const flags = state.flags.filter(
        (flag) => !(flag.topicId === event.topicId && flag.questionId === event.questionId)
      )
      flags.push({
        topicId: event.topicId,
        questionId: event.questionId,
        at: ctx.now,
        ...(event.note ? { note: event.note } : {}),
      })
      return { ...result, state: { ...state, flags } }
    }
    case 'SETTINGS_CHANGED':
      return {
        ...result,
        state: { ...state, settings: { ...state.settings, intensity: event.intensity } },
      }
    default:
      return result
  }
}

const steps: Step[] = [onSimpleEvents, onQuizCompleted]

export function applyEvent(state: GameState, event: GameEvent, ctx: GameContext): ApplyResult {
  return steps.reduce<ApplyResult>((result, step) => step(result, event, ctx), {
    state,
    effects: [],
  })
}
