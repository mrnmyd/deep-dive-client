import type { Flag } from '@/features/deepdive/game/types'

/** One flagged question, as written to the export file. */
export type FlagExportEntry = {
  topicId: string
  questionId: string
  /** The bank to fix, relative to the repo root. */
  file: string
  /** The question's prompt, when its bank could be loaded. */
  prompt?: string
  note?: string
  flaggedAt: string
}

export const bankFile = (topicId: string) => `src/features/deepdive/content/quizzes/${topicId}.yaml`

/**
 * The flag list as a file for fixing banks in the repo (Game_Design §4.3):
 * grouped by bank, oldest first within each.
 */
export const flagExport = (
  flags: Flag[],
  promptOf: (topicId: string, questionId: string) => string | undefined
): FlagExportEntry[] =>
  [...flags]
    .sort((a, b) => a.topicId.localeCompare(b.topicId) || a.at - b.at)
    .map((flag) => {
      const prompt = promptOf(flag.topicId, flag.questionId)
      return {
        topicId: flag.topicId,
        questionId: flag.questionId,
        file: bankFile(flag.topicId),
        ...(prompt ? { prompt } : {}),
        ...(flag.note ? { note: flag.note } : {}),
        flaggedAt: new Date(flag.at).toISOString(),
      }
    })
