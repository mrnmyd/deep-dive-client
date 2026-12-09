import { beforeEach, describe, expect, test } from 'vitest'
import { V2_FIXTURE } from '@/test/fixtures/v2'
import { migrate } from './migrations'
import { restoreDeepDiveBackup, STORAGE_KEYS } from './storage'

const now = new Date(2026, 4, 11, 20, 0).getTime()

const v2Backup = {
  app: 'DeepDive',
  schemaVersion: 2,
  exportedAt: '2026-05-11T23:00:00.000Z',
  data: {
    [STORAGE_KEYS.topicProgress]: V2_FIXTURE.topicProgress,
    [STORAGE_KEYS.dailyLog]: V2_FIXTURE.dailyLog,
    [STORAGE_KEYS.activeSession]: {
      startedAtIso: '2026-05-11T22:00:00.000Z',
      totalMs: 0,
      resumedAt: Date.parse('2026-05-11T22:00:00.000Z'),
      paperMs: {},
      currentPaperId: null,
      currentTopicId: null,
      paperChunkStart: null,
      startedAsReview: false,
      lastActivityAt: Date.parse('2026-05-11T22:30:00.000Z'),
    },
  },
}

describe('importing a v2 backup', () => {
  beforeEach(() => window.localStorage.clear())

  test('the ladder adds the game state built from v2 progress', () => {
    const result = migrate(v2Backup, now)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.backup.schemaVersion).toBe(3)
    const game = result.backup.data[STORAGE_KEYS.game] as {
      topics: Record<string, { state: string }>
    }
    expect(game.topics.topic_jvm.state).toBe('cleared')
  })

  test('import replaces keys instead of merging, and keeps the backup folder settings', () => {
    window.localStorage.setItem(STORAGE_KEYS.topicNotes, JSON.stringify({ topic_jvm: 'old note' }))
    window.localStorage.setItem(STORAGE_KEYS.backupConfig, JSON.stringify({ keepLast: 5 }))
    const result = migrate(v2Backup, now)
    if (!result.ok) throw new Error(result.reason)

    restoreDeepDiveBackup(result.backup)

    expect(window.localStorage.getItem(STORAGE_KEYS.topicNotes)).toBeNull()
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.backupConfig)!)).toEqual({
      keepLast: 5,
    })
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.game)!).schemaVersion).toBe(3)
  })

  test('a running timer is stored paused at its last activity', () => {
    const result = migrate(v2Backup, now)
    if (!result.ok) throw new Error(result.reason)
    restoreDeepDiveBackup(result.backup)
    const session = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.activeSession)!)
    expect(session.resumedAt).toBeNull()
    expect(session.totalMs).toBe(30 * 60 * 1000)
  })

  test('a backup from a newer version is refused', () => {
    expect(migrate({ ...v2Backup, schemaVersion: 4 }, now).ok).toBe(false)
  })
})
