import { dayToDate, daysBetween } from '@/features/deepdive/game/day'
import type { TopicStatus } from '@/features/deepdive/game/selectors'
import type {
  Catalog,
  GameDay,
  GameEffect,
  MasteryState,
  Quest,
  QuestSlot,
  RankId,
} from '@/features/deepdive/game/types'

/** Words for game values and effects, shared by the results, Today and Profile screens. */

export const RANK_LABELS: Record<RankId, string> = {
  intern: 'Intern',
  junior: 'Junior',
  mid: 'Mid-level',
  senior: 'Senior',
  staff: 'Staff',
  principal: 'Principal',
}

export const STATE_LABELS: Record<MasteryState, string> = {
  new: 'New',
  reading: 'Reading',
  cleared: 'Cleared',
  mastered: 'Mastered',
}

/** Words for a topic's status, for screen readers and tooltips. */
export const statusText = (status: TopicStatus): string => {
  const parts = [STATE_LABELS[status.state]]
  if (status.stage > 0) parts.push(`stage ${status.stage}`)
  if (status.rusty) parts.push('rusty')
  else if (status.due) parts.push('review due')
  return parts.join(', ')
}

const QUEST_LABELS: Record<QuestSlot, string> = {
  review: 'Review quest',
  learn: 'Learn quest',
  stretch: 'Stretch quest',
}

// Intl rather than date-fns keeps the date library out of the main bundle.
const shortDateParts = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

/** "Fri 11 Dec" for a game day. */
export const shortDayText = (day: GameDay): string => {
  const parts = Object.fromEntries(
    shortDateParts.formatToParts(dayToDate(day)).map((part) => [part.type, part.value])
  )
  return `${parts.weekday} ${parts.day} ${parts.month}`
}

/** "today", "tomorrow", "in 3 days (Fri 11 Dec)", or "3 days ago (…)" for a game day. */
export const dueText = (day: GameDay, today: GameDay): string => {
  const gap = daysBetween(today, day)
  const date = shortDayText(day)
  if (gap === 0) return 'today'
  if (gap === 1) return 'tomorrow'
  if (gap === -1) return 'yesterday'
  return gap > 0 ? `in ${gap} days (${date})` : `${-gap} days ago (${date})`
}

export type OutcomeLine = { tone: 'celebrate' | 'good' | 'info' | 'warn'; text: string }

/** One line per effect worth telling the learner about, in a stable order. */
export function describeEffects(
  effects: GameEffect[],
  { today, catalog }: { today: GameDay; catalog: Catalog }
): OutcomeLine[] {
  const title = (topicId: string) => catalog.topics[topicId]?.title ?? topicId
  const lines: OutcomeLine[] = []
  effects.forEach((effect) => {
    switch (effect.type) {
      case 'topic-cleared':
        lines.push({ tone: 'celebrate', text: `${title(effect.topicId)} is cleared.` })
        break
      case 'topic-mastered':
        lines.push({ tone: 'celebrate', text: `${title(effect.topicId)} is mastered.` })
        break
      case 'stage-changed': {
        const when = `Next review ${dueText(effect.dueDay, today)}.`
        if (effect.from === 0) {
          lines.push({ tone: 'info', text: `Stage 1. ${when}` })
        } else if (effect.to > effect.from) {
          lines.push({ tone: 'good', text: `Stage ${effect.from} → ${effect.to}. ${when}` })
        } else {
          lines.push({ tone: 'warn', text: `Stage ${effect.from} → ${effect.to}. ${when}` })
        }
        break
      }
      case 'xp':
        lines.push({ tone: 'good', text: `+${effect.amount} XP · ${effect.label}` })
        break
      case 'level-up':
        lines.push({ tone: 'celebrate', text: `Level ${effect.level}!` })
        break
      case 'rank-changed':
        lines.push({
          tone: 'celebrate',
          text: `Rank: ${RANK_LABELS[effect.from]} → ${RANK_LABELS[effect.to]}.`,
        })
        break
      case 'rank-at-risk':
        lines.push({
          tone: 'warn',
          text: `Your ${RANK_LABELS[effect.rank]} rank is at risk. Clear a due review to keep it.`,
        })
        break
      case 'quest-completed':
        lines.push({ tone: 'good', text: `${QUEST_LABELS[effect.slot]} done.` })
        break
      case 'all-quests-completed':
        lines.push({ tone: 'celebrate', text: "All of today's quests are done." })
        break
      case 'streak-milestone':
        lines.push({ tone: 'celebrate', text: `${effect.days}-day streak!` })
        break
      case 'freeze-used':
        lines.push({ tone: 'info', text: `A streak freeze covered ${dueText(effect.day, today)}.` })
        break
      case 'streak-reset':
        lines.push({ tone: 'info', text: 'A new streak starts today.' })
        break
      case 'quiz-scored':
        // Shown as the score itself, not as a line.
        break
    }
  })
  return lines
}

export type XpBreakdown = {
  earned: number
  items: Array<{ amount: number; label: string }>
}

/** The XP effects of one action, totalled, in the order they were awarded. */
export const xpBreakdown = (effects: GameEffect[]): XpBreakdown => {
  const items = effects.flatMap((effect) =>
    effect.type === 'xp' ? [{ amount: effect.amount, label: effect.label }] : []
  )
  return { earned: items.reduce((sum, item) => sum + item.amount, 0), items }
}

/** A one-line summary for a toast: "+6 XP · Learn quest done". Empty when nothing happened. */
export const effectsSummary = (effects: GameEffect[]): string => {
  const xp = effects.reduce((sum, effect) => sum + (effect.type === 'xp' ? effect.amount : 0), 0)
  const parts = xp > 0 ? [`+${xp} XP`] : []
  effects.forEach((effect) => {
    if (effect.type === 'quest-completed') parts.push(`${QUEST_LABELS[effect.slot]} done`)
    if (effect.type === 'level-up') parts.push(`Level ${effect.level}`)
  })
  return parts.join(' · ')
}

/** What a quest asks, in words (Game_Design §9.2). `paperTitle` names neglected papers. */
export const questText = (quest: Quest, paperTitle: (paperId: string) => string): string => {
  const { goal } = quest
  switch (goal.kind) {
    case 'pass-reviews':
      return goal.count === 1 ? 'Pass the due review' : `Pass ${goal.count} due reviews`
    case 'practice-quizzes':
      if (goal.clearedOnly) return 'Do a practice quiz on a cleared topic'
      return goal.count === 1 ? 'Do a practice quiz' : `Do ${goal.count} practice quizzes`
    case 'learn':
      return `Study ${goal.minutes} focused minutes on new material, or clear a topic`
    case 'focus-minutes':
      return `Study ${goal.minutes} focused minutes`
    case 'solve-problem':
      return 'Solve a problem linked to a topic'
    case 'neglected-paper': {
      const names = goal.paperIds.map(paperTitle)
      const list =
        names.length > 3 ? `${names.slice(0, 3).join(', ')} or another` : names.join(' or ')
      return `Pass a quiz in a paper you haven't touched for a week: ${list}`
    }
    case 'perfect-quiz':
      return 'Score 100% on any quiz'
  }
}

/** "12 / 30 min" or "1 / 3". */
export const questProgressText = (quest: Quest): string => {
  const minutes = quest.goal.kind === 'learn' || quest.goal.kind === 'focus-minutes'
  return `${quest.progress} / ${quest.target}${minutes ? ' min' : ''}`
}

export const questSlotLabel = (slot: QuestSlot) => QUEST_LABELS[slot]
