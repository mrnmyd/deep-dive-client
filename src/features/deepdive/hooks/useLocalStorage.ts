import { useCallback, useEffect, useRef, useState } from 'react'
import { readStorage, writeStorage } from '@/features/deepdive/utils/storage'

type SetValue<T> = T | ((previous: T) => T)

const readRaw = (key: string) => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Does this storage event concern `key`? 'all' and a cleared store concern every key. */
export const eventConcernsKey = (event: Event, key: string) => {
  if (event instanceof StorageEvent) return event.key === null || event.key === key
  const changed = (event as CustomEvent<{ key?: string } | undefined>).detail?.key
  return changed === undefined || changed === 'all' || changed === key
}

export function useLocalStorage<T>(key: string, defaultValue: T) {
  // Callers pass object literals as defaults, so the first one is kept and the
  // effect below does not depend on it; otherwise the listeners would be
  // rebuilt on every render.
  const [initial] = useState(() => ({
    fallback: defaultValue,
    raw: readRaw(key),
    value: readStorage(key, defaultValue),
  }))
  const [value, setValue] = useState<T>(initial.value)
  const valueRef = useRef(initial.value)
  const rawRef = useRef(initial.raw)

  useEffect(() => {
    const syncValue = (event: Event) => {
      if (!eventConcernsKey(event, key)) return
      const raw = readRaw(key)
      if (raw === rawRef.current) return
      rawRef.current = raw
      const next = readStorage(key, initial.fallback)
      valueRef.current = next
      setValue(next)
    }

    window.addEventListener('storage', syncValue)
    window.addEventListener('deepdive-storage', syncValue)

    return () => {
      window.removeEventListener('storage', syncValue)
      window.removeEventListener('deepdive-storage', syncValue)
    }
  }, [initial, key])

  const setStoredValue = useCallback(
    (nextValue: SetValue<T>) => {
      const previous = valueRef.current
      const resolved = nextValue instanceof Function ? nextValue(previous) : nextValue
      if (Object.is(resolved, previous)) return
      valueRef.current = resolved
      rawRef.current = JSON.stringify(resolved)
      setValue(resolved)
      writeStorage(key, resolved)
    },
    [key]
  )

  return [value, setStoredValue] as const
}
