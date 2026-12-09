import { useMemo } from 'react'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import { nextUp } from '@/features/deepdive/game/recommend'
import { useToday } from '@/features/deepdive/hooks/useNow'
import { useGame } from '@/features/deepdive/store/game.store'

/** Next up for the current game day (Game_Design §8). */
export function useNextUp() {
  const topics = useGame((game) => game.topics)
  const today = useToday()
  return useMemo(() => nextUp(topics, today, CATALOG, GAME_CONFIG), [topics, today])
}
