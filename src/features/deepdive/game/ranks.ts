import type { GameConfig } from '@/features/deepdive/game/config'
import { daysBetween } from '@/features/deepdive/game/day'
import { isCleared, isRusty } from '@/features/deepdive/game/srs'
import {
  RANKS,
  type Catalog,
  type GameDay,
  type GameEffect,
  type GameState,
  type RankId,
} from '@/features/deepdive/game/types'

/**
 * Ranks measure what you know now (Game_Design §7). They count core topics
 * only, and only Mastered topics that aren't Rusty ("counting mastered").
 * Pure.
 */

type Topics = GameState['topics']

export type RankCheck = { label: string; met: boolean; have: number; need: number }

const coreIds = (catalog: Catalog) =>
  catalog.order.filter((topicId) => catalog.topics[topicId].tier === 'core')

const isCounting = (topics: Topics, topicId: string, today: GameDay, config: GameConfig) => {
  const mastery = topics[topicId]
  return mastery?.state === 'mastered' && !isRusty(mastery, today, config)
}

/** Core topics that are Mastered and not Rusty. */
export const countingMastered = (
  topics: Topics,
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
): string[] => coreIds(catalog).filter((id) => isCounting(topics, id, today, config))

/** Per paper with core topics: counting mastered out of its core topics. */
export const paperMastery = (
  topics: Topics,
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
): Array<{ paperId: string; counting: number; core: number }> =>
  catalog.paperPath
    .map((paperId) => {
      const ids = coreIds(catalog).filter((id) => catalog.topics[id].paperId === paperId)
      return {
        paperId,
        counting: ids.filter((id) => isCounting(topics, id, today, config)).length,
        core: ids.length,
      }
    })
    .filter((paper) => paper.core > 0)

const share = (count: number, total: number) => (total === 0 ? 0 : count / total)

/** The requirements for one rank and how far along each is. Intern has none. */
export function rankChecks(
  rank: RankId,
  topics: Topics,
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
): RankCheck[] {
  const { ranks } = config
  const core = coreIds(catalog)
  const counting = countingMastered(topics, today, catalog, config).length
  const papers = paperMastery(topics, today, catalog, config)

  const coreShare = (target: number): RankCheck => ({
    label: `${Math.round(target * 100)}% of core topics mastered`,
    met: share(counting, core.length) >= target,
    have: counting,
    need: Math.ceil(core.length * target),
  })
  const everyPaper = (target: number): RankCheck => {
    const behind = papers.filter((paper) => share(paper.counting, paper.core) < target)
    return {
      label: `Every paper at least ${Math.round(target * 100)}% mastered`,
      met: behind.length === 0,
      have: papers.length - behind.length,
      need: papers.length,
    }
  }

  switch (rank) {
    case 'intern':
      return []
    case 'junior': {
      const cleared = core.filter((id) => isCleared(topics[id])).length
      return [
        {
          label: `${ranks.juniorClearedTopics} core topics cleared`,
          met: cleared >= ranks.juniorClearedTopics,
          have: cleared,
          need: ranks.juniorClearedTopics,
        },
      ]
    }
    case 'mid': {
      const covered = ranks.midPapers.filter((paperId) =>
        core.some(
          (id) => catalog.topics[id].paperId === paperId && isCounting(topics, id, today, config)
        )
      )
      return [
        {
          label: `${ranks.midMastered} core topics mastered`,
          met: counting >= ranks.midMastered,
          have: counting,
          need: ranks.midMastered,
        },
        {
          label: 'A mastered topic in Backend, Frontend, System Design and Senior Skills',
          met: covered.length === ranks.midPapers.length,
          have: covered.length,
          need: ranks.midPapers.length,
        },
      ]
    }
    case 'senior':
      return [coreShare(ranks.seniorShare), everyPaper(ranks.seniorPaperShare)]
    case 'staff': {
      const high = core.filter((id) => catalog.topics[id].priority === 'high')
      const highCleared = high.filter((id) => isCleared(topics[id])).length
      return [
        coreShare(ranks.staffShare),
        everyPaper(ranks.staffPaperShare),
        {
          label: 'Every high-priority core topic cleared',
          met: highCleared === high.length,
          have: highCleared,
          need: high.length,
        },
      ]
    }
    case 'principal':
      return [
        {
          label: 'Every core topic mastered, none rusty',
          met: counting === core.length,
          have: counting,
          need: core.length,
        },
      ]
  }
}

export const meetsRank = (
  rank: RankId,
  topics: Topics,
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
) => rankChecks(rank, topics, today, catalog, config).every((check) => check.met)

/** The highest rank whose requirements, and those of every rank below it, are met. */
export function eligibleRank(
  topics: Topics,
  today: GameDay,
  catalog: Catalog,
  config: GameConfig
): RankId {
  let best: RankId = 'intern'
  for (const rank of RANKS) {
    if (!meetsRank(rank, topics, today, catalog, config)) break
    best = rank
  }
  return best
}

/**
 * Promote at once when a higher rank is earned. Falling below the current
 * rank puts it at risk; after `demotionDays` still below, it drops one step.
 * Demotion is checked only when a new day opens.
 */
export function updateRank(
  state: GameState,
  today: GameDay,
  catalog: Catalog,
  config: GameConfig,
  { allowDemotion }: { allowDemotion: boolean }
): { state: GameState; effects: GameEffect[] } {
  const { rank } = state
  const index = RANKS.indexOf(rank.current)
  const eligible = eligibleRank(state.topics, today, catalog, config)

  if (RANKS.indexOf(eligible) > index) {
    return {
      state: {
        ...state,
        rank: {
          current: eligible,
          atRiskSince: null,
          history: [...rank.history, { day: today, rank: eligible }],
        },
      },
      effects: [{ type: 'rank-changed', from: rank.current, to: eligible }],
    }
  }

  if (meetsRank(rank.current, state.topics, today, catalog, config)) {
    if (rank.atRiskSince === null) return { state, effects: [] }
    return { state: { ...state, rank: { ...rank, atRiskSince: null } }, effects: [] }
  }

  if (rank.atRiskSince === null) {
    return {
      state: { ...state, rank: { ...rank, atRiskSince: today } },
      effects: [{ type: 'rank-at-risk', rank: rank.current }],
    }
  }

  if (allowDemotion && daysBetween(rank.atRiskSince, today) >= config.ranks.demotionDays) {
    const lower = RANKS[Math.max(0, index - 1)]
    const stillBelow = !meetsRank(lower, state.topics, today, catalog, config)
    return {
      state: {
        ...state,
        rank: {
          current: lower,
          atRiskSince: stillBelow ? today : null,
          history: [...rank.history, { day: today, rank: lower }],
        },
      },
      effects: [{ type: 'rank-changed', from: rank.current, to: lower }],
    }
  }

  return { state, effects: [] }
}
