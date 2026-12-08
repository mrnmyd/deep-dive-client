import { beforeEach, describe, expect, test, vi } from 'vitest'
import { backupFingerprint } from './auto-backup'
import { getDeepDiveBackup, STORAGE_KEYS, writeStorage } from './storage'

const seed = () => {
  writeStorage(STORAGE_KEYS.dailyLog, { '2026-05-11': { minutesStudied: 30 } })
  writeStorage(STORAGE_KEYS.topicProgress, { topic_jvm: { status: 'done' } })
}

describe('backupFingerprint', () => {
  beforeEach(() => {
    window.localStorage.clear()
    seed()
  })

  test('is the same for two exports of unchanged data', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 4, 11, 20, 0))
    const first = getDeepDiveBackup()
    vi.setSystemTime(new Date(2026, 4, 11, 21, 0))
    const second = getDeepDiveBackup()
    vi.useRealTimers()

    expect(first.exportedAt).not.toBe(second.exportedAt)
    expect(await backupFingerprint(first)).toBe(await backupFingerprint(second))
  })

  test('ignores the backup settings and the running session', async () => {
    const before = await backupFingerprint(getDeepDiveBackup())
    writeStorage(STORAGE_KEYS.backupConfig, { lastBackupAt: '2026-05-11T20:00:00.000Z' })
    writeStorage(STORAGE_KEYS.activeSession, { totalMs: 1234, lastActivityAt: 1 })
    expect(await backupFingerprint(getDeepDiveBackup())).toBe(before)
  })

  test('changes when study data changes', async () => {
    const before = await backupFingerprint(getDeepDiveBackup())
    writeStorage(STORAGE_KEYS.dailyLog, { '2026-05-11': { minutesStudied: 31 } })
    expect(await backupFingerprint(getDeepDiveBackup())).not.toBe(before)
  })

  test('does not depend on key order', async () => {
    const backup = getDeepDiveBackup()
    const reordered = {
      ...backup,
      data: Object.fromEntries(Object.entries(backup.data).reverse()),
    }
    expect(await backupFingerprint(reordered)).toBe(await backupFingerprint(backup))
  })
})
