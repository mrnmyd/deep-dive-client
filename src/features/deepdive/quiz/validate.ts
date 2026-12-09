import {
  DIFFICULTIES,
  QUESTION_TYPES,
  type Difficulty,
  type QuestionType,
  type QuizBank,
} from '@/features/deepdive/quiz/schema'
import type { PageHeading } from '@/features/deepdive/utils/headings'

/**
 * Checks on a parsed bank that need its topic and page (Quiz_Authoring §5–7).
 * Pure: the content test supplies the page headings and syllabus facts.
 */

export type { PageHeading }

export type BankContext = {
  /** Topic id taken from the file name. */
  fileTopicId: string
  /** The syllabus entry for the bank's topic, if there is one. */
  topic?: { id: string; paperId: string; moduleId: string }
  /** Headings of the topic page, if the page exists. */
  headings?: PageHeading[]
}

export type BankStats = {
  total: number
  byType: Record<QuestionType, number>
  byDifficulty: Record<Difficulty, number>
  withCode: number
}

export type BankReport = {
  /** Always fail the content test. */
  errors: string[]
  /** Composition rules: warnings while the bank is a draft, errors once reviewed. */
  composition: string[]
  stats: BankStats
  /** H2 sections that need a question and have none (slugs). */
  uncovered: string[]
}

/** H2 sections that frame the page and are not tested directly. */
export const UNTESTED_SECTIONS = ['in-one-line', 'why-interviewers-ask-this']
export const MISTAKES_SECTION = 'common-mistakes'
export const INTERVIEW_SECTION = 'how-to-answer-in-the-interview'

/** "DSA and Java/JS topics" in Quiz_Authoring §5: these need at least 4 code questions. */
export const CODE_HEAVY_PAPERS = ['paper_1_dsa']
export const CODE_HEAVY_MODULES = [
  'module_2_1_java',
  'module_2_2_spring',
  'module_3_0_js_web',
  'module_3_1_react_internals',
  'module_3_2_state_perf',
  'module_3_3_ts_tools',
]
export const BEHAVIOURAL_PAPER = 'paper_6_senior_skills'

export const COMPOSITION = {
  minQuestions: 15,
  maxQuestions: 25,
  /** Allowed share of each difficulty: about 30 / 50 / 20, give or take 10 points. */
  share: { recall: [0.2, 0.4], apply: [0.4, 0.6], analyse: [0.1, 1] },
  minAnalyse: 4,
  maxTrueFalseShare: 0.15,
  minFromMistakes: 3,
  minFromInterview: 3,
  minWithCode: 4,
  /** Behavioural banks are mostly scenario-style single or multi questions. */
  minScenarioShare: 0.6,
} as const

const percent = (value: number) => `${Math.round(value * 100)}%`

/** Map each heading slug to the H2 section it sits in. */
export const sectionOf = (headings: PageHeading[]): Map<string, string> => {
  const owner = new Map<string, string>()
  let currentH2: string | null = null
  headings.forEach((heading) => {
    if (heading.depth === 1) return
    if (heading.depth === 2) currentH2 = heading.slug
    if (currentH2) owner.set(heading.slug, currentH2)
  })
  return owner
}

export function checkBank(bank: QuizBank, context: BankContext): BankReport {
  const errors: string[] = []
  const composition: string[] = []
  const { questions } = bank

  const byType = Object.fromEntries(QUESTION_TYPES.map((type) => [type, 0])) as BankStats['byType']
  const byDifficulty = Object.fromEntries(
    DIFFICULTIES.map((level) => [level, 0])
  ) as BankStats['byDifficulty']
  questions.forEach((question) => {
    byType[question.type] += 1
    byDifficulty[question.difficulty] += 1
  })
  const stats: BankStats = {
    total: questions.length,
    byType,
    byDifficulty,
    withCode: questions.filter((question) => question.code).length,
  }

  if (bank.topic !== context.fileTopicId) {
    errors.push(`topic "${bank.topic}" does not match the file name (${context.fileTopicId})`)
  }
  if (!context.topic) errors.push(`topic "${bank.topic}" is not in the syllabus`)
  if (!context.headings) errors.push(`topic "${bank.topic}" has no study page`)

  const headings = context.headings ?? []
  const owner = sectionOf(headings)
  const sectionCounts = new Map<string, number>()
  questions.forEach((question) => {
    const section = owner.get(question.source)
    if (context.headings && !section) {
      errors.push(
        `${question.id}: source "${question.source}" is not a section heading on the page`
      )
      return
    }
    if (section) sectionCounts.set(section, (sectionCounts.get(section) ?? 0) + 1)
  })

  const total = questions.length
  if (total < COMPOSITION.minQuestions) {
    composition.push(`${total} questions; needs at least ${COMPOSITION.minQuestions}`)
  }
  if (total > COMPOSITION.maxQuestions) {
    composition.push(`${total} questions; the target is at most ${COMPOSITION.maxQuestions}`)
  }

  DIFFICULTIES.forEach((level) => {
    const share = byDifficulty[level] / total
    const [low, high] = COMPOSITION.share[level]
    if (share < low || share > high) {
      composition.push(
        `${level} is ${percent(share)} of the bank; aim for ${percent(low)}–${percent(high)}`
      )
    }
  })
  if (byDifficulty.analyse < COMPOSITION.minAnalyse) {
    composition.push(
      `${byDifficulty.analyse} analyse questions; needs at least ${COMPOSITION.minAnalyse}`
    )
  }
  if (byType.truefalse / total > COMPOSITION.maxTrueFalseShare) {
    composition.push(
      `truefalse is ${percent(byType.truefalse / total)} of the bank; keep it to ${percent(COMPOSITION.maxTrueFalseShare)}`
    )
  }

  const uncovered = headings
    .filter((heading) => heading.depth === 2 && !UNTESTED_SECTIONS.includes(heading.slug))
    .map((heading) => heading.slug)
    .filter((slug) => !sectionCounts.get(slug))
  if (context.headings && uncovered.length > 0) {
    composition.push(`sections with no question: ${uncovered.join(', ')}`)
  }

  const fromMistakes = sectionCounts.get(MISTAKES_SECTION) ?? 0
  if (context.headings && fromMistakes < COMPOSITION.minFromMistakes) {
    composition.push(
      `${fromMistakes} questions from Common mistakes; needs at least ${COMPOSITION.minFromMistakes}`
    )
  }
  const fromInterview = sectionCounts.get(INTERVIEW_SECTION) ?? 0
  if (context.headings && fromInterview < COMPOSITION.minFromInterview) {
    composition.push(
      `${fromInterview} questions from How to answer in the interview; needs at least ${COMPOSITION.minFromInterview}`
    )
  }

  const topic = context.topic
  const codeHeavy =
    topic &&
    (CODE_HEAVY_PAPERS.includes(topic.paperId) || CODE_HEAVY_MODULES.includes(topic.moduleId))
  if (codeHeavy && stats.withCode < COMPOSITION.minWithCode) {
    composition.push(
      `${stats.withCode} questions with code; needs at least ${COMPOSITION.minWithCode}`
    )
  }

  if (topic?.paperId === BEHAVIOURAL_PAPER) {
    const scenario = (byType.single + byType.multi) / total
    if (scenario < COMPOSITION.minScenarioShare) {
      composition.push(
        `single and multi are ${percent(scenario)} of a behavioural bank; aim for at least ${percent(COMPOSITION.minScenarioShare)}`
      )
    }
  }

  return { errors, composition, stats, uncovered: context.headings ? uncovered : [] }
}
