import type { GameConfig } from '@/features/deepdive/game/config'
import { addDays } from '@/features/deepdive/game/day'
import type { GameDay, GameEffect, GameState, Stage } from '@/features/deepdive/game/types'

/**
 * XP, the ledger and levels (Game_Design §6, Technical_Design §5.4). Pure.
 *
 * Every award has a stable id. `xp.awarded[id]` records what was paid, so
 * the same achievement never pays twice, even if its event is sent twice.
 */

export type XpEffect = Extract<GameEffect, { type: 'xp' }>
export type Award = { id: string; amount: number; label: string }

export const xpIds = {
  read: (topicId: string) => `read:${topicId}`,
  clear: (topicId: string) => `clear:${topicId}`,
  clearFirst: (topicId: string) => `clear-first:${topicId}`,
  mastered: (topicId: string) => `mastered:${topicId}`,
  review: (topicId: string, dueDay: GameDay) => `review:${topicId}:${dueDay}`,
  quest: (day: GameDay, slot: string) => `quest:${day}:${slot}`,
  allQuests: (day: GameDay) => `quests-all:${day}`,
  problem: (problemId: string) => `problem:${problemId}`,
  minutes: (day: GameDay) => `minutes:${day}`,
  streak: (startDay: GameDay, milestone: number) => `streak:${startDay}:${milestone}`,
}

/** Pay an award unless its id was paid before. */
export function award(
  state: GameState,
  { id, amount, label }: Award,
  day: GameDay
): { state: GameState; effect: XpEffect | null } {
  if (amount <= 0 || id in state.xp.awarded) return { state, effect: null }
  return {
    state: pay(state, id, amount, amount, day),
    effect: { type: 'xp', id, amount, label },
  }
}

/**
 * Raise a running award to `total` (focused minutes, which grow during the
 * day up to a cap). Pays only the difference from what was already paid.
 */
export function topUp(
  state: GameState,
  { id, amount: total, label }: Award,
  day: GameDay
): { state: GameState; effect: XpEffect | null } {
  const paid = state.xp.awarded[id] ?? 0
  const extra = total - paid
  if (extra <= 0) return { state, effect: null }
  return {
    state: pay(state, id, total, extra, day),
    effect: { type: 'xp', id, amount: extra, label },
  }
}

const pay = (state: GameState, id: string, recorded: number, extra: number, day: GameDay) => ({
  ...state,
  xp: {
    total: state.xp.total + extra,
    awarded: { ...state.xp.awarded, [id]: recorded },
    daily: { ...state.xp.daily, [day]: (state.xp.daily[day] ?? 0) + extra },
  },
})

// --- Amounts -------------------------------------------------------------

export const clearXp = (estimatedHours: number, config: GameConfig) =>
  Math.round(config.xp.clearPerEstimatedHour * estimatedHours)

export const clearFirstBonus = (estimatedHours: number, config: GameConfig) =>
  Math.round(clearXp(estimatedHours, config) * config.xp.clearFirstAttemptBonus)

/** 10 + 5 × the stage before the review, +5 on its due day or the day after. */
export const reviewXp = (stageBefore: Stage, onTime: boolean, config: GameConfig) =>
  config.xp.reviewBase +
  config.xp.reviewPerStage * stageBefore +
  (onTime ? config.xp.reviewOnTimeBonus : 0)

/** 1 XP per 5 focused minutes, at most 24 a day. */
export const minutesXp = (minutes: number, config: GameConfig) =>
  Math.min(config.xp.focusXpPerDayCap, Math.floor(minutes / config.xp.focusMinutesPerXp))

// --- Levels --------------------------------------------------------------

/** Total XP needed to reach level n: 50 × n × (n − 1). Level 1 needs nothing. */
export const xpForLevel = (level: number, config: GameConfig) =>
  config.level.base * level * (level - 1)

export const levelFor = (total: number, config: GameConfig): number => {
  // Largest n with base·n·(n−1) ≤ total.
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * total) / config.level.base)) / 2))
  while (xpForLevel(level + 1, config) <= total) level += 1
  while (level > 1 && xpForLevel(level, config) > total) level -= 1
  return level
}

export type LevelProgress = {
  level: number
  /** XP earned inside the current level. */
  into: number
  /** XP the current level spans. */
  span: number
  toNext: number
}

export const levelProgress = (total: number, config: GameConfig): LevelProgress => {
  const level = levelFor(total, config)
  const start = xpForLevel(level, config)
  const span = xpForLevel(level + 1, config) - start
  return { level, into: total - start, span, toNext: span - (total - start) }
}

// --- Ledger compaction ---------------------------------------------------

const DAY_IN_ID = /\d{4}-\d{2}-\d{2}/

/**
 * Drop ledger ids that carry a day older than the compaction window. Their
 * XP stays in `total` and `daily`; the ids can't be earned again anyway
 * because their day has passed.
 */
export function compactLedger(state: GameState, today: GameDay, config: GameConfig): GameState {
  const cutoff = addDays(today, -config.xp.ledgerCompactDays)
  const entries = Object.entries(state.xp.awarded)
  const kept = entries.filter(([id]) => {
    const day = DAY_IN_ID.exec(id)?.[0]
    return !day || day >= cutoff
  })
  if (kept.length === entries.length) return state
  return { ...state, xp: { ...state.xp, awarded: Object.fromEntries(kept) } }
}
