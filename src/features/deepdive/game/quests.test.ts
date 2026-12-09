import { describe, expect, test } from 'vitest'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { buildCatalog } from './catalog'
import { GAME_CONFIG as config } from './config'
import { addDays } from './day'
import { generateQuests, neglectedPapers } from './quests'
import { applyEvent, emptyGameState } from './reducer'
import { emptyMastery } from './srs'
import type { GameEvent, GameState, QuestionResult, TopicMastery } from './types'

const catalog = buildCatalog(syllabus)
const core = catalog.order.filter((id) => catalog.topics[id].tier === 'core')
const today = '2026-05-11'
const at = (day: number, hour = 20) => new Date(2026, 4, day, hour).getTime()

const dueToday = (): TopicMastery => ({
  ...emptyMastery(),
  state: 'cleared',
  stage: 1,
  dueDay: today,
})
const withDue = (count: number, intensity: GameState['settings']['intensity'] = 'standard') => ({
  ...emptyGameState(intensity),
  topics: Object.fromEntries(core.slice(0, count).map((id) => [id, dueToday()])),
})

describe('generateQuests', () => {
  test('standard: pass up to 8 due reviews, 30 minutes of learning, and a stretch quest', () => {
    const quests = generateQuests(withDue(10), today, catalog, config)
    expect(quests.map((quest) => [quest.slot, quest.goal.kind, quest.target])).toEqual([
      ['review', 'pass-reviews', 8],
      ['learn', 'learn', 30],
      ['stretch', expect.any(String), expect.any(Number)],
    ])
  })

  test('light has no stretch quest and caps reviews at 5; intense asks for 12 and 60 minutes', () => {
    const light = generateQuests(withDue(10, 'light'), today, catalog, config)
    expect(light.map((quest) => quest.target)).toEqual([5, 20])

    const intense = generateQuests(withDue(20, 'intense'), today, catalog, config)
    expect(intense.slice(0, 2).map((quest) => quest.target)).toEqual([12, 60])
    expect(intense).toHaveLength(3)
  })

  test('fewer reviews due than the cap: pass all of them', () => {
    expect(generateQuests(withDue(3), today, catalog, config)[0].target).toBe(3)
  })

  test('no reviews due: one practice quiz on a cleared topic', () => {
    const state = {
      ...emptyGameState(),
      topics: { [core[0]]: { ...dueToday(), dueDay: addDays(today, 3) } },
    }
    expect(generateQuests(state, today, catalog, config)[0].goal).toEqual({
      kind: 'practice-quizzes',
      count: 1,
      clearedOnly: true,
    })
  })

  test('reviews of topics without a quiz are not asked for', () => {
    const noBanks = buildCatalog(syllabus, new Set())
    expect(generateQuests(withDue(5), today, noBanks, config)[0].goal.kind).toBe('practice-quizzes')
  })

  test('every core topic cleared: the learn quest becomes two practice quizzes', () => {
    const state = {
      ...emptyGameState(),
      topics: Object.fromEntries(
        core.map((id) => [id, { ...dueToday(), dueDay: addDays(today, 5) }])
      ),
    }
    expect(generateQuests(state, today, catalog, config)[1].goal).toEqual({
      kind: 'practice-quizzes',
      count: 2,
      clearedOnly: false,
    })
  })

  test('the stretch quest rotates by day', () => {
    const kinds = new Set(
      [0, 1, 2, 3].map(
        (offset) => generateQuests(withDue(1), addDays(today, offset), catalog, config)[2].goal.kind
      )
    )
    expect(kinds.size).toBeGreaterThan(2)
  })

  test('a paper counts as neglected after 7 days without a quiz', () => {
    const paperId = catalog.topics[core[0]].paperId
    const attempt = (day: string) => ({
      ...emptyGameState(),
      attempts: [
        {
          topicId: core[0],
          kind: 'practice' as const,
          at: 0,
          day,
          correct: 5,
          total: 10,
          passed: false,
          durationMs: 0,
          wrong: [],
        },
      ],
    })
    expect(neglectedPapers(attempt(addDays(today, -6)), today, catalog, config)).not.toContain(
      paperId
    )
    expect(neglectedPapers(attempt(addDays(today, -7)), today, catalog, config)).toContain(paperId)
  })
})

describe('quests in the reducer', () => {
  const ctx = (now: number) => ({ now, config, catalog })
  const run = (state: GameState, event: GameEvent, now: number) =>
    applyEvent(state, event, ctx(now))
  const results = (right: number, total: number): QuestionResult[] =>
    Array.from({ length: total }, (_, index) => ({
      questionId: `q${index}`,
      correct: index < right,
    }))
  const review = (topicId: string, right = 5): GameEvent => ({
    type: 'QUIZ_COMPLETED',
    topicId,
    kind: 'review',
    results: results(right, 5),
    durationMs: 1,
  })

  test('quests are made when the day opens and stay fixed that day', () => {
    const opened = run(withDue(2, 'light'), { type: 'DAY_OPENED' }, at(11)).state
    expect(opened.quests).toMatchObject({ day: today, intensity: 'light', bonusAwarded: false })
    expect(opened.lastOpenedDay).toBe(today)

    const changed = run(opened, { type: 'SETTINGS_CHANGED', intensity: 'intense' }, at(11, 21))
    expect(changed.state.quests).toBe(opened.quests)
    // The new intensity applies from the next game day.
    const tomorrow = run(changed.state, { type: 'DAY_OPENED' }, at(12, 9)).state
    expect(tomorrow.quests?.intensity).toBe('intense')
  })

  test('passing the due reviews completes the review quest and counts the day', () => {
    let state = run(withDue(2, 'light'), { type: 'DAY_OPENED' }, at(11, 9)).state
    const first = run(state, review(core[0]), at(11, 10))
    expect(first.state.quests?.items[0]).toMatchObject({ progress: 1, done: false })
    expect(first.state.streak.current).toBe(0)

    const second = run(first.state, review(core[1]), at(11, 11))
    state = second.state
    expect(state.quests?.items[0]).toMatchObject({ progress: 2, done: true })
    expect(second.effects).toContainEqual({ type: 'quest-completed', slot: 'review' })
    expect(state.xp.awarded[`quest:${today}:review`]).toBe(20)
    expect(state.streak).toMatchObject({ current: 1, lastCountedDay: today })
  })

  test('completing every quest pays the bonus once', () => {
    let state = run(withDue(1, 'light'), { type: 'DAY_OPENED' }, at(11, 9)).state
    state = run(state, review(core[0]), at(11, 10)).state
    const focus = run(state, { type: 'FOCUS_MINUTES', minutes: 20, topicId: core[5] }, at(11, 11))
    expect(focus.effects).toContainEqual({ type: 'all-quests-completed' })
    expect(focus.state.xp.awarded[`quests-all:${today}`]).toBe(30)
    expect(focus.state.quests?.bonusAwarded).toBe(true)

    const more = run(focus.state, { type: 'FOCUS_MINUTES', minutes: 20, topicId: null }, at(11, 12))
    expect(more.effects.some((effect) => effect.type === 'all-quests-completed')).toBe(false)
  })

  test('a missed day uses a freeze when the next day opens', () => {
    let state: GameState = {
      ...withDue(1, 'light'),
      streak: {
        current: 7,
        longest: 7,
        lastCountedDay: '2026-05-10',
        startDay: '2026-05-04',
        freezes: 1,
        frozenDays: [],
      },
    }
    state = run(state, { type: 'DAY_OPENED' }, at(12, 9)).state
    expect(state.streak).toMatchObject({ current: 7, freezes: 0, frozenDays: ['2026-05-11'] })
  })
})
