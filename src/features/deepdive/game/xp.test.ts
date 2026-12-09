import { describe, expect, test } from 'vitest'
import { GAME_CONFIG as config } from './config'
import { emptyGameState } from './reducer'
import {
  award,
  clearFirstBonus,
  clearXp,
  compactLedger,
  levelFor,
  levelProgress,
  minutesXp,
  reviewXp,
  topUp,
  xpForLevel,
} from './xp'

describe('levels', () => {
  test('match the Game_Design table', () => {
    expect(xpForLevel(2, config)).toBe(100)
    expect(xpForLevel(5, config)).toBe(1000)
    expect(xpForLevel(10, config)).toBe(4500)
    expect(xpForLevel(20, config)).toBe(19000)
    expect(xpForLevel(28, config)).toBe(37800)
  })

  test('a level starts exactly at its threshold', () => {
    expect(levelFor(0, config)).toBe(1)
    expect(levelFor(99, config)).toBe(1)
    expect(levelFor(100, config)).toBe(2)
    expect(levelFor(999, config)).toBe(4)
    expect(levelFor(1000, config)).toBe(5)
    expect(levelFor(37800, config)).toBe(28)
  })

  test('progress inside a level', () => {
    expect(levelProgress(250, config)).toEqual({ level: 2, into: 150, span: 200, toNext: 50 })
  })
})

describe('amounts', () => {
  test('clear quiz: 20 per estimated hour, +25% on the first attempt', () => {
    expect(clearXp(4, config)).toBe(80)
    expect(clearFirstBonus(4, config)).toBe(20)
    expect(clearXp(2, config)).toBe(40)
    expect(clearXp(6, config)).toBe(120)
  })

  test('review: 10 + 5 × stage before, +5 on time', () => {
    expect(reviewXp(1, false, config)).toBe(15)
    expect(reviewXp(1, true, config)).toBe(20)
    expect(reviewXp(6, true, config)).toBe(45)
  })

  test('focused minutes: 1 per 5, capped at 24 a day', () => {
    expect(minutesXp(4, config)).toBe(0)
    expect(minutesXp(52, config)).toBe(10)
    expect(minutesXp(600, config)).toBe(24)
  })
})

describe('the ledger', () => {
  const day = '2026-05-11'

  test('the same id pays once', () => {
    const first = award(emptyGameState(), { id: 'read:topic_x', amount: 10, label: 'Read' }, day)
    expect(first.effect).toEqual({ type: 'xp', id: 'read:topic_x', amount: 10, label: 'Read' })
    expect(first.state.xp).toEqual({
      total: 10,
      awarded: { 'read:topic_x': 10 },
      daily: { [day]: 10 },
    })

    const again = award(first.state, { id: 'read:topic_x', amount: 10, label: 'Read' }, day)
    expect(again.effect).toBeNull()
    expect(again.state).toBe(first.state)
  })

  test('a running award pays only the difference', () => {
    const id = `minutes:${day}`
    let { state } = topUp(emptyGameState(), { id, amount: 6, label: 'Focus' }, day)
    const more = topUp(state, { id, amount: 10, label: 'Focus' }, day)
    expect(more.effect?.amount).toBe(4)
    state = more.state
    expect(state.xp.total).toBe(10)
    expect(state.xp.awarded[id]).toBe(10)
    expect(topUp(state, { id, amount: 10, label: 'Focus' }, day).effect).toBeNull()
  })

  test('compaction drops day ids older than 180 days and keeps the XP', () => {
    let state = emptyGameState()
    state = award(
      state,
      { id: 'quest:2025-01-01:review', amount: 20, label: 'q' },
      '2025-01-01'
    ).state
    state = award(
      state,
      { id: 'review:topic_x:2026-05-01', amount: 15, label: 'r' },
      '2026-05-01'
    ).state
    state = award(state, { id: 'clear:topic_x', amount: 80, label: 'c' }, '2025-01-01').state

    const compacted = compactLedger(state, '2026-05-11', config)
    expect(Object.keys(compacted.xp.awarded).sort()).toEqual([
      'clear:topic_x',
      'review:topic_x:2026-05-01',
    ])
    expect(compacted.xp.total).toBe(115)
    expect(compacted.xp.daily['2025-01-01']).toBe(100)
    expect(compactLedger(compacted, '2026-05-11', config)).toBe(compacted)
  })
})
