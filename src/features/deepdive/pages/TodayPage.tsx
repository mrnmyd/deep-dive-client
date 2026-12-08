import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, CheckCircle2, Circle, Flame, Snowflake } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ROUTES } from '@/constants/routes.constant'
import { CardHeading, ProgressBar } from '@/features/deepdive/components/ui-helpers'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import { addDays, daysBetween, dayToDate } from '@/features/deepdive/game/day'
import {
  dueText,
  questProgressText,
  questSlotLabel,
  questText,
  RANK_LABELS,
} from '@/features/deepdive/game/describe'
import { dueReviews } from '@/features/deepdive/game/selectors'
import { isRusty } from '@/features/deepdive/game/srs'
import { levelProgress } from '@/features/deepdive/game/xp'
import { useSettings } from '@/features/deepdive/hooks/useDeepDive'
import { useNextUp } from '@/features/deepdive/hooks/useGameViews'
import { useToday } from '@/features/deepdive/hooks/useNow'
import { useGame } from '@/features/deepdive/store/game.store'
import { nextUpTarget, quizPath } from '@/features/deepdive/utils/links'
import { cn } from '@/lib/utils'

const paperTitles = new Map(syllabus.map((paper) => [paper.id, paper.title.split(' — ')[0]]))
const paperTitle = (paperId: string) => paperTitles.get(paperId) ?? paperId
const topicTitle = (topicId: string) => CATALOG.topics[topicId]?.title ?? topicId

/** `/`: the home screen (Game_Design §11). */
export function TodayPage() {
  const { settings } = useSettings()
  const today = useToday()
  const date = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(dayToDate(today))

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">
          {settings.userName ? `Today, ${settings.userName}` : 'Today'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{date}</p>
      </header>
      <RankAtRisk today={today} />
      <div className="grid gap-4 sm:grid-cols-3">
        <LevelCard />
        <StreakCard />
        <RankCard />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <NextUpCard />
          <QuestsCard today={today} />
        </div>
        <ReviewsCard today={today} />
      </div>
    </div>
  )
}

function LevelCard() {
  const total = useGame((game) => game.xp.total)
  const { level, into, span, toNext } = levelProgress(total, GAME_CONFIG)
  return (
    <Card>
      <CardContent className="space-y-2 pt-6">
        <h2 className="text-sm text-muted-foreground">Level</h2>
        <p className="text-3xl font-semibold tabular-nums">{level}</p>
        <ProgressBar
          value={(into / span) * 100}
          label={`Level ${level} progress`}
          valueText={`${toNext.toLocaleString()} XP to level ${level + 1}`}
        />
        <p className="text-xs text-muted-foreground">
          {total.toLocaleString()} XP · {toNext.toLocaleString()} to level {level + 1}
        </p>
      </CardContent>
    </Card>
  )
}

function StreakCard() {
  const streak = useGame((game) => game.streak)
  return (
    <Card>
      <CardContent className="space-y-2 pt-6">
        <h2 className="text-sm text-muted-foreground">Streak</h2>
        <p className="flex items-center gap-2 text-3xl font-semibold tabular-nums">
          <Flame className="h-6 w-6 text-amber-500" aria-hidden />
          {streak.current} {streak.current === 1 ? 'day' : 'days'}
        </p>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          {Array.from({ length: GAME_CONFIG.streak.maxFreezes }, (_, index) => (
            <Snowflake
              key={index}
              aria-hidden
              className={cn(
                'h-3.5 w-3.5',
                index < streak.freezes ? 'text-sky-500' : 'text-muted-foreground/30'
              )}
            />
          ))}
          <span className="ml-1">
            {streak.freezes} of {GAME_CONFIG.streak.maxFreezes} freezes · longest {streak.longest}
          </span>
        </p>
      </CardContent>
    </Card>
  )
}

function RankCard() {
  const rank = useGame((game) => game.rank.current)
  return (
    <Card>
      <CardContent className="space-y-2 pt-6">
        <h2 className="text-sm text-muted-foreground">Rank</h2>
        <p className="text-3xl font-semibold">{RANK_LABELS[rank]}</p>
        <Link to={ROUTES.PROFILE} className="text-xs text-primary hover:underline">
          What the next rank needs
        </Link>
      </CardContent>
    </Card>
  )
}

/** "Rank at risk" with the rusty topics to review (Game_Design §7). */
function RankAtRisk({ today }: { today: string }) {
  const rank = useGame((game) => game.rank)
  const topics = useGame((game) => game.topics)
  const rusty = useMemo(
    () =>
      CATALOG.order.filter(
        (id) => CATALOG.topics[id].tier === 'core' && isRusty(topics[id], today, GAME_CONFIG)
      ),
    [topics, today]
  )
  if (!rank.atRiskSince) return null
  const dropsOn = addDays(rank.atRiskSince, GAME_CONFIG.ranks.demotionDays)
  const daysLeft = Math.max(0, daysBetween(today, dropsOn))

  return (
    <section
      aria-labelledby="rank-at-risk"
      className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <h2 id="rank-at-risk" className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4" aria-hidden />
        Your {RANK_LABELS[rank.current]} rank is at risk
      </h2>
      <p className="mt-1">
        You are below its requirements. Get back above them{' '}
        {daysLeft === 0 ? 'today' : `within ${daysLeft} day${daysLeft === 1 ? '' : 's'}`} to keep
        it.
        {rusty.length > 0 && ' Passing the reviews of these rusty topics is the quickest way:'}
      </p>
      {rusty.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {rusty.slice(0, 8).map((id) => (
            <li key={id}>
              <Link
                to={quizPath(id, 'review')}
                className="inline-block rounded-md border border-amber-400 px-2 py-1 hover:bg-amber-100 dark:hover:bg-amber-900"
              >
                {topicTitle(id)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function NextUpCard() {
  const next = useNextUp()
  if (!next) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm">
          Every core topic is cleared and nothing is due. Practice any topic, or explore the
          optional ones.
        </CardContent>
      </Card>
    )
  }
  const { to, verb, title } = nextUpTarget(next)
  return (
    <Card>
      <CardHeader>
        <CardHeading>Next up</CardHeading>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{verb}</p>
          <p className="truncate text-lg font-medium">{title}</p>
        </div>
        <Button asChild>
          <Link to={to}>
            {next.kind === 'review' ? 'Review' : next.kind === 'continue' ? 'Continue' : 'Start'}
            <ArrowRight />
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

function QuestsCard({ today }: { today: string }) {
  const quests = useGame((game) => game.quests)
  const items = quests?.day === today ? quests.items : []
  const done = items.filter((quest) => quest.done).length

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardHeading>Today's quests</CardHeading>
        {items.length > 0 && (
          <span className="text-sm text-muted-foreground">
            {done} of {items.length} done
          </span>
        )}
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Today's quests appear in a moment.</p>
        ) : (
          <ul className="space-y-4">
            {items.map((quest) => (
              <li key={quest.slot} className="flex gap-3">
                {quest.done ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" aria-hidden />
                ) : (
                  <Circle
                    className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground/50"
                    aria-hidden
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {questSlotLabel(quest.slot)}
                    {quest.done && <span className="sr-only">, done</span>}
                  </p>
                  <p className="text-sm">{questText(quest, paperTitle)}</p>
                  <div className="flex items-center gap-3">
                    <ProgressBar
                      value={(quest.progress / quest.target) * 100}
                      label={questSlotLabel(quest.slot)}
                      valueText={questProgressText(quest)}
                      className="flex-1"
                      fillClassName={quest.done ? 'bg-green-600' : undefined}
                    />
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {questProgressText(quest)}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {quests?.day === today && quests.bonusAwarded && (
          <p className="mt-4 text-sm font-medium text-green-700 dark:text-green-400">
            All done for today. The streak counts this day.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function ReviewsCard({ today }: { today: string }) {
  const topics = useGame((game) => game.topics)
  const due = useMemo(() => dueReviews(topics, today, CATALOG, GAME_CONFIG), [topics, today])
  const ready = due.filter((review) => CATALOG.topics[review.topicId].hasQuiz)
  const waiting = due.length - ready.length

  return (
    <Card>
      <CardHeader>
        <CardHeading>Reviews due</CardHeading>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-3xl font-semibold tabular-nums">{ready.length}</p>
        {ready.length > 0 ? (
          <>
            <ul className="space-y-1 text-sm">
              {ready.slice(0, 6).map((review) => (
                <li key={review.topicId} className="flex justify-between gap-3">
                  <span className="truncate">{topicTitle(review.topicId)}</span>
                  <span
                    className={cn(
                      'shrink-0 text-xs text-muted-foreground',
                      review.rusty && 'text-amber-700 dark:text-amber-300'
                    )}
                  >
                    {review.rusty
                      ? 'rusty'
                      : review.overdue > 0
                        ? dueText(review.dueDay, today)
                        : 'today'}
                  </span>
                </li>
              ))}
              {ready.length > 6 && (
                <li className="text-xs text-muted-foreground">and {ready.length - 6} more</li>
              )}
            </ul>
            <Button asChild className="w-full">
              <Link to={ROUTES.REVIEW}>Start reviews</Link>
            </Button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing to review today.</p>
        )}
        {waiting > 0 && (
          <p className="text-xs text-muted-foreground">
            {waiting} more due topic{waiting === 1 ? ' has' : 's have'} no quiz yet.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
