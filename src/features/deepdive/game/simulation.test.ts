import { describe, expect, test } from 'vitest'
import { GAME_CONFIG as config } from './config'
import { pathOrder } from './recommend'
import { rankChecks } from './ranks'
import { catalog, MISSED, simulateMonth } from './simulate-month.fixture'
import { levelFor } from './xp'

describe('a simulated month', () => {
  const { state, expected } = simulateMonth()
  const activeDays = 30
  const awarded = (pattern: RegExp) =>
    Object.entries(state.xp.awarded)
      .filter(([id]) => pattern.test(id))
      .reduce((sum, [, amount]) => sum + amount, 0)

  test('clears one topic a day, all core and in path order', () => {
    const cleared = Object.keys(expected.clearedOn)
    expect(cleared).toHaveLength(activeDays)
    expect(cleared).toEqual(
      pathOrder(catalog)
        .filter((id) => catalog.topics[id].tier === 'core')
        .slice(0, activeDays)
    )
    cleared.forEach((id) => expect(state.topics[id].state).not.toBe('new'))
  })

  test('topics cleared by the 20th are mastered by the 31st; later ones are not yet', () => {
    // Reviews come 1, 3 and 7 days apart, so a clear on day d masters on d + 11,
    // one day later when a review falls on the missed 10th.
    const mastered = Object.entries(expected.clearedOn)
      .filter(([id]) => state.topics[id].state === 'mastered')
      .map(([, day]) => day)
    expect(mastered).toHaveLength(19)
    expect(mastered.every((day) => day <= '2026-05-20')).toBe(true)
    Object.values(state.topics).forEach((mastery) => expect(mastery.lapses).toBe(0))
  })

  test('every quest is done on every day worked', () => {
    const days = Object.keys(state.xp.awarded).filter((id) => id.startsWith('quests-all:'))
    expect(days).toHaveLength(activeDays)
    expect(days).not.toContain(`quests-all:${MISSED}`)
    expect(state.quests?.items.every((quest) => quest.done)).toBe(true)
  })

  test('the streak survives the missed day on a freeze and reaches 30', () => {
    expect(state.streak).toMatchObject({
      current: 30,
      longest: 30,
      startDay: '2026-05-01',
      lastCountedDay: '2026-05-31',
      frozenDays: [MISSED],
      // Earned on counted days 7, 14, 21 and 28 (one spent on the 10th), capped at 2.
      freezes: 2,
    })
    expect(state.xp.awarded['streak:2026-05-01:7']).toBe(config.xp.streakMilestones[7])
    expect(state.xp.awarded['streak:2026-05-01:30']).toBe(config.xp.streakMilestones[30])
  })

  test('XP matches the rules, line by line, and adds up to the level', () => {
    const masteredCount = Object.values(state.topics).filter((m) => m.state === 'mastered').length
    expect(awarded(/^read:/)).toBe(expected.read)
    expect(awarded(/^clear(-first)?:/)).toBe(expected.clear)
    expect(awarded(/^review:/)).toBe(expected.reviews)
    expect(awarded(/^mastered:/)).toBe(masteredCount * config.xp.mastered)
    expect(awarded(/^problem:/)).toBe(expected.problems)
    expect(awarded(/^minutes:/)).toBe(expected.minutes)
    expect(awarded(/^quest:/)).toBe(activeDays * 3 * config.xp.quest)
    expect(awarded(/^quests-all:/)).toBe(activeDays * config.xp.allQuests)
    expect(awarded(/^streak:/)).toBe(config.xp.streakMilestones[7] + config.xp.streakMilestones[30])

    const ledgerTotal = Object.values(state.xp.awarded).reduce((sum, amount) => sum + amount, 0)
    const dailyTotal = Object.values(state.xp.daily).reduce((sum, amount) => sum + amount, 0)
    expect(state.xp.total).toBe(ledgerTotal)
    expect(state.xp.total).toBe(dailyTotal)
    expect(state.xp.daily[MISSED]).toBeUndefined()
    expect(levelFor(state.xp.total, config)).toBeGreaterThan(1)
  })

  test('the rank reaches Junior on the 8th clear and no higher', () => {
    expect(state.rank.current).toBe('junior')
    expect(state.rank.atRiskSince).toBeNull()
    expect(state.rank.history).toEqual([{ day: '2026-05-08', rank: 'junior' }])
    // 19 mastered is past Mid-level's 15, but the path so far covers only
    // Backend and Frontend, and Mid-level also needs System Design and Senior Skills.
    const [mastered, papers] = rankChecks('mid', state.topics, '2026-05-31', catalog, config)
    expect(mastered).toMatchObject({ met: true, have: 19 })
    expect(papers).toMatchObject({ met: false, have: 2, need: 4 })
  })
})
