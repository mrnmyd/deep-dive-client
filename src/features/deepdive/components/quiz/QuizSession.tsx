import { useCallback, useState } from 'react'
import { QuizRunner } from '@/features/deepdive/components/quiz/QuizRunner'
import type { QuizOutcome } from '@/features/deepdive/components/quiz/QuizResults'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import { gameDay } from '@/features/deepdive/game/day'
import { describeEffects, xpBreakdown } from '@/features/deepdive/game/describe'
import type { GameEffect, QuestionResult, QuizKind } from '@/features/deepdive/game/types'
import type { Answer } from '@/features/deepdive/quiz/score'
import type { QuizBank } from '@/features/deepdive/quiz/schema'
import {
  seededRng,
  selectQuestions,
  statsForTopic,
  type QuizItem,
} from '@/features/deepdive/quiz/select'
import {
  clearSavedQuiz,
  createQuiz,
  readSavedQuiz,
  restoreItems,
  resultsFor,
  writeSavedQuiz,
  type SavedQuiz,
} from '@/features/deepdive/quiz/session'
import { dispatchGame, useGameStore } from '@/features/deepdive/store/game.store'

export type FinishedQuiz = {
  topicId: string
  items: QuizItem[]
  answers: Record<string, Answer>
  results: QuestionResult[]
  effects: GameEffect[]
  outcome: QuizOutcome
}

type Run = { quiz: SavedQuiz; items: QuizItem[] }

/** Resume the quiz saved in this tab, or draw a fresh one. */
const startRun = (topicId: string, kind: QuizKind, bank: QuizBank): Run => {
  const saved = readSavedQuiz(topicId, kind)
  const restored = saved ? restoreItems(bank, saved) : null
  if (saved && restored) return { quiz: saved, items: restored }

  const now = Date.now()
  const stats = statsForTopic(useGameStore.getState().game.questions, topicId)
  const items = selectQuestions(bank, kind, stats, seededRng(now), GAME_CONFIG)
  const quiz = createQuiz(topicId, kind, items, now)
  writeSavedQuiz(quiz)
  return { quiz, items }
}

type Props = {
  topicId: string
  kind: QuizKind
  bank: QuizBank
  onFinished: (finished: FinishedQuiz) => void
  /** Passed to the runner: focus the first question. */
  focusFirst?: boolean
}

/**
 * One quiz from first question to submit. Mounting it starts (or resumes)
 * the quiz; submitting scores it, records it in the game and hands the
 * result to the parent.
 */
export function QuizSession({ topicId, kind, bank, onFinished, focusFirst }: Props) {
  const [run, setRun] = useState<Run>(() => startRun(topicId, kind, bank))

  const update = useCallback((change: (quiz: SavedQuiz) => SavedQuiz) => {
    setRun((current) => {
      const quiz = change(current.quiz)
      writeSavedQuiz(quiz)
      return { ...current, quiz }
    })
  }, [])

  const onAnswer = useCallback(
    (questionId: string, answer: Answer) =>
      update((quiz) => ({ ...quiz, answers: { ...quiz.answers, [questionId]: answer } })),
    [update]
  )
  const onIndex = useCallback((index: number) => update((quiz) => ({ ...quiz, index })), [update])

  const onSubmit = () => {
    const { quiz, items } = run
    const results = resultsFor(items, quiz.answers)
    const now = Date.now()
    const effects = dispatchGame({
      type: 'QUIZ_COMPLETED',
      topicId,
      kind,
      results,
      durationMs: Math.max(0, now - quiz.startedAt),
    })
    clearSavedQuiz(topicId, kind)
    const scored = effects.find((effect) => effect.type === 'quiz-scored')
    const correct = results.filter((result) => result.correct).length
    onFinished({
      topicId,
      items,
      answers: quiz.answers,
      results,
      effects,
      outcome: {
        requested: kind,
        kind: scored?.kind ?? kind,
        passed: scored?.passed ?? false,
        correct,
        total: results.length,
        // XP is shown in its own panel, so it's left out of the lines.
        lines: describeEffects(
          effects.filter((effect) => effect.type !== 'xp'),
          { today: gameDay(now), catalog: CATALOG }
        ),
        xp: { ...xpBreakdown(effects), total: useGameStore.getState().game.xp.total },
      },
    })
  }

  return (
    <QuizRunner
      items={run.items}
      answers={run.quiz.answers}
      index={Math.min(run.quiz.index, run.items.length - 1)}
      onAnswer={onAnswer}
      onIndex={onIndex}
      onSubmit={onSubmit}
      focusFirst={focusFirst}
    />
  )
}
