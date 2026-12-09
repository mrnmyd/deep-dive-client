import type { GameConfig } from '@/features/deepdive/game/config'
import { addDays } from '@/features/deepdive/game/day'
import type { GameDay, GameEffect, GameState } from '@/features/deepdive/game/types'

/**
 * Streaks and freezes (Game_Design §10). A game day counts when at least one
 * quest is completed. Pure.
 */

type Streak = GameState['streak']

/** How many frozen days to remember; older ones can't be missed again. */
const FROZEN_DAYS_KEPT = 60

/**
 * When a new day opens: walk the days missed since the last counted day.
 * Each one uses a freeze if there is one; the first with none resets the
 * streak. Days already frozen are skipped. Today isn't missed yet.
 */
export function settleStreak(
  streak: Streak,
  today: GameDay
): { streak: Streak; effects: GameEffect[] } {
  if (streak.current === 0 || streak.lastCountedDay === null) return { streak, effects: [] }
  let next = streak
  const effects: GameEffect[] = []
  for (let day = addDays(streak.lastCountedDay, 1); day < today; day = addDays(day, 1)) {
    if (next.frozenDays.includes(day)) continue
    if (next.freezes > 0) {
      next = {
        ...next,
        freezes: next.freezes - 1,
        frozenDays: [...next.frozenDays, day].slice(-FROZEN_DAYS_KEPT),
      }
      effects.push({ type: 'freeze-used', day })
      continue
    }
    next = { ...next, current: 0, startDay: null }
    effects.push({ type: 'streak-reset' })
    break
  }
  return { streak: next, effects }
}

/**
 * Count today, once. Every 7th consecutive day earns a freeze (at most 2
 * held). Returns the milestone reached, if any, so the reducer can pay it.
 */
export function countDay(
  streak: Streak,
  today: GameDay,
  config: GameConfig
): { streak: Streak; milestone: number | null } {
  if (streak.lastCountedDay === today) return { streak, milestone: null }
  const current = streak.current + 1
  const startDay = streak.current === 0 || !streak.startDay ? today : streak.startDay
  const earnsFreeze = current % config.streak.freezeEveryDays === 0
  return {
    streak: {
      ...streak,
      current,
      longest: Math.max(streak.longest, current),
      lastCountedDay: today,
      startDay,
      freezes: earnsFreeze
        ? Math.min(config.streak.maxFreezes, streak.freezes + 1)
        : streak.freezes,
    },
    milestone: config.xp.streakMilestones[current] ? current : null,
  }
}
