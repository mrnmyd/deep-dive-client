import { describe, expect, test } from 'vitest'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { V2_FIXTURE } from '@/test/fixtures/v2'
import { buildCatalog } from './catalog'
import { GAME_CONFIG as config } from './config'
import { migrateFromV2 } from './migrate'

const catalog = buildCatalog(syllabus)
const now = new Date(2026, 4, 11, 20, 0).getTime()

describe('migrateFromV2', () => {
  const state = migrateFromV2(V2_FIXTURE, { now, config, catalog })

  test('done and needs_review become Cleared at stage 1, due today', () => {
    for (const id of ['topic_jvm', 'topic_collections']) {
      expect(state.topics[id]).toMatchObject({ state: 'cleared', stage: 1, dueDay: '2026-05-11' })
    }
    expect(state.topics.topic_jvm.clearedAt).toBe(Date.parse('2026-04-20T10:00:00.000Z'))
  })

  test('in_progress becomes Reading; not_started and unknown topics are left out', () => {
    expect(state.topics.topic_core_spring.state).toBe('reading')
    expect(state.topics.topic_caching).toBeUndefined()
    expect(state.topics.topic_removed_long_ago).toBeUndefined()
  })

  test('no XP is given for v2 progress', () => {
    expect(state.xp).toEqual({ total: 0, awarded: {}, daily: {} })
  })

  test('the streak is rebuilt from the daily log, with earned freezes', () => {
    expect(state.streak).toMatchObject({
      current: 9,
      longest: 9,
      lastCountedDay: '2026-05-11',
      startDay: '2026-05-03',
      freezes: 1,
    })
  })

  test('missing or broken data gives a fresh state', () => {
    const fresh = migrateFromV2(
      { topicProgress: 'nonsense', dailyLog: null },
      { now, config, catalog }
    )
    expect(fresh.topics).toEqual({})
    expect(fresh.streak.current).toBe(0)
  })
})
