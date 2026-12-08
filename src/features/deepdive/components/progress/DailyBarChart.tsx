import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { format } from 'date-fns'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { CardHeading } from '@/features/deepdive/components/ui-helpers'
import { dayToDate } from '@/features/deepdive/game/day'
import type { GameDay } from '@/features/deepdive/game/types'

const BAR_COLOR = '#7C3AED'

type DailyBarChartProps = {
  title: string
  /** One bar per day, in order. */
  data: Array<{ day: GameDay; value: number }>
  /** What one unit is, for the tooltip and table ("XP", "reviews"). */
  unit: string
  /** One line under the title, such as a total. */
  summary: string
  /** Shown instead of the chart when every value is 0. */
  emptyText: string
  /** Labels a day in the tooltip and table, e.g. "Today". Defaults to the date. */
  dayLabel?: (day: GameDay) => string
}

const shortDate = (day: GameDay) => format(dayToDate(day), 'MMM d')

/** A single-series bar per day, with a hover tooltip and a table for screen readers. */
export function DailyBarChart({
  title,
  data,
  unit,
  summary,
  emptyText,
  dayLabel = (day) => format(dayToDate(day), 'EEE d MMM'),
}: DailyBarChartProps) {
  const empty = data.every((entry) => entry.value === 0)

  return (
    <Card>
      <CardHeader>
        <CardHeading>{title}</CardHeading>
        <p className="text-sm text-muted-foreground">{summary}</p>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            {emptyText}
          </p>
        ) : (
          <>
            <div className="h-56" aria-hidden>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: -16 }}>
                  <XAxis
                    dataKey="day"
                    stroke="currentColor"
                    className="text-xs text-muted-foreground"
                    tickLine={false}
                    minTickGap={16}
                    tickFormatter={(value) => shortDate(String(value))}
                  />
                  <YAxis
                    allowDecimals={false}
                    stroke="currentColor"
                    className="text-xs text-muted-foreground"
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(127,127,127,0.08)' }}
                    contentStyle={{
                      background: 'var(--popover)',
                      border: '1px solid var(--border)',
                      color: 'var(--popover-foreground)',
                      fontSize: 12,
                    }}
                    labelFormatter={(value) => dayLabel(String(value))}
                    formatter={(value) => [Number(value ?? 0).toLocaleString(), unit]}
                  />
                  <Bar dataKey="value" fill={BAR_COLOR} radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="sr-only">
              <caption>{title}</caption>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">{unit}</th>
                </tr>
              </thead>
              <tbody>
                {data
                  .filter((entry) => entry.value > 0)
                  .map((entry) => (
                    <tr key={entry.day}>
                      <th scope="row">{dayLabel(entry.day)}</th>
                      <td>{entry.value}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </>
        )}
      </CardContent>
    </Card>
  )
}
