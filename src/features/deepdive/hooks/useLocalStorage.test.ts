import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { resetDeepDiveStorage, STORAGE_KEYS, writeStorage } from '@/features/deepdive/utils/storage'
import { useLocalStorage } from './useLocalStorage'

describe('useLocalStorage', () => {
  beforeEach(() => window.localStorage.clear())

  test('ignores writes to other keys', () => {
    window.localStorage.setItem('pt_a', JSON.stringify({ n: 1 }))
    let renders = 0
    const { result } = renderHook(() => {
      renders += 1
      return useLocalStorage('pt_a', { n: 0 })
    })
    const before = result.current[0]
    const rendersBefore = renders

    act(() => writeStorage('pt_b', { n: 99 }))

    expect(result.current[0]).toBe(before)
    expect(renders).toBe(rendersBefore)
  })

  test('picks up a write to its key from another instance', () => {
    const first = renderHook(() => useLocalStorage('pt_a', { n: 0 }))
    const second = renderHook(() => useLocalStorage('pt_a', { n: 0 }))

    act(() => first.result.current[1]({ n: 5 }))

    expect(second.result.current[0]).toEqual({ n: 5 })
  })

  test('its own write does not cause a second render with a new object', () => {
    let renders = 0
    const { result } = renderHook(() => {
      renders += 1
      return useLocalStorage('pt_a', { n: 0 })
    })
    const next = { n: 1 }
    const rendersBefore = renders

    act(() => result.current[1](next))

    expect(result.current[0]).toBe(next)
    expect(renders).toBe(rendersBefore + 1)
  })

  test('goes back to the default when all data is reset', () => {
    window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify({ n: 3 }))
    const { result } = renderHook(() => useLocalStorage(STORAGE_KEYS.settings, { n: 0 }))

    act(() => resetDeepDiveStorage())

    expect(result.current[0]).toEqual({ n: 0 })
  })

  test('follows changes made in another tab', () => {
    const { result } = renderHook(() => useLocalStorage('pt_a', { n: 0 }))

    act(() => {
      window.localStorage.setItem('pt_a', JSON.stringify({ n: 7 }))
      window.dispatchEvent(new StorageEvent('storage', { key: 'pt_a' }))
      window.localStorage.setItem('pt_b', JSON.stringify({ n: 8 }))
      window.dispatchEvent(new StorageEvent('storage', { key: 'pt_b' }))
    })

    expect(result.current[0]).toEqual({ n: 7 })
  })

  test('does not re-subscribe on every render when given a literal default', () => {
    const addListener = vi.spyOn(window, 'addEventListener')
    const { rerender } = renderHook(() => useLocalStorage('pt_a', { n: 0 }))
    const subscribed = addListener.mock.calls.length

    rerender()
    rerender()

    expect(addListener.mock.calls.length).toBe(subscribed)
  })
})
