import { parse } from 'yaml'
import { bankSchema, type QuizBank } from '@/features/deepdive/quiz/schema'

export type BankParseResult = { ok: true; bank: QuizBank } | { ok: false; errors: string[] }

const formatKeys = (keys: readonly PropertyKey[]) =>
  keys
    .map((key, position) =>
      typeof key === 'number' ? `[${key}]` : position ? `.${String(key)}` : String(key)
    )
    .join('')

/** Readable location for an issue: "question 4 (kadane-complexity) › choices[1]". */
const describePath = (path: readonly PropertyKey[], data: unknown): string => {
  if (path[0] === 'questions' && typeof path[1] === 'number') {
    const questions = (data as { questions?: unknown } | null)?.questions
    const question = Array.isArray(questions) ? questions[path[1]] : undefined
    const id = (question as { id?: unknown } | undefined)?.id
    const label = `question ${path[1] + 1}${typeof id === 'string' ? ` (${id})` : ''}`
    const rest = formatKeys(path.slice(2))
    return rest ? `${label} › ${rest}` : label
  }
  return formatKeys(path) || 'bank'
}

/** Parse a bank's YAML and check it against the schema. */
export function parseBank(source: string): BankParseResult {
  let data: unknown
  try {
    data = parse(source, { uniqueKeys: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, errors: [`YAML: ${message.split('\n')[0]}`] }
  }

  const result = bankSchema.safeParse(data)
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.map(
        (issue) => `${describePath(issue.path, data)}: ${issue.message}`
      ),
    }
  }
  return { ok: true, bank: result.data }
}
