import type { GameConfig, Intensity } from '@/features/deepdive/game/config'
import { gameDay } from '@/features/deepdive/game/day'
import {
  clearTopic,
  emptyMastery,
  failReview,
  isCleared,
  isDue,
  isOnTime,
  passReview,
} from '@/features/deepdive/game/srs'
import { generateQuests, progressQuests } from '@/features/deepdive/game/quests'
import { updateRank } from '@/features/deepdive/game/ranks'
import { countDay, settleStreak } from '@/features/deepdive/game/streak'
import {
  award,
  clearFirstBonus,
  clearXp,
  compactLedger,
  levelFor,
  minutesXp,
  reviewXp,
  topUp,
  xpIds,
  type Award,
} from '@/features/deepdive/game/xp'
import type {
  Catalog,
  GameEffect,
  GameEvent,
  GameState,
  QuestSlot,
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

/** One stage of the reducer. `prev` is the state before the event, for before/after rules. */
type Step = (
  result: ApplyResult,
  event: GameEvent,
  ctx: GameContext,
  prev: GameState
) => ApplyResult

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

/**
 * The first event of a game day (DAY_OPENED, or whatever comes first)
 * settles missed streak days, compacts the XP ledger and makes the day's
 * quests (Game_Design §9–10).
 */
const onDayOpen: Step = (result, _event, ctx, prev) => {
  const today = gameDay(ctx.now)
  if (prev.lastOpenedDay === today) return result
  const settled = settleStreak(result.state.streak, today)
  let state = compactLedger({ ...result.state, streak: settled.streak }, today, ctx.config)
  if (state.quests?.day !== today) {
    state = {
      ...state,
      quests: {
        day: today,
        intensity: state.settings.intensity,
        items: generateQuests(state, today, ctx.catalog, ctx.config),
        bonusAwarded: false,
      },
    }
  }
  return {
    state: { ...state, lastOpenedDay: today },
    effects: [...result.effects, ...settled.effects],
  }
}

const QUEST_XP_LABELS: Record<QuestSlot, string> = {
  review: 'Review quest',
  learn: 'Learn quest',
  stretch: 'Stretch quest',
}

/** Quest progress, quest XP, and the streak: the first completed quest counts the day. */
const onQuests: Step = (result, event, ctx, prev) => {
  const { config } = ctx
  const today = gameDay(ctx.now)
  const progressed = progressQuests(prev, result.state, event, result.effects, today, ctx.catalog)
  if (progressed.completed.length === 0) {
    return progressed.state === result.state ? result : { ...result, state: progressed.state }
  }

  let state = progressed.state
  const effects = [...result.effects]
  const pay = (item: Award) => {
    const paid = award(state, item, today)
    state = paid.state
    if (paid.effect) effects.push(paid.effect)
  }

  progressed.completed.forEach((slot) => {
    effects.push({ type: 'quest-completed', slot })
    pay({ id: xpIds.quest(today, slot), amount: config.xp.quest, label: QUEST_XP_LABELS[slot] })
  })
  const quests = state.quests!
  if (!quests.bonusAwarded && quests.items.every((item) => item.done)) {
    state = { ...state, quests: { ...quests, bonusAwarded: true } }
    effects.push({ type: 'all-quests-completed' })
    pay({ id: xpIds.allQuests(today), amount: config.xp.allQuests, label: "All of today's quests" })
  }

  const counted = countDay(state.streak, today, config)
  state = { ...state, streak: counted.streak }
  if (counted.milestone) {
    effects.push({ type: 'streak-milestone', days: counted.milestone })
    pay({
      id: xpIds.streak(counted.streak.startDay ?? today, counted.milestone),
      amount: config.xp.streakMilestones[counted.milestone],
      label: `${counted.milestone}-day streak`,
    })
  }
  return { state, effects }
}

const onSimpleEvents: Step = (result, event, ctx) => {
  const { state } = result
  switch (event.type) {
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
    case 'QUESTION_UNFLAGGED': {
      const flags = state.flags.filter(
        (flag) => !(flag.topicId === event.topicId && flag.questionId === event.questionId)
      )
      if (flags.length === state.flags.length) return result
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

/** Focused minutes and solved problems: recorded here, rewarded by onXp and quests. */
const onActivity: Step = (result, event, ctx) => {
  if (event.type !== 'FOCUS_MINUTES') return result
  const minutes = Math.max(0, Math.round(event.minutes))
  if (minutes === 0) return result
  const { state } = result
  const today = gameDay(ctx.now)
  const day = state.focus[today] ?? { total: 0, uncleared: 0 }
  const uncleared = event.topicId !== null && !isCleared(state.topics[event.topicId])
  return {
    ...result,
    state: {
      ...state,
      focus: {
        ...state.focus,
        [today]: {
          total: day.total + minutes,
          uncleared: day.uncleared + (uncleared ? minutes : 0),
        },
      },
    },
  }
}

const titleOf = (ctx: GameContext, topicId: string) => ctx.catalog.topics[topicId]?.title ?? topicId

/** Every XP rule in Game_Design §6.1 except quests and streaks, which pay where they complete. */
const onXp: Step = (result, event, ctx, prev) => {
  const { config } = ctx
  const today = gameDay(ctx.now)
  let { state } = result
  const effects = [...result.effects]
  const pay = (item: Award) => {
    const paid = award(state, item, today)
    state = paid.state
    if (paid.effect) effects.push(paid.effect)
  }

  if (event.type === 'TOPIC_READ_TO_END' && ctx.catalog.topics[event.topicId]) {
    pay({
      id: xpIds.read(event.topicId),
      amount: config.xp.readToEnd,
      label: `Read ${titleOf(ctx, event.topicId)} to the end`,
    })
  }

  if (event.type === 'QUIZ_COMPLETED') {
    const before = masteryOf(prev, event.topicId)
    const hours = ctx.catalog.topics[event.topicId]?.estimatedHours ?? 0
    const scored = result.effects.find((effect) => effect.type === 'quiz-scored')

    if (result.effects.some((effect) => effect.type === 'topic-cleared')) {
      pay({
        id: xpIds.clear(event.topicId),
        amount: clearXp(hours, config),
        label: 'Topic cleared',
      })
      if (before.clearFails === 0) {
        pay({
          id: xpIds.clearFirst(event.topicId),
          amount: clearFirstBonus(hours, config),
          label: 'First-try bonus',
        })
      }
    }

    if (scored?.kind === 'review' && before.dueDay) {
      const onTime = isOnTime(before, today)
      pay({
        id: xpIds.review(event.topicId, before.dueDay),
        amount: scored.passed ? reviewXp(before.stage, onTime, config) : config.xp.reviewFail,
        label: scored.passed ? `Review passed${onTime ? ' on time' : ''}` : 'Review attempted',
      })
    }

    if (result.effects.some((effect) => effect.type === 'topic-mastered')) {
      pay({
        id: xpIds.mastered(event.topicId),
        amount: config.xp.mastered,
        label: 'Topic mastered',
      })
    }
  }

  if (event.type === 'PROBLEM_SOLVED') {
    pay({
      id: xpIds.problem(event.problemId),
      amount: config.xp.problem[event.difficulty],
      label: `${event.difficulty} problem solved`,
    })
  }

  if (event.type === 'FOCUS_MINUTES') {
    const paid = topUp(
      state,
      {
        id: xpIds.minutes(today),
        amount: minutesXp(state.focus[today]?.total ?? 0, config),
        label: 'Focused study',
      },
      today
    )
    state = paid.state
    if (paid.effect) effects.push(paid.effect)
  }

  return { state, effects }
}

/** A level-up, if the event's XP crossed one or more thresholds. */
const onLevel: Step = (result, _event, ctx, prev) => {
  const before = levelFor(prev.xp.total, ctx.config)
  const after = levelFor(result.state.xp.total, ctx.config)
  if (after <= before) return result
  return { ...result, effects: [...result.effects, { type: 'level-up', level: after }] }
}

/** Promotion as soon as a rank is earned; at-risk and demotion (Game_Design §7). */
const onRank: Step = (result, _event, ctx, prev) => {
  const today = gameDay(ctx.now)
  const ranked = updateRank(result.state, today, ctx.catalog, ctx.config, {
    allowDemotion: prev.lastOpenedDay !== today,
  })
  if (ranked.state === result.state) return result
  return { state: ranked.state, effects: [...result.effects, ...ranked.effects] }
}

const steps: Step[] = [
  onDayOpen,
  onSimpleEvents,
  onQuizCompleted,
  onActivity,
  onXp,
  onQuests,
  onLevel,
  onRank,
]

export function applyEvent(state: GameState, event: GameEvent, ctx: GameContext): ApplyResult {
  return steps.reduce<ApplyResult>((result, step) => step(result, event, ctx, state), {
    state,
    effects: [],
  })
}
