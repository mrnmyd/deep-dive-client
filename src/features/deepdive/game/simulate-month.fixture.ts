import { syllabus } from '@/features/deepdive/data/syllabus'
import { buildCatalog } from './catalog'
import { GAME_CONFIG as config } from './config'
import { addDays } from './day'
import { applyEvent, emptyGameState } from './reducer'
import { nextUp, pathOrder } from './recommend'
import type { GameDay, GameEvent, GameState, QuestionResult } from './types'
import { clearFirstBonus, clearXp, minutesXp, reviewXp } from './xp'

/**
 * Test fixture. Phase 4 "done when" (Roadmap): a whole month driven event by event,
 * checked against what Game_Design says it should produce.
 *
 * The learner works every day of May 2026 except the 10th. Each day they:
 * pass every due review on time; read and clear the next topic on the path,
 * with 45 focused minutes on it; and do whatever today's stretch quest asks.
 */

export const catalog = buildCatalog(syllabus)
export const FOCUS_MINUTES = 45
export const MISSED: GameDay = '2026-05-10'

const at = (day: GameDay, hour: number, minute = 0) => {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date, hour, minute).getTime()
}
const allRight = (total: number): QuestionResult[] =>
  Array.from({ length: total }, (_, index) => ({ questionId: `q${index}`, correct: true }))

export type Expected = {
  read: number
  clear: number
  reviews: number
  problems: number
  minutes: number
  clearedOn: Record<string, GameDay>
}

export function simulateMonth() {
  let state: GameState = emptyGameState()
  const expected: Expected = {
    read: 0,
    clear: 0,
    reviews: 0,
    problems: 0,
    minutes: 0,
    clearedOn: {},
  }
  let clock = 0
  const send = (event: GameEvent, now: number) => {
    // Events within a day are a minute apart, in order.
    clock = Math.max(clock + 60_000, now)
    state = applyEvent(state, event, { now: clock, config, catalog }).state
  }

  for (let day: GameDay = '2026-05-01'; day <= '2026-05-31'; day = addDays(day, 1)) {
    if (day === MISSED) continue
    send({ type: 'DAY_OPENED' }, at(day, 8))
    const quests = state.quests!.items

    // 1. Every due review, passed. The +5 on-time bonus applies on the due day or the day after.
    for (let next = nextUp(state.topics, day, catalog, config); next?.kind === 'review'; ) {
      const mastery = state.topics[next.topicId]
      const late = addDays(mastery.dueDay!, 1) < day
      expected.reviews += reviewXp(mastery.stage, !late, config)
      send(
        {
          type: 'QUIZ_COMPLETED',
          topicId: next.topicId,
          kind: 'review',
          results: allRight(5),
          durationMs: 120_000,
        },
        at(day, 9)
      )
      next = nextUp(state.topics, day, catalog, config)
    }

    // 2. The next topic on the path: read it, focus on it, clear it first time.
    const next = nextUp(state.topics, day, catalog, config)
    if (!next || next.kind === 'review') throw new Error(`nothing to learn on ${day}`)
    const topicId = next.topicId
    const hours = catalog.topics[topicId].estimatedHours
    send({ type: 'TOPIC_READING', topicId }, at(day, 10))
    send({ type: 'FOCUS_MINUTES', minutes: FOCUS_MINUTES, topicId }, at(day, 11))
    send({ type: 'TOPIC_READ_TO_END', topicId }, at(day, 11))
    send(
      {
        type: 'QUIZ_COMPLETED',
        topicId,
        kind: 'clear',
        results: allRight(10),
        durationMs: 600_000,
      },
      at(day, 11)
    )
    expected.read += config.xp.readToEnd
    expected.clear += clearXp(hours, config) + clearFirstBonus(hours, config)
    expected.minutes += minutesXp(FOCUS_MINUTES, config)
    expected.clearedOn[topicId] = day

    // 3. Whatever is left of today's quests.
    const practice = (practiceTopic: string) =>
      send(
        {
          type: 'QUIZ_COMPLETED',
          topicId: practiceTopic,
          kind: 'practice',
          results: allRight(10),
          durationMs: 300_000,
        },
        at(day, 12)
      )
    quests.forEach((quest) => {
      switch (quest.goal.kind) {
        case 'practice-quizzes':
          practice(topicId)
          break
        case 'solve-problem':
          send(
            {
              type: 'PROBLEM_SOLVED',
              problemId: `problem-${day}`,
              difficulty: 'Medium',
              topicId,
            },
            at(day, 13)
          )
          expected.problems += config.xp.problem.Medium
          break
        case 'neglected-paper': {
          const paperId = quest.goal.paperIds[0]
          practice(pathOrder(catalog).find((id) => catalog.topics[id].paperId === paperId)!)
          break
        }
        default:
          // pass-reviews, learn, focus-minutes and perfect-quiz are done by steps 1 and 2.
          break
      }
    })
  }
  return { state, expected }
}
