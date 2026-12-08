import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Circle } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ROUTES } from '@/constants/routes.constant'
import { CardHeading, PageHeader, ProgressBar } from '@/features/deepdive/components/ui-helpers'
import { CumulativeSolvedChart } from '@/features/deepdive/components/progress/CumulativeSolvedChart'
import { DailyBarChart } from '@/features/deepdive/components/progress/DailyBarChart'
import { HeatmapChart } from '@/features/deepdive/components/progress/HeatmapChart'
import { PatternCoverageChart } from '@/features/deepdive/components/progress/PatternCoverageChart'
import { TopicStatusDonut } from '@/features/deepdive/components/progress/TopicStatusDonut'
import { WeeklyBlocksTable } from '@/features/deepdive/components/progress/WeeklyBlocksTable'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import { dueText, RANK_LABELS } from '@/features/deepdive/game/describe'
import { paperMastery, rankChecks } from '@/features/deepdive/game/ranks'
import { reviewForecast, xpHistory } from '@/features/deepdive/game/selectors'
import { isCleared } from '@/features/deepdive/game/srs'
import { RANKS, type GameDay } from '@/features/deepdive/game/types'
import { levelProgress } from '@/features/deepdive/game/xp'
import { useDailyLog, useProblemTracker } from '@/features/deepdive/hooks/useDeepDive'
import { useToday } from '@/features/deepdive/hooks/useNow'
import { useGame } from '@/features/deepdive/store/game.store'
import { cn } from '@/lib/utils'

const paperTitles = new Map(syllabus.map((paper) => [paper.id, paper.title.split(' — ')[0]]))

/** `/profile`: rank, XP, mastery and history (Game_Design §11). */
export function ProfilePage() {
  const today = useToday()
  const topics = useGame((game) => game.topics)
  const daily = useGame((game) => game.xp.daily)
  const total = useGame((game) => game.xp.total)
  const problemTracker = useProblemTracker()
  const dailyLog = useDailyLog()
  const { level } = levelProgress(total, GAME_CONFIG)

  const history = useMemo(
    () => xpHistory(daily, today).map(({ day, xp }) => ({ day, value: xp })),
    [daily, today]
  )
  const forecast = useMemo(
    () => reviewForecast(topics, today, CATALOG).map(({ day, count }) => ({ day, value: count })),
    [topics, today]
  )
  const xp30 = history.reduce((sum, entry) => sum + entry.value, 0)
  const due14 = forecast.reduce((sum, entry) => sum + entry.value, 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        description={`Level ${level} · ${total.toLocaleString()} XP. What you know now, and how you got here.`}
      />

      <RankLadder today={today} />

      <div className="grid gap-6 lg:grid-cols-2">
        <DailyBarChart
          title="XP, last 30 days"
          data={history}
          unit="XP"
          summary={`${xp30.toLocaleString()} XP in the last 30 days`}
          emptyText="Read, pass quizzes or log focus time to earn XP."
        />
        <DailyBarChart
          title="Reviews due, next 14 days"
          data={forecast}
          unit="Reviews"
          summary={
            due14 === 0
              ? 'No reviews due in the next 14 days'
              : `${due14} review${due14 === 1 ? '' : 's'} due in the next 14 days, ${forecast[0].value} today`
          }
          emptyText="Cleared topics come back for review here."
          dayLabel={(day) => capitalize(dueText(day, today))}
        />
      </div>

      <MasteryByPaper today={today} />

      <HeatmapChart dailyLog={dailyLog.dailyLog} />

      <div className="grid gap-6 lg:grid-cols-2">
        <TopicStatusDonut topics={topics} />
        <CumulativeSolvedChart progress={problemTracker.progress} />
        <PatternCoverageChart progress={problemTracker.progress} />
      </div>

      <WeeklyBlocksTable dailyLog={dailyLog.dailyLog} />
    </div>
  )
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Every rank, the current one marked, and the checklist for the next (Game_Design §7). */
function RankLadder({ today }: { today: GameDay }) {
  const rank = useGame((game) => game.rank)
  const topics = useGame((game) => game.topics)
  const index = RANKS.indexOf(rank.current)
  const next = RANKS[index + 1]
  const checks = useMemo(
    () => (next ? rankChecks(next, topics, today, CATALOG, GAME_CONFIG) : []),
    [next, topics, today]
  )

  return (
    <Card>
      <CardHeader>
        <CardHeading>Rank</CardHeading>
      </CardHeader>
      <CardContent className="space-y-5">
        <ol className="flex flex-wrap gap-2" aria-label="Rank ladder">
          {RANKS.map((id, position) => (
            <li
              key={id}
              aria-current={id === rank.current ? 'step' : undefined}
              className={cn(
                'rounded-full border px-3 py-1 text-sm',
                id === rank.current &&
                  'border-primary bg-primary font-medium text-primary-foreground',
                position < index && 'text-foreground',
                position > index && 'text-muted-foreground'
              )}
            >
              {RANK_LABELS[id]}
            </li>
          ))}
        </ol>

        {next ? (
          <section aria-labelledby="next-rank">
            <h3 id="next-rank" className="text-sm font-medium">
              To reach {RANK_LABELS[next]}
            </h3>
            <ul className="mt-2 space-y-2">
              {checks.map((check) => (
                <li key={check.label} className="flex items-start gap-2 text-sm">
                  {check.met ? (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      aria-hidden
                    />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <span>
                    {check.label}{' '}
                    <span className="text-muted-foreground">
                      ({check.met ? 'done' : `${check.have} of ${check.need}`})
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Mastered topics count only while they aren't rusty. Keep up with{' '}
              <Link to={ROUTES.REVIEW} className="text-primary hover:underline">
                reviews
              </Link>{' '}
              to hold your rank.
            </p>
          </section>
        ) : (
          <p className="text-sm">
            You hold the top rank. Keep every core topic mastered and none rusty to stay here.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

/** Core topics only: mastered (not rusty) and cleared, per paper (Game_Design §8). */
function MasteryByPaper({ today }: { today: GameDay }) {
  const topics = useGame((game) => game.topics)
  const rows = useMemo(
    () =>
      paperMastery(topics, today, CATALOG, GAME_CONFIG).map((paper) => {
        const cleared = CATALOG.order.filter(
          (id) =>
            CATALOG.topics[id].paperId === paper.paperId &&
            CATALOG.topics[id].tier === 'core' &&
            isCleared(topics[id])
        ).length
        return { ...paper, cleared }
      }),
    [topics, today]
  )

  return (
    <Card>
      <CardHeader>
        <CardHeading>Mastery by paper</CardHeading>
        <p className="text-sm text-muted-foreground">Core topics only.</p>
      </CardHeader>
      <CardContent>
        <ul className="space-y-4">
          {rows.map((row) => {
            const percent = Math.round((row.counting / row.core) * 100)
            return (
              <li key={row.paperId}>
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{paperTitles.get(row.paperId) ?? row.paperId}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {percent}% mastered · {row.counting} mastered, {row.cleared} cleared of{' '}
                    {row.core}
                  </span>
                </div>
                <ProgressBar
                  value={percent}
                  label={`${paperTitles.get(row.paperId) ?? row.paperId} mastery`}
                />
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
