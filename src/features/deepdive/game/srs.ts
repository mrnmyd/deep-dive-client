import type { GameConfig } from '@/features/deepdive/game/config'
import { addDays, daysBetween } from '@/features/deepdive/game/day'
import type { GameDay, MasteryState, Stage, TopicMastery } from '@/features/deepdive/game/types'

/** Spaced reviews: stages, due days and rust (Game_Design §5). Pure. */

export const emptyMastery = (): TopicMastery => ({
  state: 'new',
  stage: 0,
  dueDay: null,
  clearFails: 0,
  lapses: 0,
  readToEnd: false,
})

/** Days until the next review once a topic is at `stage`. */
export const intervalFor = (stage: Stage, config: GameConfig): number =>
  stage <= 0 ? 0 : config.srs.intervals[Math.min(stage, config.srs.maxStage) - 1]

export const stateForStage = (stage: Stage, config: GameConfig): MasteryState =>
  stage >= config.srs.masteredStage ? 'mastered' : 'cleared'

export const isCleared = (mastery: TopicMastery | undefined) =>
  mastery?.state === 'cleared' || mastery?.state === 'mastered'

/** Passing the clear quiz: stage 1, first review tomorrow. */
export const clearTopic = (
  mastery: TopicMastery,
  today: GameDay,
  now: number,
  config: GameConfig
): TopicMastery => ({
  ...mastery,
  state: 'cleared',
  stage: 1,
  dueDay: addDays(today, intervalFor(1, config)),
  clearedAt: now,
})

/** A passed review moves up one stage; the gap grows with the stage. */
export const passReview = (
  mastery: TopicMastery,
  today: GameDay,
  now: number,
  config: GameConfig
): TopicMastery => {
  const stage = Math.min(mastery.stage + 1, config.srs.maxStage) as Stage
  const state = stateForStage(stage, config)
  return {
    ...mastery,
    stage,
    state,
    dueDay: addDays(today, intervalFor(stage, config)),
    masteredAt: state === 'mastered' && mastery.state !== 'mastered' ? now : mastery.masteredAt,
  }
}

/** A failed review drops stages (never below 1); the next review is tomorrow. */
export const failReview = (
  mastery: TopicMastery,
  today: GameDay,
  config: GameConfig
): TopicMastery => {
  const stage = Math.max(1, mastery.stage - config.srs.failDrop) as Stage
  return {
    ...mastery,
    stage,
    state: stateForStage(stage, config),
    dueDay: addDays(today, 1),
    lapses: mastery.lapses + 1,
  }
}

/** A review is due on its due day and stays due until taken. */
export const isDue = (mastery: TopicMastery | undefined, today: GameDay): boolean =>
  isCleared(mastery) && mastery!.dueDay !== null && daysBetween(mastery!.dueDay, today) >= 0

/** Days past the due day; 0 on the due day, negative before it. */
export const overdueDays = (mastery: TopicMastery, today: GameDay): number =>
  mastery.dueDay === null ? 0 : daysBetween(mastery.dueDay, today)

export const rustyAfterDays = (stage: Stage, config: GameConfig): number =>
  Math.max(config.srs.rustyMinDays, intervalFor(stage, config) / 2)

/** Cleared or Mastered with a badly overdue review (Game_Design §5.3). */
export const isRusty = (
  mastery: TopicMastery | undefined,
  today: GameDay,
  config: GameConfig
): boolean =>
  isDue(mastery, today) && overdueDays(mastery!, today) >= rustyAfterDays(mastery!.stage, config)

/** Passed on its due day or the day after: earns the on-time bonus. */
export const isOnTime = (mastery: TopicMastery, today: GameDay): boolean => {
  const overdue = overdueDays(mastery, today)
  return overdue >= 0 && overdue <= 1
}
