import type {
  DailyLogEntry,
  DailyLogMap,
  StudyBlockId,
} from '@/features/deepdive/types/deepdive.types'
import { emptyDailyLog } from '@/features/deepdive/utils/storage'

/**
 * Pure changes to one day's log entry. The hook applies them through a
 * functional update, so two changes made in a row both land.
 */
export type DailyLogChange = (entry: DailyLogEntry) => DailyLogEntry

const withBlocks = (entry: DailyLogEntry, blocks: DailyLogEntry['blocks']): DailyLogEntry => ({
  ...entry,
  blocks,
  dsaDone: blocks.dsa.done,
  theoryDone: blocks.theory.done,
  revisionDone: blocks.revision.done,
  buildDone: blocks.build.done,
})

export const setBlockDone =
  (blockId: StudyBlockId, done: boolean, reflection?: string): DailyLogChange =>
  (entry) =>
    withBlocks(entry, {
      ...entry.blocks,
      [blockId]: {
        ...entry.blocks[blockId],
        done,
        reflection: reflection ?? entry.blocks[blockId].reflection,
      },
    })

export const addBlockMinutes =
  (blockId: StudyBlockId, minutes: number): DailyLogChange =>
  (entry) => {
    if (minutes <= 0) return entry
    const marked = setBlockDone(blockId, true)(entry)
    return { ...marked, minutesStudied: entry.minutesStudied + minutes }
  }

const addUnique = (list: string[], id: string) => (list.includes(id) ? list : [...list, id])

export const addTopic =
  (topicId: string): DailyLogChange =>
  (entry) => ({ ...entry, topicsStudied: addUnique(entry.topicsStudied, topicId) })

export const addProblem =
  (problemId: string): DailyLogChange =>
  (entry) => ({ ...entry, problemsAttempted: addUnique(entry.problemsAttempted, problemId) })

/** Apply a change to one day, starting from an empty entry if the day has none. */
export const changeDay = (log: DailyLogMap, day: string, change: DailyLogChange): DailyLogMap => {
  const current = log[day] ?? emptyDailyLog()
  const next = change(current)
  return next === current ? log : { ...log, [day]: next }
}
