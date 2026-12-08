import type { GameConfig } from '@/features/deepdive/game/config'
import { addDays, gameDay, isDayKey } from '@/features/deepdive/game/day'
import { emptyGameState } from '@/features/deepdive/game/reducer'
import { emptyMastery } from '@/features/deepdive/game/srs'
import type { Catalog, GameState, TopicMastery } from '@/features/deepdive/game/types'
import type { DailyLogMap } from '@/features/deepdive/types/deepdive.types'
import { calculateStreaks } from '@/features/deepdive/utils/progress'

/**
 * v2 data → the first v3 game state (Game_Design §12). Pure: the caller
 * reads the old keys and passes them in.
 */

export type V2Data = {
  topicProgress?: unknown
  dailyLog?: unknown
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function migrateFromV2(
  data: V2Data,
  ctx: { now: number; config: GameConfig; catalog: Catalog }
): GameState {
  const today = gameDay(ctx.now)
  const state = emptyGameState()
  const topics: Record<string, TopicMastery> = {}

  const progress = isObject(data.topicProgress) ? data.topicProgress : {}
  Object.entries(progress).forEach(([topicId, entry]) => {
    if (!ctx.catalog.topics[topicId] || !isObject(entry)) return
    const updatedAt = typeof entry.lastUpdated === 'string' ? Date.parse(entry.lastUpdated) : NaN
    switch (entry.status) {
      case 'done':
      case 'needs_review':
        // Must be proven once with a review before it counts; no clear XP.
        topics[topicId] = {
          ...emptyMastery(),
          state: 'cleared',
          stage: 1,
          dueDay: today,
          clearedAt: Number.isFinite(updatedAt) ? updatedAt : ctx.now,
          readToEnd: true,
        }
        break
      case 'in_progress':
        topics[topicId] = { ...emptyMastery(), state: 'reading' }
        break
    }
  })

  // The streak is rebuilt from the daily log; v2 had no quests, so an
  // active day (minutes, blocks or topics) counts.
  const dailyLog = (isObject(data.dailyLog) ? data.dailyLog : {}) as DailyLogMap
  const usable = Object.fromEntries(Object.entries(dailyLog).filter(([day]) => isDayKey(day)))
  const streaks = calculateStreaks(usable, today)
  const { freezeEveryDays, maxFreezes } = ctx.config.streak

  return {
    ...state,
    topics,
    streak: {
      ...state.streak,
      current: streaks.currentStreak,
      longest: streaks.longestStreak,
      lastCountedDay: streaks.currentStreak > 0 ? streaks.lastActiveDate : null,
      startDay:
        streaks.currentStreak > 0 && streaks.lastActiveDate
          ? addDays(streaks.lastActiveDate, -(streaks.currentStreak - 1))
          : null,
      freezes: Math.min(maxFreezes, Math.floor(streaks.currentStreak / freezeEveryDays)),
    },
  }
}
