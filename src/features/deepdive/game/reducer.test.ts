import { describe, expect, test } from 'vitest'
import { buildCatalog } from './catalog'
import { GAME_CONFIG as config } from './config'
import { applyEvent, emptyGameState, type GameContext } from './reducer'
import type { GameEffect, GameEvent, GameState, QuestionResult } from './types'
import { syllabus } from '@/features/deepdive/data/syllabus'

const catalog = buildCatalog(syllabus)
const TOPIC = 'topic_collections'
const at = (day: number, hour = 20, minute = 0) => new Date(2026, 4, day, hour, minute).getTime()

const run = (state: GameState, event: GameEvent, now: number) => {
  const ctx: GameContext = { now, config, catalog }
  return applyEvent(state, event, ctx)
}

const answers = (right: number, total: number): QuestionResult[] =>
  Array.from({ length: total }, (_, index) => ({ questionId: `q${index}`, correct: index < right }))

const quiz = (kind: 'clear' | 'review' | 'practice', right: number, total: number): GameEvent => ({
  type: 'QUIZ_COMPLETED',
  topicId: TOPIC,
  kind,
  results: answers(right, total),
  durationMs: 60_000,
})

/** Ledger entries other than quests and streaks, which have their own tests. */
const awardsBesidesQuests = (state: GameState) =>
  Object.fromEntries(
    Object.entries(state.xp.awarded).filter(([id]) => !/^(quest|quests-all|streak):/.test(id))
  )
const questXp = (state: GameState) =>
  Object.entries(state.xp.awarded)
    .filter(([id]) => /^(quest|quests-all|streak):/.test(id))
    .reduce((sum, [, amount]) => sum + amount, 0)

describe('applyEvent', () => {
  test('reading moves New to Reading, and never back', () => {
    let { state } = run(emptyGameState(), { type: 'TOPIC_READING', topicId: TOPIC }, at(11))
    expect(state.topics[TOPIC].state).toBe('reading')
    state = run(state, { type: 'TOPIC_READ_TO_END', topicId: TOPIC }, at(11)).state
    expect(state.topics[TOPIC]).toMatchObject({ state: 'reading', readToEnd: true })
  })

  test('read → clear → review the next game day → stage 2', () => {
    let state = emptyGameState()
    state = run(state, { type: 'TOPIC_READING', topicId: TOPIC }, at(11)).state

    const cleared = run(state, quiz('clear', 8, 10), at(11, 21))
    expect(cleared.state.topics[TOPIC]).toMatchObject({
      state: 'cleared',
      stage: 1,
      dueDay: '2026-05-12',
    })
    expect(cleared.effects.map((effect) => effect.type)).toEqual([
      'quiz-scored',
      'topic-cleared',
      'stage-changed',
      'xp',
      'xp',
      // Clearing completes the Learn quest, and on this day also the stretch
      // quest (a passed quiz in a paper untouched for 7+ days).
      'quest-completed',
      'xp',
      'quest-completed',
      'xp',
      'level-up',
    ])

    // 01:00 on the 12th is still game day the 11th, so the review is not due yet.
    const early = run(cleared.state, quiz('review', 5, 5), at(12, 1))
    expect(early.state.topics[TOPIC].stage).toBe(1)
    expect(early.state.attempts.at(-1)?.kind).toBe('practice')

    const reviewed = run(cleared.state, quiz('review', 4, 5), at(12, 9))
    expect(reviewed.state.topics[TOPIC]).toMatchObject({ stage: 2, dueDay: '2026-05-15' })
  })

  test('three passed reviews after the clear make the topic Mastered', () => {
    let state = run(emptyGameState(), quiz('clear', 10, 10), at(1)).state
    const effects = []
    for (const day of [2, 5, 12]) {
      const result = run(state, quiz('review', 5, 5), at(day))
      state = result.state
      effects.push(...result.effects)
    }
    expect(state.topics[TOPIC]).toMatchObject({ state: 'mastered', stage: 4, dueDay: '2026-05-28' })
    expect(effects.filter((effect) => effect.type === 'topic-mastered')).toHaveLength(1)
  })

  test('a failed clear starts a 30-minute cooldown; quizzes in it count as practice', () => {
    const failed = run(emptyGameState(), quiz('clear', 7, 10), at(11, 20)).state
    expect(failed.topics[TOPIC]).toMatchObject({ state: 'reading', clearFails: 1 })

    const tooSoon = run(failed, quiz('clear', 10, 10), at(11, 20, 29))
    expect(tooSoon.state.topics[TOPIC].state).toBe('reading')
    expect(tooSoon.state.attempts.at(-1)?.kind).toBe('practice')

    const later = run(failed, quiz('clear', 9, 10), at(11, 20, 30))
    expect(later.state.topics[TOPIC]).toMatchObject({ state: 'cleared', stage: 1 })
  })

  test('a failed review drops two stages and is due tomorrow', () => {
    let state = run(emptyGameState(), quiz('clear', 10, 10), at(1)).state
    for (const day of [2, 5, 12, 28]) state = run(state, quiz('review', 5, 5), at(day)).state
    expect(state.topics[TOPIC]).toMatchObject({ stage: 5, dueDay: '2026-07-02' })

    const dropped = run(state, quiz('review', 3, 5), new Date(2026, 6, 2, 10).getTime()).state
    expect(dropped.topics[TOPIC]).toMatchObject({
      stage: 3,
      state: 'cleared',
      dueDay: '2026-07-03',
      lapses: 1,
    })
  })

  test('practice changes nothing but the stats and the log', () => {
    const before = run(emptyGameState(), quiz('clear', 10, 10), at(1)).state
    const after = run(before, quiz('practice', 2, 10), at(1, 22)).state
    expect(after.topics).toEqual(before.topics)
    expect(after.questions[`${TOPIC}/q9`]).toMatchObject({ seen: 2, wrong: 1 })
    expect(after.attempts).toHaveLength(2)
  })

  test('a cleared topic cannot be cleared again', () => {
    const once = run(emptyGameState(), quiz('clear', 10, 10), at(1)).state
    const again = run(once, quiz('clear', 10, 10), at(1, 21))
    expect(again.effects.some((effect) => effect.type === 'topic-cleared')).toBe(false)
    expect(again.state.topics[TOPIC]).toEqual(once.topics[TOPIC])
  })

  test('the attempt log is capped', () => {
    let state = emptyGameState()
    for (let index = 0; index < config.attemptsCap + 5; index += 1) {
      state = run(state, quiz('practice', 1, 1), at(1) + index).state
    }
    expect(state.attempts).toHaveLength(config.attemptsCap)
  })

  test('flagging the same question twice keeps one flag', () => {
    let state = emptyGameState()
    const flag: GameEvent = { type: 'QUESTION_FLAGGED', topicId: TOPIC, questionId: 'q1' }
    state = run(state, flag, at(1)).state
    state = run(state, { ...flag, note: 'wrong answer' }, at(2)).state
    expect(state.flags).toEqual([
      { topicId: TOPIC, questionId: 'q1', at: at(2), note: 'wrong answer' },
    ])
  })

  test('unflagging removes only that flag', () => {
    let state = emptyGameState()
    state = run(state, { type: 'QUESTION_FLAGGED', topicId: TOPIC, questionId: 'q1' }, at(1)).state
    state = run(state, { type: 'QUESTION_FLAGGED', topicId: TOPIC, questionId: 'q2' }, at(1)).state
    state = run(
      state,
      { type: 'QUESTION_UNFLAGGED', topicId: TOPIC, questionId: 'q1' },
      at(2)
    ).state
    expect(state.flags.map((flag) => flag.questionId)).toEqual(['q2'])
  })

  describe('XP (Game_Design §6.1)', () => {
    const xpOf = (effects: GameEffect[]) =>
      effects.flatMap((effect) => (effect.type === 'xp' ? [effect.id] : []))

    test('clear a topic then pass three reviews → mastered, with the right XP', () => {
      let state = run(emptyGameState(), { type: 'TOPIC_READ_TO_END', topicId: TOPIC }, at(1)).state
      state = run(state, quiz('clear', 10, 10), at(1)).state
      for (const day of [2, 5, 12]) state = run(state, quiz('review', 5, 5), at(day)).state

      // Collections is estimated at 4 hours.
      expect(awardsBesidesQuests(state)).toEqual({
        [`read:${TOPIC}`]: 10,
        [`clear:${TOPIC}`]: 80,
        [`clear-first:${TOPIC}`]: 20,
        [`review:${TOPIC}:2026-05-02`]: 20,
        [`review:${TOPIC}:2026-05-05`]: 25,
        [`review:${TOPIC}:2026-05-12`]: 30,
        [`mastered:${TOPIC}`]: 100,
      })
      expect(state.xp.total - questXp(state)).toBe(285)
    })

    test('the same event twice pays once', () => {
      const read = { type: 'TOPIC_READ_TO_END', topicId: TOPIC } as const
      let state = run(emptyGameState(), read, at(1)).state
      state = run(state, read, at(1)).state
      state = run(state, quiz('clear', 10, 10), at(1)).state
      state = run(state, quiz('clear', 10, 10), at(1, 21)).state
      state = run(state, quiz('review', 5, 5), at(2)).state
      const replay = run(state, quiz('review', 5, 5), at(2))
      expect(xpOf(replay.effects)).toEqual([])

      const solved = {
        type: 'PROBLEM_SOLVED',
        problemId: 'two_sum',
        difficulty: 'Easy',
        topicId: null,
      } as const
      state = run(replay.state, solved, at(2)).state
      expect(xpOf(run(state, solved, at(2)).effects)).toEqual([])
      expect(state.xp.total - questXp(state)).toBe(10 + 80 + 20 + 20 + 10)
    })

    test('a late review gets no on-time bonus; a failed one pays 2 once', () => {
      let state = run(emptyGameState(), quiz('clear', 7, 10), at(1, 9)).state
      state = run(state, quiz('clear', 9, 10), at(1, 10)).state
      // Failed once first, so no first-try bonus.
      expect(state.xp.awarded[`clear-first:${TOPIC}`]).toBeUndefined()

      const failed = run(state, quiz('review', 2, 5), at(5))
      expect(failed.state.xp.awarded[`review:${TOPIC}:2026-05-02`]).toBe(2)
      // The failed review is due again tomorrow, under a new id.
      const late = run(failed.state, quiz('review', 5, 5), at(9))
      expect(late.state.xp.awarded[`review:${TOPIC}:2026-05-06`]).toBe(15)
    })

    test('focused minutes pay 1 XP per 5 minutes, at most 24 a day', () => {
      const focus = (minutes: number, topicId: string | null = TOPIC) =>
        ({ type: 'FOCUS_MINUTES', minutes, topicId }) as const
      const minutes = (state: GameState, day: string) => state.xp.awarded[`minutes:${day}`]
      let state = run(emptyGameState(), focus(23), at(1)).state
      expect(minutes(state, '2026-05-01')).toBe(4)
      state = run(state, focus(30, null), at(1, 21)).state
      expect(state.focus['2026-05-01']).toEqual({ total: 53, uncleared: 23 })
      expect(minutes(state, '2026-05-01')).toBe(10)
      state = run(state, focus(200), at(1, 22)).state
      expect(minutes(state, '2026-05-01')).toBe(24)
      state = run(state, focus(30), at(2)).state
      expect(minutes(state, '2026-05-02')).toBe(6)
    })
  })

  test('clearing the 8th core topic promotes to Junior on the spot', () => {
    const core = catalog.order.filter((id) => catalog.topics[id].tier === 'core')
    const clear = (topicId: string): GameEvent => ({
      type: 'QUIZ_COMPLETED',
      topicId,
      kind: 'clear',
      results: answers(10, 10),
      durationMs: 60_000,
    })
    let state = emptyGameState()
    core.slice(0, 7).forEach((topicId) => {
      state = run(state, clear(topicId), at(1)).state
    })
    expect(state.rank.current).toBe('intern')
    const eighth = run(state, clear(core[7]), at(1))
    expect(eighth.state.rank.current).toBe('junior')
    expect(eighth.effects.at(-1)).toEqual({ type: 'rank-changed', from: 'intern', to: 'junior' })
  })
})
