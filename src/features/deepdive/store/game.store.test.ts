import { act } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { resetDeepDiveStorage, STORAGE_KEYS, writeStorage } from '@/features/deepdive/utils/storage'
import { dispatchGame, loadGame, reloadGame, useGameStore } from './game.store'

const stored = () => JSON.parse(window.localStorage.getItem(STORAGE_KEYS.game) ?? 'null')

describe('game store', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 4, 11, 20, 0))
    useGameStore.setState({ game: loadGame() })
    vi.useRealTimers()
  })

  test('starts from v2 progress the first time, and saves it', () => {
    window.localStorage.clear()
    window.localStorage.setItem(
      STORAGE_KEYS.topicProgress,
      JSON.stringify({
        topic_jvm: { status: 'done', lastUpdated: '2026-05-01T10:00:00Z', timeSpentMins: 0 },
      })
    )
    useGameStore.setState({ game: loadGame(new Date(2026, 4, 11, 20, 0).getTime()) })
    expect(useGameStore.getState().game.topics.topic_jvm).toMatchObject({
      state: 'cleared',
      stage: 1,
      dueDay: '2026-05-11',
    })
    expect(stored().topics.topic_jvm.state).toBe('cleared')
  })

  test('dispatch updates memory and storage in one write', () => {
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    act(() => {
      dispatchGame({ type: 'TOPIC_READING', topicId: 'topic_jvm' })
    })
    expect(useGameStore.getState().game.topics.topic_jvm.state).toBe('reading')
    expect(stored().topics.topic_jvm.state).toBe('reading')
    expect(writes.mock.calls.filter(([key]) => key === STORAGE_KEYS.game)).toHaveLength(1)
  })

  test('an event that changes nothing does not write', () => {
    dispatchGame({ type: 'TOPIC_READING', topicId: 'topic_jvm' })
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    dispatchGame({ type: 'TOPIC_READING', topicId: 'topic_jvm' })
    expect(writes).not.toHaveBeenCalled()
  })

  test('a restored pt_game replaces the state in memory', () => {
    const restored = { ...useGameStore.getState().game, settings: { intensity: 'intense' } }
    writeStorage(STORAGE_KEYS.game, restored)
    expect(useGameStore.getState().game.settings.intensity).toBe('intense')
  })

  test('a reset starts over', () => {
    dispatchGame({ type: 'TOPIC_READING', topicId: 'topic_jvm' })
    resetDeepDiveStorage()
    expect(useGameStore.getState().game.topics).toEqual({})
  })

  test('reloading unchanged storage keeps the same object', () => {
    const before = useGameStore.getState().game
    reloadGame()
    expect(useGameStore.getState().game).toBe(before)
  })
})
