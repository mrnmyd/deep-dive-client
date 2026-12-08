import { create } from 'zustand'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import { migrateFromV2 } from '@/features/deepdive/game/migrate'
import { applyEvent, emptyGameState } from '@/features/deepdive/game/reducer'
import type { GameEffect, GameEvent, GameState } from '@/features/deepdive/game/types'
import { readStorage, STORAGE_KEYS, writeStorage } from '@/features/deepdive/utils/storage'

/**
 * The game state, kept in memory and in localStorage under `pt_game`
 * (Technical_Design §5). Every change goes through `dispatch`, which runs
 * the pure reducer once and writes the result once.
 *
 * The stored value is the plain GameState, so backups stay readable. Writes
 * go through writeStorage, so auto-backup and the quota warning see them.
 */

type GameStore = {
  game: GameState
  dispatch: (event: GameEvent) => GameEffect[]
}

const readRaw = () => {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.game)
  } catch {
    return null
  }
}

let lastRaw: string | null = null

const persist = (game: GameState) => {
  const raw = JSON.stringify(game)
  lastRaw = raw
  try {
    writeStorage(STORAGE_KEYS.game, game)
  } catch {
    // writeStorage already reported it through the deepdive-storage-error event.
  }
}

/** Fill fields added after a state was saved, so older saves keep working. */
const normalise = (stored: GameState): GameState => {
  const empty = emptyGameState()
  return {
    ...empty,
    ...stored,
    xp: { ...empty.xp, ...stored.xp },
    streak: { ...empty.streak, ...stored.streak },
    rank: { ...empty.rank, ...stored.rank },
    settings: { ...empty.settings, ...stored.settings },
  }
}

/** Load the saved game, or build it from v2 data the first time (Game_Design §12). */
export const loadGame = (now = Date.now()): GameState => {
  const stored = readStorage<GameState | null>(STORAGE_KEYS.game, null)
  if (stored && stored.schemaVersion === 3) {
    lastRaw = readRaw()
    return normalise(stored)
  }
  const migrated = migrateFromV2(
    {
      topicProgress: readStorage<unknown>(STORAGE_KEYS.topicProgress, null),
      dailyLog: readStorage<unknown>(STORAGE_KEYS.dailyLog, null),
    },
    { now, config: GAME_CONFIG, catalog: CATALOG }
  )
  persist(migrated)
  return migrated
}

export const useGameStore = create<GameStore>((set, get) => ({
  game: typeof window === 'undefined' ? emptyGameState() : loadGame(),
  dispatch: (event) => {
    const { state, effects } = applyEvent(get().game, event, {
      now: Date.now(),
      config: GAME_CONFIG,
      catalog: CATALOG,
    })
    if (state !== get().game) {
      set({ game: state })
      persist(state)
    }
    return effects
  },
}))

/** Re-read `pt_game` after a restore, a reset or a change in another tab. */
export const reloadGame = () => {
  if (readRaw() === lastRaw && lastRaw !== null) return
  useGameStore.setState({ game: loadGame() })
}

if (typeof window !== 'undefined') {
  window.addEventListener('deepdive-storage', (event) => {
    const key = (event as CustomEvent<{ key?: string }>).detail?.key
    if (key === STORAGE_KEYS.game || key === 'all') reloadGame()
  })
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEYS.game || event.key === null) reloadGame()
  })
}

export const useGame = <T>(selector: (game: GameState) => T): T =>
  useGameStore((store) => selector(store.game))

export const dispatchGame = (event: GameEvent) => useGameStore.getState().dispatch(event)
