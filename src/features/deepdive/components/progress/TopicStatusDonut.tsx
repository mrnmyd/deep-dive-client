import { useMemo } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { STATE_LABELS } from '@/features/deepdive/game/describe'
import type { GameState, MasteryState } from '@/features/deepdive/game/types'

const COLORS: Record<MasteryState, string> = {
  new: '#9CA3AF',
  reading: '#0EA5E9',
  cleared: '#10B981',
  mastered: '#F59E0B',
}

const LABELS = STATE_LABELS

/** Topics by state (Game_Design §3). */
export function TopicStatusDonut({ topics }: { topics: GameState['topics'] }) {
  const stats = useMemo(() => {
    const counts: Record<MasteryState, number> = { new: 0, reading: 0, cleared: 0, mastered: 0 }
    CATALOG.order.forEach((id) => {
      counts[topics[id]?.state ?? 'new'] += 1
    })
    return counts
  }, [topics])
  const total = CATALOG.order.length
  const done = stats.cleared + stats.mastered

  const data = (Object.entries(stats) as Array<[MasteryState, number]>)
    .filter(([, count]) => count > 0)
    .map(([status, count]) => ({ status, count, color: COLORS[status], label: LABELS[status] }))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Topic status</CardTitle>
      </CardHeader>
      <CardContent>
        {done + stats.reading === 0 ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            No topic activity yet.
          </p>
        ) : (
          <div className="grid items-center gap-3 sm:grid-cols-[160px_1fr]">
            <div className="relative h-40">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={50}
                    outerRadius={70}
                    stroke="var(--border)"
                    strokeWidth={1}
                  >
                    {data.map((entry) => (
                      <Cell key={entry.status} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: 'var(--popover)',
                      border: '1px solid var(--border)',
                      fontSize: 12,
                    }}
                    formatter={(value, name) => [`${Number(value ?? 0)} topics`, String(name)]}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-semibold tabular-nums">
                  {done}/{total}
                </span>
                <span className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">
                  cleared
                </span>
              </div>
            </div>
            <ul className="space-y-1.5 text-sm">
              {data.map((entry) => (
                <li key={entry.status} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: entry.color }}
                    />
                    {entry.label}
                  </span>
                  <span className="tabular-nums text-muted-foreground">{entry.count}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
