import { Circle, CircleCheck, Contrast, Star } from 'lucide-react'
import type { TopicStatus } from '@/features/deepdive/game/selectors'
import { statusText } from '@/features/deepdive/game/describe'
import { cn } from '@/lib/utils'

/**
 * Topic state as Game_Design §3 draws it: empty circle, half circle, check,
 * filled star. Rusty fades the icon and adds a rust dot; due adds a blue dot.
 */
export function MasteryIcon({ status, className }: { status: TopicStatus; className?: string }) {
  const Icon = {
    new: Circle,
    reading: Contrast,
    cleared: CircleCheck,
    mastered: Star,
  }[status.state]
  return (
    <span
      className={cn('relative inline-flex shrink-0', className)}
      role="img"
      aria-label={statusText(status)}
      title={statusText(status)}
    >
      <Icon
        aria-hidden
        className={cn(
          'h-4 w-4',
          status.state === 'new' && 'text-muted-foreground/60',
          status.state === 'reading' && 'text-sky-600 dark:text-sky-400',
          status.state === 'cleared' && 'text-green-600 dark:text-green-400',
          status.state === 'mastered' && 'fill-amber-400 text-amber-500',
          status.rusty && 'opacity-40'
        )}
      />
      {(status.rusty || status.due) && (
        <span
          aria-hidden
          className={cn(
            'absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-background',
            status.rusty ? 'bg-orange-700' : 'bg-blue-500'
          )}
        />
      )}
    </span>
  )
}
