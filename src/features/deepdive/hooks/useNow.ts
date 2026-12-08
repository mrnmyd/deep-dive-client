import { useEffect, useState } from 'react'
import { gameDay } from '@/features/deepdive/game/day'

/** The current time, refreshed every `intervalMs`, for countdowns and "due" checks. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])
  return now
}

/** Today's game day (04:00 boundary), refreshed every minute. */
export function useToday(): string {
  return gameDay(useNow(60_000))
}
