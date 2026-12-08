import { z } from 'zod'

/**
 * Question bank format. See docs/Quiz_Authoring.md §3–4. Shared by the
 * content test and, later, by the quiz page when it loads a bank.
 */

export const QUESTION_TYPES = ['single', 'multi', 'truefalse', 'order', 'fill', 'output'] as const
export const DIFFICULTIES = ['recall', 'apply', 'analyse'] as const
export const BANK_STATUSES = ['draft', 'reviewed'] as const

const kebabId = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be kebab-case (a-z, 0-9 and single dashes)')
const text = z.string().trim().min(1, 'must not be empty')
const index = z.int().nonnegative()

const code = z.strictObject({ lang: text, text })

const base = {
  id: kebabId,
  difficulty: z.enum(DIFFICULTIES),
  source: text,
  prompt: text,
  code: code.optional(),
  explanation: text,
}

/** single, multi and output: 3–5 options. */
const options = z.array(text).min(3, 'needs 3–5 choices').max(5, 'needs 3–5 choices')

const single = z.strictObject({
  ...base,
  type: z.literal('single'),
  choices: options,
  answer: index,
})
const output = z.strictObject({
  ...base,
  type: z.literal('output'),
  code,
  choices: options,
  answer: index,
})
const multi = z.strictObject({
  ...base,
  type: z.literal('multi'),
  choices: options,
  answer: z.array(index).min(2, 'multi needs at least 2 correct answers'),
})
const truefalse = z.strictObject({ ...base, type: z.literal('truefalse'), answer: z.boolean() })
/** The choices are written in the correct order; the app shuffles them. */
const order = z.strictObject({
  ...base,
  type: z.literal('order'),
  choices: z
    .array(text)
    .min(3, 'order needs at least 3 items')
    .max(7, 'order takes at most 7 items'),
})
const fill = z.strictObject({ ...base, type: z.literal('fill'), accept: z.array(text).min(1) })

const BANNED_CHOICE = /^(all|none) of the above\.?$/i
const normalise = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()

export const questionSchema = z
  .discriminatedUnion('type', [single, multi, truefalse, order, fill, output])
  .superRefine((question, ctx) => {
    if ('choices' in question) {
      const seen = new Set<string>()
      question.choices.forEach((choice, position) => {
        if (BANNED_CHOICE.test(choice.trim())) {
          ctx.addIssue({
            code: 'custom',
            path: ['choices', position],
            message: `"${choice}" is not allowed (Quiz_Authoring §4)`,
          })
        }
        const key = normalise(choice)
        if (seen.has(key)) {
          ctx.addIssue({ code: 'custom', path: ['choices', position], message: 'duplicate choice' })
        }
        seen.add(key)
      })
    }

    if (question.type === 'single' || question.type === 'output') {
      if (question.answer >= question.choices.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['answer'],
          message: `answer ${question.answer} is out of range (${question.choices.length} choices)`,
        })
      }
    }

    if (question.type === 'multi') {
      question.answer.forEach((value, position) => {
        if (value >= question.choices.length) {
          ctx.addIssue({
            code: 'custom',
            path: ['answer', position],
            message: `answer ${value} is out of range (${question.choices.length} choices)`,
          })
        }
      })
      if (new Set(question.answer).size !== question.answer.length) {
        ctx.addIssue({ code: 'custom', path: ['answer'], message: 'answer lists a choice twice' })
      }
      if (question.answer.length >= question.choices.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['answer'],
          message: 'every choice is correct; multi needs at least one wrong choice',
        })
      }
    }

    if (question.type === 'fill') {
      const keys = question.accept.map(normalise)
      if (new Set(keys).size !== keys.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['accept'],
          message: 'accept lists the same answer twice (matching ignores case and spacing)',
        })
      }
    }
  })

export const bankSchema = z
  .strictObject({
    topic: z.string().regex(/^topic_[a-z0-9_]+$/, 'must be a topic id like topic_jvm'),
    status: z.enum(BANK_STATUSES),
    questions: z.array(questionSchema).min(1, 'a bank needs at least one question'),
  })
  .superRefine((bank, ctx) => {
    const seen = new Map<string, number>()
    bank.questions.forEach((question, position) => {
      const first = seen.get(question.id)
      if (first !== undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['questions', position, 'id'],
          message: `duplicate id "${question.id}" (first used by question ${first + 1})`,
        })
      } else {
        seen.set(question.id, position)
      }
    })
  })

export type QuizBank = z.infer<typeof bankSchema>
export type QuizQuestion = z.infer<typeof questionSchema>
export type QuestionType = (typeof QUESTION_TYPES)[number]
export type Difficulty = (typeof DIFFICULTIES)[number]
