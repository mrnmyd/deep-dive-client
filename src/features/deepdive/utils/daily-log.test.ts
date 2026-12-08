import { describe, expect, test } from 'vitest'
import { addBlockMinutes, addProblem, addTopic, changeDay, setBlockDone } from './daily-log'
import { emptyDailyLog } from './storage'

describe('daily-log changes', () => {
  test('setBlockDone sets the block and its summary flag, keeping the reflection', () => {
    const start = { ...emptyDailyLog() }
    start.blocks = { ...start.blocks, dsa: { ...start.blocks.dsa, reflection: 'two pointers' } }
    const next = setBlockDone('dsa', true)(start)
    expect(next.dsaDone).toBe(true)
    expect(next.blocks.dsa).toMatchObject({ done: true, reflection: 'two pointers' })
    expect(setBlockDone('dsa', true, 'new')(start).blocks.dsa.reflection).toBe('new')
  })

  test('addBlockMinutes adds minutes and marks the block done', () => {
    const next = addBlockMinutes('theory', 25)(addBlockMinutes('theory', 20)(emptyDailyLog()))
    expect(next.minutesStudied).toBe(45)
    expect(next.theoryDone).toBe(true)
  })

  test('addBlockMinutes ignores zero or negative minutes', () => {
    const entry = emptyDailyLog()
    expect(addBlockMinutes('dsa', 0)(entry)).toBe(entry)
  })

  test('topics and problems are recorded once', () => {
    const next = addTopic('a')(addTopic('a')(addProblem('p')(addProblem('p')(emptyDailyLog()))))
    expect(next.topicsStudied).toEqual(['a'])
    expect(next.problemsAttempted).toEqual(['p'])
  })

  test('changes made one after another all land', () => {
    let log = {}
    log = changeDay(log, '2026-05-11', addTopic('topic_jvm'))
    log = changeDay(log, '2026-05-11', setBlockDone('theory', true))
    expect(log).toMatchObject({
      '2026-05-11': { topicsStudied: ['topic_jvm'], theoryDone: true },
    })
  })

  test('changeDay leaves other days alone', () => {
    const before = { '2026-05-10': { ...emptyDailyLog(), minutesStudied: 30 } }
    const after = changeDay(before, '2026-05-11', addBlockMinutes('dsa', 10))
    expect(after['2026-05-10']).toBe(before['2026-05-10'])
    expect(after['2026-05-11'].minutesStudied).toBe(10)
  })
})
