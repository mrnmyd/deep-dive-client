/**
 * Every tunable number from docs/Game_Design.md, in one place. Nothing
 * else in the code hard-codes these values (Technical_Design §4).
 */

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

export const GAME_CONFIG = deepFreeze({
  /** Game_Design §4 */
  quiz: {
    clear: { size: 10, passMark: 0.8, mix: { recall: 3, apply: 5, analyse: 2 } },
    review: { size: 5, passMark: 0.8, minAnalyse: 1 },
    practice: { size: 10, mix: { recall: 3, apply: 5, analyse: 2 } },
    /** After a failed clear quiz, the next clear attempt opens after this long. */
    clearRetryCooldownMs: 30 * 60 * 1000,
  },

  /** Game_Design §3: when a topic counts as Reading. */
  reading: { scrollShare: 0.25, minutes: 3 },

  /** Game_Design §5 */
  srs: {
    /** Days until the next review, for stages 1–6. */
    intervals: [1, 3, 7, 16, 35, 90],
    masteredStage: 4,
    maxStage: 6,
    /** Stages lost on a failed review (never below 1); the next review is tomorrow. */
    failDrop: 2,
    /**
     * A review turns rusty once it is overdue by at least max(rustyMinDays,
     * half its interval) days. "At least" matches the worked example: a
     * 16-day interval turns rusty 8 days after its due day.
     */
    rustyMinDays: 3,
  },

  /** Game_Design §6 */
  xp: {
    readToEnd: 10,
    clearPerEstimatedHour: 20,
    clearFirstAttemptBonus: 0.25,
    reviewBase: 10,
    reviewPerStage: 5,
    /** Paid when the review is passed on its due day or the day after. */
    reviewOnTimeBonus: 5,
    reviewFail: 2,
    mastered: 100,
    quest: 20,
    allQuests: 30,
    problem: { Easy: 10, Medium: 15, Hard: 25 },
    focusMinutesPerXp: 5,
    focusXpPerDayCap: 24,
    streakMilestones: { 7: 50, 30: 250, 100: 1000 } as Record<number, number>,
    /** Repeating ledger ids older than this are folded into the daily totals. */
    ledgerCompactDays: 180,
  },

  /** Game_Design §6.2: total XP to reach level n is levelBase × n × (n − 1). */
  level: { base: 50 },

  /** Game_Design §7 */
  ranks: {
    juniorClearedTopics: 8,
    midMastered: 15,
    /** Mid-level needs one counting-mastered topic in each of these papers. */
    midPapers: [
      'paper_2_backend_java',
      'paper_3_frontend_react',
      'paper_4_system_design',
      'paper_6_senior_skills',
    ],
    seniorShare: 0.5,
    seniorPaperShare: 0.4,
    staffShare: 0.8,
    staffPaperShare: 0.7,
    /** Days below a rank's requirements before it drops one step. */
    demotionDays: 7,
  },

  /** Game_Design §9 */
  quests: {
    intensity: {
      light: { reviewCap: 5, learnMinutes: 20, stretch: false },
      standard: { reviewCap: 8, learnMinutes: 30, stretch: true },
      intense: { reviewCap: 12, learnMinutes: 60, stretch: true },
    },
    stretchFocusMinutes: 45,
    untouchedPaperDays: 7,
    fallbackPracticeQuizzes: 2,
  },

  /** Game_Design §10 */
  streak: { freezeEveryDays: 7, maxFreezes: 2 },

  attemptsCap: 300,
})

export type GameConfig = typeof GAME_CONFIG
export type Intensity = keyof GameConfig['quests']['intensity']
