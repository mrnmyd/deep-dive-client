import type { GameConfig } from '@/features/deepdive/game/config'
import { daysBetween } from '@/features/deepdive/game/day'
import { dueReviews } from '@/features/deepdive/game/selectors'
import { isCleared } from '@/features/deepdive/game/srs'
import type {
  Catalog,
  GameDay,
  GameEffect,
  GameEvent,
  GameState,
  Quest,
  QuestGoal,
  QuestSlot,
} from '@/features/deepdive/game/types'

/**
 * Daily quests (Game_Design §9): made the first time a game day opens, then
 * fixed for the day. Pure.
 */

const quest = (slot: QuestSlot, goal: QuestGoal, target: number): Quest => ({
  slot,
  goal,
  progress: 0,
  target,
  done: false,
})

/** Papers with a quizzable topic and no quiz attempt for `untouchedPaperDays` or more. */
export const neglectedPapers = (
  state: GameState,
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
): string[] => {
  const lastDay = new Map<string, GameDay>()
  state.attempts.forEach((attempt) => {
    const paperId = catalog.topics[attempt.topicId]?.paperId
    if (paperId && (lastDay.get(paperId) ?? '') < attempt.day) lastDay.set(paperId, attempt.day)
  })
  return catalog.paperPath.filter((paperId) => {
    const quizzable = catalog.order.some(
      (id) => catalog.topics[id].paperId === paperId && catalog.topics[id].hasQuiz
    )
    const last = lastDay.get(paperId)
    return quizzable && (!last || daysBetween(last, today) >= config.quests.untouchedPaperDays)
  })
}

/** The stretch quest rotates by day through the options that apply today. */
const stretchQuest = (
  state: GameState,
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
): Quest => {
  const neglected = neglectedPapers(state, today, catalog, config)
  const options: Array<[QuestGoal, number]> = [
    [{ kind: 'solve-problem' }, 1],
    [
      { kind: 'focus-minutes', minutes: config.quests.stretchFocusMinutes },
      config.quests.stretchFocusMinutes,
    ],
    ...(neglected.length > 0
      ? [[{ kind: 'neglected-paper', paperIds: neglected }, 1] as [QuestGoal, number]]
      : []),
    [{ kind: 'perfect-quiz' }, 1],
  ]
  const turn = daysBetween('2026-01-01', today)
  const [goal, target] = options[((turn % options.length) + options.length) % options.length]
  return quest('stretch', goal, target)
}

export function generateQuests(
  state: GameState,
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
): Quest[] {
  const preset = config.quests.intensity[state.settings.intensity]
  const quizzable = (id: string) => catalog.topics[id]?.hasQuiz

  const due = dueReviews(state.topics, today, catalog, config).filter((review) =>
    quizzable(review.topicId)
  ).length
  const anyClearedQuizzable = catalog.order.some(
    (id) => quizzable(id) && isCleared(state.topics[id])
  )
  const reviewQuest =
    due > 0
      ? quest(
          'review',
          { kind: 'pass-reviews', count: Math.min(due, preset.reviewCap) },
          Math.min(due, preset.reviewCap)
        )
      : quest('review', { kind: 'practice-quizzes', count: 1, clearedOnly: anyClearedQuizzable }, 1)

  const coreLeft = catalog.order.some(
    (id) => catalog.topics[id].tier === 'core' && !isCleared(state.topics[id])
  )
  const learnQuest = coreLeft
    ? quest('learn', { kind: 'learn', minutes: preset.learnMinutes }, preset.learnMinutes)
    : quest(
        'learn',
        {
          kind: 'practice-quizzes',
          count: config.quests.fallbackPracticeQuizzes,
          clearedOnly: false,
        },
        config.quests.fallbackPracticeQuizzes
      )

  return preset.stretch
    ? [reviewQuest, learnQuest, stretchQuest(state, today, catalog, config)]
    : [reviewQuest, learnQuest]
}

/** How far one event moves a quest, as its new progress (never lower). */
function progressFor(
  item: Quest,
  event: GameEvent,
  effects: GameEffect[],
  prev: GameState,
  state: GameState,
  today: GameDay,
  catalog: Catalog
): number {
  const scored = effects.find((effect) => effect.type === 'quiz-scored')
  const quizTopic = event.type === 'QUIZ_COMPLETED' ? event.topicId : null
  const { goal } = item
  switch (goal.kind) {
    case 'pass-reviews':
      return scored?.kind === 'review' && scored.passed ? item.progress + 1 : item.progress
    case 'practice-quizzes': {
      if (scored?.kind !== 'practice' || !quizTopic) return item.progress
      const counts = !goal.clearedOnly || isCleared(prev.topics[quizTopic])
      return counts ? item.progress + 1 : item.progress
    }
    case 'learn':
      if (effects.some((effect) => effect.type === 'topic-cleared')) return item.target
      return Math.max(item.progress, state.focus[today]?.uncleared ?? 0)
    case 'focus-minutes':
      return Math.max(item.progress, state.focus[today]?.total ?? 0)
    case 'solve-problem':
      return event.type === 'PROBLEM_SOLVED' && event.topicId !== null ? 1 : item.progress
    case 'neglected-paper': {
      const paperId = quizTopic ? catalog.topics[quizTopic]?.paperId : undefined
      return scored?.passed && paperId && goal.paperIds.includes(paperId) ? 1 : item.progress
    }
    case 'perfect-quiz':
      return scored && scored.total > 0 && scored.correct === scored.total ? 1 : item.progress
  }
}

/** Apply one event to today's quests. Returns the slots it completed. */
export function progressQuests(
  prev: GameState,
  state: GameState,
  event: GameEvent,
  effects: GameEffect[],
  today: GameDay,
  catalog: Catalog
): { state: GameState; completed: QuestSlot[] } {
  const { quests } = state
  if (!quests || quests.day !== today) return { state, completed: [] }
  const completed: QuestSlot[] = []
  let changed = false
  const items = quests.items.map((item) => {
    if (item.done) return item
    const progress = Math.min(
      item.target,
      progressFor(item, event, effects, prev, state, today, catalog)
    )
    if (progress === item.progress) return item
    changed = true
    const done = progress >= item.target
    if (done) completed.push(item.slot)
    return { ...item, progress, done }
  })
  if (!changed) return { state, completed }
  return { state: { ...state, quests: { ...quests, items } }, completed }
}
