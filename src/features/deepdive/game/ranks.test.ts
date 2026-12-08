import { describe, expect, test } from 'vitest'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { buildCatalog } from './catalog'
import { GAME_CONFIG as config } from './config'
import { addDays } from './day'
import { eligibleRank, meetsRank, rankChecks, updateRank } from './ranks'
import { emptyGameState } from './reducer'
import { emptyMastery } from './srs'
import type { GameState, TopicMastery } from './types'

const catalog = buildCatalog(syllabus)
const today = '2026-06-01'
const core = catalog.order.filter((id) => catalog.topics[id].tier === 'core')
const optional = catalog.order.filter((id) => catalog.topics[id].tier === 'optional')
const inPaper = (paperId: string) => core.filter((id) => catalog.topics[id].paperId === paperId)

const cleared = (): TopicMastery => ({
  ...emptyMastery(),
  state: 'cleared',
  stage: 1,
  dueDay: addDays(today, 1),
})
const mastered = (dueDay = addDays(today, 10)): TopicMastery => ({
  ...emptyMastery(),
  state: 'mastered',
  stage: 4,
  dueDay,
})
const topicsOf = (ids: string[], make: () => TopicMastery) =>
  Object.fromEntries(ids.map((id) => [id, make()]))

/** The first n core topics of each listed paper, mastered. */
const masteredIn = (perPaper: Record<string, number>) =>
  topicsOf(
    Object.entries(perPaper).flatMap(([paperId, count]) => inPaper(paperId).slice(0, count)),
    mastered
  )

const MID_PAPERS = config.ranks.midPapers

describe('rank requirements', () => {
  test('Junior needs 8 core topics cleared; optional topics do not count', () => {
    expect(meetsRank('junior', topicsOf(core.slice(0, 7), cleared), today, catalog, config)).toBe(
      false
    )
    const withOptional = topicsOf([...core.slice(0, 7), ...optional.slice(0, 3)], cleared)
    expect(meetsRank('junior', withOptional, today, catalog, config)).toBe(false)
    expect(meetsRank('junior', topicsOf(core.slice(0, 8), cleared), today, catalog, config)).toBe(
      true
    )
  })

  test('Mid-level needs 15 mastered with one in each of the first four papers', () => {
    const onePaper = topicsOf(inPaper(MID_PAPERS[0]).slice(0, 15), mastered)
    expect(meetsRank('mid', onePaper, today, catalog, config)).toBe(false)
    expect(rankChecks('mid', onePaper, today, catalog, config).map((check) => check.met)).toEqual([
      true,
      false,
    ])

    const spread = masteredIn({
      [MID_PAPERS[0]]: 6,
      [MID_PAPERS[1]]: 3,
      [MID_PAPERS[2]]: 3,
      [MID_PAPERS[3]]: 3,
    })
    expect(meetsRank('mid', spread, today, catalog, config)).toBe(true)
    expect(eligibleRank(spread, today, catalog, config)).toBe('mid')
  })

  test('rusty mastered topics do not count', () => {
    const spread = masteredIn({
      [MID_PAPERS[0]]: 6,
      [MID_PAPERS[1]]: 3,
      [MID_PAPERS[2]]: 3,
      [MID_PAPERS[3]]: 3,
    })
    const oneRusty = { ...spread, [inPaper(MID_PAPERS[1])[0]]: mastered(addDays(today, -8)) }
    expect(meetsRank('mid', oneRusty, today, catalog, config)).toBe(false)
  })

  test('Principal needs every core topic mastered', () => {
    const all = topicsOf(core, mastered)
    expect(eligibleRank(all, today, catalog, config)).toBe('principal')
    const lowPriority = core.find((id) => catalog.topics[id].priority !== 'high')!
    const missingOne = { ...all, [lowPriority]: cleared() }
    expect(eligibleRank(missingOne, today, catalog, config)).toBe('staff')
    // A high-priority topic left New also blocks Staff.
    const highPriority = core.find((id) => catalog.topics[id].priority === 'high')!
    const missingHigh = { ...all, [highPriority]: emptyMastery() }
    expect(eligibleRank(missingHigh, today, catalog, config)).toBe('senior')
  })
})

describe('updateRank', () => {
  const withTopics = (
    topics: GameState['topics'],
    rank: GameState['rank']['current'] = 'intern'
  ) => {
    const state = emptyGameState()
    return { ...state, topics, rank: { ...state.rank, current: rank } }
  }
  const midTopics = masteredIn({
    [MID_PAPERS[0]]: 6,
    [MID_PAPERS[1]]: 3,
    [MID_PAPERS[2]]: 3,
    [MID_PAPERS[3]]: 3,
  })

  test('promotes straight to the highest rank earned', () => {
    const result = updateRank(withTopics(midTopics), today, catalog, config, {
      allowDemotion: false,
    })
    expect(result.state.rank).toEqual({
      current: 'mid',
      atRiskSince: null,
      history: [{ day: today, rank: 'mid' }],
    })
    expect(result.effects).toEqual([{ type: 'rank-changed', from: 'intern', to: 'mid' }])
  })

  test('below the rank: at risk, then down one step after 7 days', () => {
    const rustyDue = addDays(today, -8)
    const slipped = { ...midTopics, [inPaper(MID_PAPERS[1])[0]]: mastered(rustyDue) }

    const atRisk = updateRank(withTopics(slipped, 'mid'), today, catalog, config, {
      allowDemotion: true,
    })
    expect(atRisk.state.rank.atRiskSince).toBe(today)
    expect(atRisk.effects).toEqual([{ type: 'rank-at-risk', rank: 'mid' }])

    const sixDays = updateRank(atRisk.state, addDays(today, 6), catalog, config, {
      allowDemotion: true,
    })
    expect(sixDays.state.rank.current).toBe('mid')
    expect(sixDays.effects).toEqual([])

    const sevenDays = updateRank(atRisk.state, addDays(today, 7), catalog, config, {
      allowDemotion: true,
    })
    expect(sevenDays.state.rank).toMatchObject({ current: 'junior', atRiskSince: null })
    expect(sevenDays.effects).toEqual([{ type: 'rank-changed', from: 'mid', to: 'junior' }])
  })

  test('meeting the rank again clears the risk', () => {
    const state = withTopics(midTopics, 'mid')
    const risky = { ...state, rank: { ...state.rank, atRiskSince: addDays(today, -3) } }
    const result = updateRank(risky, today, catalog, config, { allowDemotion: true })
    expect(result.state.rank.atRiskSince).toBeNull()
    expect(result.effects).toEqual([])
  })

  test('nothing changes while the rank holds', () => {
    const state = withTopics(midTopics, 'mid')
    expect(updateRank(state, today, catalog, config, { allowDemotion: true }).state).toBe(state)
  })
})
