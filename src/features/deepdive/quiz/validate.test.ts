import { describe, expect, test } from 'vitest'
import type { QuizBank, QuizQuestion } from './schema'
import { checkBank, sectionOf, type BankContext, type PageHeading } from './validate'

const headings: PageHeading[] = [
  { depth: 1, text: 'Title', slug: 'title' },
  { depth: 2, text: 'In one line', slug: 'in-one-line' },
  { depth: 2, text: 'Why interviewers ask this', slug: 'why-interviewers-ask-this' },
  { depth: 2, text: 'Hashing', slug: 'hashing' },
  { depth: 3, text: 'Collisions', slug: 'collisions' },
  { depth: 2, text: 'Common mistakes', slug: 'common-mistakes' },
  { depth: 2, text: 'How to answer in the interview', slug: 'how-to-answer-in-the-interview' },
  { depth: 2, text: 'Words to know', slug: 'words-to-know' },
]

const context = (overrides: Partial<BankContext> = {}): BankContext => ({
  fileTopicId: 'topic_x',
  topic: { id: 'topic_x', paperId: 'paper_4_system_design', moduleId: 'module_4_1' },
  headings,
  ...overrides,
})

let counter = 0
const question = (
  source: string,
  difficulty: QuizQuestion['difficulty'],
  extra: Partial<QuizQuestion> = {}
): QuizQuestion =>
  ({
    id: `q-${(counter += 1)}`,
    type: 'single',
    difficulty,
    source,
    prompt: 'Pick one',
    choices: ['a', 'b', 'c'],
    answer: 0,
    explanation: 'Because.',
    ...extra,
  }) as QuizQuestion

/** 20 questions: 6 recall, 10 apply, 4 analyse, every section covered. */
const goodBank = (): QuizBank => ({
  topic: 'topic_x',
  status: 'draft',
  questions: [
    ...['hashing', 'collisions', 'words-to-know', 'hashing', 'collisions', 'words-to-know'].map(
      (source) => question(source, 'recall')
    ),
    ...['hashing', 'collisions', 'hashing', 'collisions'].map((source) =>
      question(source, 'apply')
    ),
    ...['common-mistakes', 'common-mistakes', 'common-mistakes'].map((source) =>
      question(source, 'apply')
    ),
    ...['how-to-answer-in-the-interview', 'how-to-answer-in-the-interview'].map((source) =>
      question(source, 'apply')
    ),
    question('how-to-answer-in-the-interview', 'apply'),
    ...['hashing', 'collisions', 'hashing', 'collisions'].map((source) =>
      question(source, 'analyse')
    ),
  ],
})

describe('checkBank', () => {
  test('a well-made bank has no errors or composition issues', () => {
    const report = checkBank(goodBank(), context())
    expect(report.errors).toEqual([])
    expect(report.composition).toEqual([])
    expect(report.stats).toMatchObject({
      total: 20,
      byDifficulty: { recall: 6, apply: 10, analyse: 4 },
    })
  })

  test('the file name, syllabus and page must agree', () => {
    const report = checkBank(goodBank(), context({ fileTopicId: 'topic_y', topic: undefined }))
    expect(report.errors).toEqual([
      'topic "topic_x" does not match the file name (topic_y)',
      'topic "topic_x" is not in the syllabus',
    ])
    expect(checkBank(goodBank(), context({ headings: undefined })).errors).toEqual([
      'topic "topic_x" has no study page',
    ])
  })

  test('a source must be a section heading on the page', () => {
    const bank = goodBank()
    bank.questions[0] = question('hashing-old-name', 'recall')
    bank.questions[1] = question('title', 'recall')
    const errors = checkBank(bank, context()).errors
    expect(errors).toHaveLength(2)
    expect(errors[0]).toMatch(/"hashing-old-name" is not a section heading/)
  })

  test('an H3 counts towards its H2 section', () => {
    expect(sectionOf(headings).get('collisions')).toBe('hashing')
  })

  test('reports uncovered sections and thin mistakes and interview coverage', () => {
    const bank = goodBank()
    bank.questions = bank.questions.filter(
      (item) => item.source !== 'words-to-know' && item.source !== 'common-mistakes'
    )
    const report = checkBank(bank, context())
    expect(report.uncovered).toEqual(['common-mistakes', 'words-to-know'])
    expect(report.composition).toContain('0 questions from Common mistakes; needs at least 3')
  })

  test('reports size, mix and true/false share', () => {
    const bank: QuizBank = {
      topic: 'topic_x',
      status: 'draft',
      questions: Array.from({ length: 10 }, () =>
        question('hashing', 'recall', {
          type: 'truefalse',
          answer: true,
          choices: undefined,
        } as Partial<QuizQuestion>)
      ),
    }
    const issues = checkBank(bank, context()).composition.join('\n')
    expect(issues).toMatch(/10 questions; needs at least 15/)
    expect(issues).toMatch(/recall is 100% of the bank/)
    expect(issues).toMatch(/0 analyse questions/)
    expect(issues).toMatch(/truefalse is 100%/)
  })

  test('code-heavy topics need 4 code questions', () => {
    const javaTopic = context({
      topic: { id: 'topic_x', paperId: 'paper_2_backend_java', moduleId: 'module_2_1_java' },
    })
    expect(checkBank(goodBank(), javaTopic).composition).toEqual([
      '0 questions with code; needs at least 4',
    ])
  })

  test('behavioural banks are mostly single or multi', () => {
    const bank = goodBank()
    bank.questions = bank.questions.map((item, position) =>
      position < 10 ? ({ ...item, type: 'fill', accept: ['x'] } as QuizQuestion) : item
    )
    const behavioural = context({
      topic: { id: 'topic_x', paperId: 'paper_6_senior_skills', moduleId: 'module_6_1' },
    })
    expect(checkBank(bank, behavioural).composition.join()).toMatch(/single and multi are 50%/)
  })
})
