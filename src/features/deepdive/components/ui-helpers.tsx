import type { ComponentProps, ReactNode } from 'react'
import { CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-normal">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}

export function ProgressBar({
  value,
  className,
  fillClassName,
  label,
  valueText,
}: {
  value: number
  className?: string
  fillClassName?: string
  /** Names the bar for screen readers. Without one the bar is decorative. */
  label?: string
  /** Read instead of the percentage, e.g. "3 of 10". */
  valueText?: string
}) {
  const percent = Math.min(100, Math.max(0, value))
  const semantics = label
    ? {
        role: 'progressbar',
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': Math.round(percent),
        ...(valueText ? { 'aria-valuetext': valueText } : {}),
      }
    : { 'aria-hidden': true }
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-muted', className)} {...semantics}>
      <div
        className={cn('h-full rounded-full transition-all', fillClassName ?? 'bg-primary')}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}

export function StatusBadge({
  label,
  tone,
}: {
  label: string
  tone: 'gray' | 'amber' | 'green' | 'red' | 'blue' | 'purple' | 'teal'
}) {
  const tones = {
    gray: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
    green: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200',
    red: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
    blue: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
    purple: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200',
    teal: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200',
  }

  return (
    <span className={cn('inline-flex rounded-md px-2 py-1 text-xs font-medium', tones[tone])}>
      {label}
    </span>
  )
}

/** A card title that is also a heading, so screen readers can jump between cards. */
export function CardHeading({
  level = 2,
  ...props
}: ComponentProps<typeof CardTitle> & { level?: 2 | 3 }) {
  return <CardTitle role="heading" aria-level={level} {...props} />
}
