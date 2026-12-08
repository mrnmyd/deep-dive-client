import { describe, expect, test } from 'vitest'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { buildCatalog } from './catalog'
import { GAME_CONFIG as config } from './config'
import { addDays } from './day'
import { isOffPath, nextUp, pathOrder } from './recommend'
import { emptyMastery } from './srs'
import type { GameState, TopicMastery } from './types'

const catalog = buildCatalog(syllabus)
const path = pathOrder(catalog)
const today = '2026-05-11'

const state = (topics: GameState['topics']) => topics
const reading = (): TopicMastery => ({ ...emptyMastery(), state: 'reading' })
const cleared = (dueDay: string): TopicMastery => ({
  ...emptyMastery(),
  state: 'cleared',
  stage: 1,
  dueDay,
})

describe('pathOrder', () => {
  test('holds every core topic once and no optional ones', () => {
    const core = catalog.order.filter((id) => catalog.topics[id].tier === 'core')
    expect([...path].sort()).toEqual([...core].sort())
  })

  test('papers follow the path, with DSA last', () => {
    const papers = [...new Set(path.map((id) => catalog.topics[id].paperId))]
    expect(papers).toEqual(catalog.paperPath)
    expect(papers.at(-1)).toBe('paper_1_dsa')
  })

  test('inside a module, high-priority topics come first', () => {
    path.forEach((id, index) => {
      const next = path[index + 1]
      if (!next) return
      const [a, b] = [catalog.topics[id], catalog.topics[next]]
      if (a.moduleId === b.moduleId && a.priority !== 'high') expect(b.priority).not.toBe('high')
    })
  })

  test('inside DSA, every tier-1 topic comes before any tier-2 topic', () => {
    const tiers = path
      .filter((id) => catalog.topics[id].paperId === 'paper_1_dsa')
      .map((id) => catalog.topics[id].dsaTier ?? 1)
    expect(tiers).toEqual([...tiers].sort())
    expect(tiers).toContain(2)
  })
})

describe('nextUp', () => {
  test('starts with the first topic on the path', () => {
    expect(nextUp(state({}), today, catalog, config)).toEqual({ kind: 'start', topicId: path[0] })
  })

  test('a topic being read comes before a new one', () => {
    const result = nextUp(state({ [path[5]]: reading() }), today, catalog, config)
    expect(result).toEqual({ kind: 'continue', topicId: path[5] })
  })

  test('due reviews come first, rusty ones first of all', () => {
    const topics = {
      [path[0]]: cleared(today),
      [path[1]]: cleared(addDays(today, -5)),
      [path[2]]: reading(),
    }
    expect(nextUp(state(topics), today, catalog, config)).toEqual({
      kind: 'review',
      topicId: path[1],
      dueDay: addDays(today, -5),
      rusty: true,
      count: 2,
    })
  })

  test('reviews of topics without a quiz are skipped', () => {
    const noBanks = buildCatalog(syllabus, new Set())
    const result = nextUp(state({ [path[0]]: cleared(today) }), today, noBanks, config)
    expect(result).toEqual({ kind: 'start', topicId: path[1] })
  })

  test('optional topics are never suggested', () => {
    const optional = catalog.order.find((id) => catalog.topics[id].tier === 'optional')!
    const result = nextUp(state({ [optional]: reading() }), today, catalog, config)
    expect(result).toEqual({ kind: 'start', topicId: path[0] })
  })
})

test('a topic in a later paper than the path frontier is off path', () => {
  const dsaTopic = path.at(-1)!
  expect(isOffPath(state({}), dsaTopic, catalog)).toBe(true)
  expect(isOffPath(state({}), path[1], catalog)).toBe(false)
  expect(isOffPath(state({ [dsaTopic]: cleared(addDays(today, 1)) }), dsaTopic, catalog)).toBe(
    false
  )
})
