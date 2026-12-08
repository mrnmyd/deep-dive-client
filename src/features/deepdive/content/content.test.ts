import mermaid from 'mermaid'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { syllabus } from '@/features/deepdive/data/syllabus'
import { parseBank } from '@/features/deepdive/quiz/bank'
import { checkBank, type BankReport } from '@/features/deepdive/quiz/validate'
import { allTopics } from '@/features/deepdive/utils/progress'
import { mermaidBlocks, pageHeadings } from '@/test/markdown'

/**
 * Checks every study page and question bank (Quiz_Authoring §7) and prints
 * a coverage report. Composition rules are warnings for draft banks and
 * errors for reviewed ones.
 */

const raw = (files: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(files).map(([path, text]) => [path.replace(/^.*\/([^/]+)\.\w+$/, '$1'), text])
  )

const pages = raw(
  import.meta.glob<string>('./topics/*.md', { query: '?raw', import: 'default', eager: true })
)
const supplements = raw(
  import.meta.glob<string>('./supplements/*.md', { query: '?raw', import: 'default', eager: true })
)
const banks = raw(
  import.meta.glob<string>('./quizzes/*.yaml', { query: '?raw', import: 'default', eager: true })
)

const topicsById = new Map(allTopics.map((topic) => [topic.id, topic]))
const reports = new Map<string, BankReport & { status: string }>()

describe('study pages', () => {
  test('every syllabus topic has a page, and every page has a topic', () => {
    expect(allTopics.map((topic) => topic.id).filter((id) => !pages[id])).toEqual([])
    expect(Object.keys(pages).filter((id) => !topicsById.has(id))).toEqual([])
  })

  test('every module supplement belongs to a module', () => {
    const moduleIds = new Set(syllabus.flatMap((paper) => paper.modules.map((module) => module.id)))
    expect(Object.keys(supplements).filter((id) => !moduleIds.has(id))).toEqual([])
  })

  describe('mermaid diagrams parse', () => {
    beforeAll(() => mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' }))

    const files = [
      ...Object.entries(pages).map(([id, text]) => [`topics/${id}.md`, text] as const),
      ...Object.entries(supplements).map(([id, text]) => [`supplements/${id}.md`, text] as const),
    ].filter(([, text]) => mermaidBlocks(text).length > 0)

    test.each(files)('%s', async (_file, text) => {
      const failures: string[] = []
      for (const block of mermaidBlocks(text)) {
        try {
          await mermaid.parse(block.source)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          failures.push(`line ${block.line}: ${message.split('\n').slice(0, 2).join(' ')}`)
        }
      }
      expect(failures).toEqual([])
    })
  })
})

describe('question banks', () => {
  test('banks are named after topics', () => {
    expect(Object.keys(banks).filter((id) => !topicsById.has(id))).toEqual([])
  })

  for (const [fileTopicId, text] of Object.entries(banks)) {
    test(`quizzes/${fileTopicId}.yaml`, () => {
      const parsed = parseBank(text)
      expect(parsed.ok ? [] : parsed.errors).toEqual([])
      if (!parsed.ok) return

      const topic = topicsById.get(parsed.bank.topic)
      const page = pages[parsed.bank.topic]
      const report = checkBank(parsed.bank, {
        fileTopicId,
        topic: topic && { id: topic.id, paperId: topic.paperId, moduleId: topic.moduleId },
        headings: page === undefined ? undefined : pageHeadings(page),
      })
      reports.set(fileTopicId, { ...report, status: parsed.bank.status })

      expect(report.errors).toEqual([])
      if (parsed.bank.status === 'reviewed') expect(report.composition).toEqual([])
    })
  }
})

afterAll(() => {
  const lines: string[] = []
  const withBank = allTopics.filter((topic) => banks[topic.id]).length
  lines.push(`Question banks: ${withBank} of ${allTopics.length} topics`)

  for (const [id, report] of reports) {
    const { stats } = report
    const types = Object.entries(stats.byType)
      .filter(([, count]) => count > 0)
      .map(([type, count]) => `${type} ${count}`)
      .join(', ')
    const levels = Object.entries(stats.byDifficulty)
      .map(([level, count]) => `${level} ${count}`)
      .join(', ')
    lines.push(
      `  ${id} (${report.status}): ${stats.total} questions; ${levels}; ${types}; ${stats.withCode} with code`
    )
    report.composition.forEach((issue) =>
      lines.push(`    ${report.status === 'draft' ? 'warning' : 'error'}: ${issue}`)
    )
  }

  const missing = syllabus
    .map((paper) => {
      const topics = paper.modules.flatMap((module) => module.topics)
      const without = topics.filter((topic) => !banks[topic.id]).length
      return without ? `${paper.id} ${without}/${topics.length}` : null
    })
    .filter(Boolean)
  if (missing.length) lines.push(`  Missing banks by paper: ${missing.join(', ')}`)

  console.log(lines.join('\n'))
})
