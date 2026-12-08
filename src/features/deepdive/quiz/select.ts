import type { GameConfig } from '@/features/deepdive/game/config'
import type { QuestionStats, QuizKind } from '@/features/deepdive/game/types'
import type { Difficulty, QuizBank, QuizQuestion } from '@/features/deepdive/quiz/schema'

/**
 * Which questions a quiz asks, and in what order (Game_Design §4.2). Pure:
 * randomness comes from the seeded generator passed in.
 */

export type Rng = () => number

/** mulberry32: small, fast, and good enough for shuffling. */
export const seededRng = (seed: number): Rng => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const shuffle = <T>(items: readonly T[], rng: Rng): T[] => {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1))
    ;[copy[index], copy[swap]] = [copy[swap], copy[index]]
  }
  return copy
}

export type QuizItem = {
  question: QuizQuestion
  /** Display order of the choices, as original indices. Empty for types without choices. */
  choiceOrder: number[]
}

type Stats = Record<string, QuestionStats | undefined>

const statsOf = (stats: Stats, question: QuizQuestion) => stats[question.id]

/** Unseen first, then least seen, then seen longest ago. Ties stay in shuffled order. */
const byFreshness = (stats: Stats) => (a: QuizQuestion, b: QuizQuestion) => {
  const x = statsOf(stats, a)
  const y = statsOf(stats, b)
  return (x?.seen ?? 0) - (y?.seen ?? 0) || (x?.lastSeenAt ?? 0) - (y?.lastSeenAt ?? 0)
}

/** Wrong before first, then seen longest ago (unseen counts as oldest). */
const byReviewNeed = (stats: Stats) => (a: QuizQuestion, b: QuizQuestion) => {
  const x = statsOf(stats, a)
  const y = statsOf(stats, b)
  const wrongFirst = Number((y?.wrong ?? 0) > 0) - Number((x?.wrong ?? 0) > 0)
  return wrongFirst || (x?.lastSeenAt ?? 0) - (y?.lastSeenAt ?? 0)
}

const pickMix = (
  pool: QuizQuestion[],
  size: number,
  mix: Record<Difficulty, number>,
  stats: Stats
): QuizQuestion[] => {
  const ranked = [...pool].sort(byFreshness(stats))
  const picked: QuizQuestion[] = []
  ;(Object.keys(mix) as Difficulty[]).forEach((level) => {
    picked.push(...ranked.filter((question) => question.difficulty === level).slice(0, mix[level]))
  })
  // A level with too few questions: fill from the rest, freshest first.
  const rest = ranked.filter((question) => !picked.includes(question))
  return [...picked, ...rest].slice(0, size)
}

const pickReview = (
  pool: QuizQuestion[],
  size: number,
  minAnalyse: number,
  stats: Stats
): QuizQuestion[] => {
  const ranked = [...pool].sort(byReviewNeed(stats))
  const picked = ranked.slice(0, size)
  const analyse = (list: QuizQuestion[]) =>
    list.filter((question) => question.difficulty === 'analyse')
  const spare = analyse(ranked.slice(size))
  while (analyse(picked).length < minAnalyse && spare.length > 0) {
    // Swap the lowest-ranked non-analyse question for the best spare analyse one.
    const out = picked.map((question) => question.difficulty !== 'analyse').lastIndexOf(true)
    if (out < 0) break
    picked[out] = spare.shift()!
  }
  return picked
}

const choiceOrderFor = (question: QuizQuestion, rng: Rng): number[] => {
  if (!('choices' in question)) return []
  const indices = question.choices.map((_, index) => index)
  let order = shuffle(indices, rng)
  // An order question must never be shown already solved.
  if (question.type === 'order') {
    for (
      let tries = 0;
      tries < 5 && order.every((value, position) => value === position);
      tries += 1
    ) {
      order = shuffle(indices, rng)
    }
    if (order.every((value, position) => value === position)) order = [...indices].reverse()
  }
  return order
}

export function selectQuestions(
  bank: QuizBank,
  kind: QuizKind,
  stats: Stats,
  rng: Rng,
  config: GameConfig
): QuizItem[] {
  // Shuffle first so equal-ranked questions come out in a random order.
  const pool = shuffle(bank.questions, rng)
  const picked =
    kind === 'review'
      ? pickReview(pool, config.quiz.review.size, config.quiz.review.minAnalyse, stats)
      : pickMix(pool, config.quiz[kind].size, config.quiz[kind].mix, stats)
  return shuffle(picked, rng).map((question) => ({
    question,
    choiceOrder: choiceOrderFor(question, rng),
  }))
}

/** The game keeps stats under `${topicId}/${questionId}`; selection wants them by question id. */
export const statsForTopic = (
  all: Record<string, QuestionStats>,
  topicId: string
): Record<string, QuestionStats> => {
  const prefix = `${topicId}/`
  return Object.fromEntries(
    Object.entries(all)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => [key.slice(prefix.length), value])
  )
}
