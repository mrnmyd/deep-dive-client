import { useEffect } from 'react'
import { toast } from 'sonner'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { gameDay } from '@/features/deepdive/game/day'
import { describeEffects } from '@/features/deepdive/game/describe'
import { dispatchGame, useGameStore } from '@/features/deepdive/store/game.store'

const CHECK_EVERY_MS = 60_000

/**
 * Send DAY_OPENED when the app starts, when it regains focus, and when the
 * game day rolls over at 04:00 while it is open (Technical_Design §5.2).
 * What it changed overnight (a freeze used, a rank at risk) is shown plainly.
 */
export function useDayOpener() {
  useEffect(() => {
    const open = () => {
      const today = gameDay()
      if (useGameStore.getState().game.lastOpenedDay === today) return
      const effects = dispatchGame({ type: 'DAY_OPENED' })
      describeEffects(effects, { today, catalog: CATALOG }).forEach((line) => toast.info(line.text))
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') open()
    }
    open()
    window.addEventListener('focus', open)
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(open, CHECK_EVERY_MS)
    return () => {
      window.removeEventListener('focus', open)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [])
}
