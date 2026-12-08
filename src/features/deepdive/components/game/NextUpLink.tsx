import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import type { NextUp } from '@/features/deepdive/game/recommend'
import { nextUpTarget } from '@/features/deepdive/utils/links'
import { cn } from '@/lib/utils'

/** The compact Next up link in the reader's top bar (Game_Design §8). */
export function NextUpLink({ next, className }: { next: NextUp | null; className?: string }) {
  if (!next) return null
  const { to, verb, title } = nextUpTarget(next)
  return (
    <Link
      to={to}
      title={`Next up: ${verb} ${title}`}
      className={cn(
        'flex min-w-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs hover:bg-muted',
        className
      )}
    >
      <span className="shrink-0 text-muted-foreground">Next up:</span>
      <span className="shrink-0 font-medium">{verb}</span>
      <span className="truncate">{title}</span>
      <ArrowRight className="h-3 w-3 shrink-0" aria-hidden />
    </Link>
  )
}
