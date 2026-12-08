import { emptyDailyLog } from '@/features/deepdive/utils/storage'

const active = { ...emptyDailyLog(), minutesStudied: 40 }

const studyRun = [
  '2026-05-03',
  '2026-05-04',
  '2026-05-05',
  '2026-05-06',
  '2026-05-07',
  '2026-05-08',
  '2026-05-09',
  '2026-05-10',
  '2026-05-11',
]

/** A v2 store: progress on five topics (one no longer in the syllabus) and a nine-day study run. */
export const V2_FIXTURE = {
  topicProgress: {
    topic_jvm: { status: 'done', lastUpdated: '2026-04-20T10:00:00.000Z', timeSpentMins: 0 },
    topic_collections: {
      status: 'needs_review',
      lastUpdated: '2026-04-25T10:00:00.000Z',
      timeSpentMins: 0,
    },
    topic_core_spring: {
      status: 'in_progress',
      lastUpdated: '2026-05-10T10:00:00.000Z',
      timeSpentMins: 0,
    },
    topic_caching: {
      status: 'not_started',
      lastUpdated: '2026-05-10T10:00:00.000Z',
      timeSpentMins: 0,
    },
    topic_removed_long_ago: {
      status: 'done',
      lastUpdated: '2026-01-01T10:00:00.000Z',
      timeSpentMins: 0,
    },
  },
  dailyLog: Object.fromEntries(studyRun.map((day) => [day, active])),
}
