# DeepDive v3 — Technical Design

How the gamified DeepDive is built. Product rules are in [Game_Design.md](./Game_Design.md); question bank format is in [Quiz_Authoring.md](./Quiz_Authoring.md).

---

## 1. Starting point

v3 is built on the existing app, not rewritten.

| Area                                                                          | Today                                                                                                                                        | In v3                                                                                                            |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Stack                                                                         | React 19, TypeScript, Vite 7, Tailwind 4, shadcn/Radix, Zustand, react-markdown, mermaid, Fuse.js, Recharts, date-fns                        | Same, plus `yaml` and `zod` as direct dependencies, and Vitest                                                   |
| Hosting                                                                       | Static SPA, Vercel config in `vercel.json`                                                                                                   | Same                                                                                                             |
| Content                                                                       | 67 topic pages + 7 module supplements in `src/features/deepdive/content/`; syllabus in `data/syllabus.ts`; 25 problems in `data/problems.ts` | Same, plus `content/quizzes/<topicId>.yaml`                                                                      |
| State                                                                         | One `useLocalStorage` hook per `pt_*` key, synced by a `deepdive-storage` window event                                                       | Existing keys stay for reading, notes, settings, timer, problems. **Game state moves to one Zustand store** (§5) |
| Reader, search, command palette, shortcuts, notes, session timer, auto-backup | Built                                                                                                                                        | Kept; reader gets quiz entry points and state icons                                                              |
| Dashboard, Progress pages                                                     | Built                                                                                                                                        | Replaced by **Today** and **Profile**                                                                            |
| Tests                                                                         | None                                                                                                                                         | Vitest for game logic, migration and content (§9)                                                                |

The ForgeStack template leftovers (auth, admin and public layouts, form and table demos, axios and React Query) were removed in Roadmap phase 0. The unused shadcn/ui primitives in `src/components/ui` stay for the quiz UI.

---

## 2. Module layout

```
src/features/deepdive/
├── game/                      # NEW — pure TypeScript, no React, fully unit-tested
│   ├── config.ts              # every tunable number from Game_Design
│   ├── day.ts                 # game day (04:00 local boundary)
│   ├── srs.ts                 # stages, intervals, due, rusty
│   ├── xp.ts                  # XP rules, ledger ids, levels
│   ├── ranks.ts               # rank requirements, at-risk / demotion
│   ├── quests.ts              # daily quest generation and progress
│   ├── streak.ts              # streak and freezes
│   ├── recommend.ts           # path order and "Next up"
│   ├── reducer.ts             # applyEvent(state, event) → { state, effects }
│   ├── migrate.ts             # v2 data → initial game state
│   └── types.ts
├── quiz/                      # NEW
│   ├── schema.ts              # zod schema for banks (shared with the content test)
│   ├── load.ts                # lazy-load + parse + validate one bank
│   ├── select.ts              # question sampling for clear / review / practice
│   └── score.ts               # per-type scoring
├── store/
│   └── game.store.ts          # NEW — Zustand + persist, wraps game/reducer
├── pages/                     # TodayPage, QuizPage, ReviewSessionPage, ProfilePage (new); Problems, Settings (existing)
├── components/                # existing reader/session/settings + new quiz/, today/, profile/
├── content/quizzes/           # NEW — one YAML bank per topic
└── …existing hooks, utils, data
```

Rule: everything in `game/` and `quiz/select.ts`/`score.ts` is pure and takes `now` and config as arguments. No `Date.now()`, `Math.random()` or `localStorage` inside. Randomness comes from a seeded generator passed in, so tests are deterministic.

---

## 3. Time and the game day

`game/day.ts` is the only place that turns a timestamp into a day.

```ts
export const DAY_START_HOUR = 4

// Local calendar date of (time − 4h), as 'YYYY-MM-DD'
export function gameDay(at: number | Date): string

export function addDays(day: string, n: number): string // calendar arithmetic, DST-safe
export function daysBetween(a: string, b: string): number
```

- Timestamps are stored as epoch milliseconds. Days (due dates, quest days, streak days, heatmap keys) are stored as `YYYY-MM-DD` game-day strings.
- Day arithmetic works on calendar dates, never by adding 86,400,000 ms, so daylight-saving changes don't break streaks.
- This replaces today's `todayKey()` (UTC) and the `toISOString().slice(0, 10)` calls in `utils/progress.ts` (Roadmap phase 0).

---

## 4. Configuration

`game/config.ts` exports one frozen object holding every number in Game_Design: quiz sizes and pass marks, the stage interval table, rusty rule, XP table, level formula, rank table, quest sizes per intensity, streak freeze rules, retry cooldown. Nothing else in the code hard-codes these values.

---

## 5. Game state

### 5.1 One store, one reducer

All game data lives in a single Zustand store, saved to localStorage under **`pt_game`** as the plain `GameState` (no persist wrapper), so backups stay readable. Every change goes through one pure function:

```ts
applyEvent(state: GameState, event: GameEvent, ctx: { now: number; config: GameConfig; catalog: Catalog }):
  { state: GameState; effects: GameEffect[] }
```

Why: finishing a quiz changes topic mastery, question stats, the attempt log, XP, level, quests, streak and maybe rank, all at once. One reducer and one write keeps them consistent. It avoids the bug class found in v2, where two writes built from the same stale snapshot overwrote each other.

`effects` (XP earned, level up, rank changed, topic mastered, quest completed, streak milestone) are returned for the results screen and toasts. They aren't stored.

### 5.2 Events

| Event                | Sent by                                        | Main effects                                                                             |
| -------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `DAY_OPENED`         | App start and on focus if the game day changed | Settle streak and freezes for missed days; generate quests; check rank risk and demotion |
| `TOPIC_READING`      | Reader (25% scroll or 3 minutes)               | New → Reading                                                                            |
| `TOPIC_READ_TO_END`  | Reader (bottom reached)                        | Read XP (once)                                                                           |
| `QUIZ_COMPLETED`     | Quiz page                                      | Mastery update, question stats, attempt log, XP, quests, streak, rank                    |
| `FOCUS_MINUTES`      | Session timer on stop                          | Minutes XP (capped), Learn/Stretch quest progress                                        |
| `PROBLEM_SOLVED`     | Problems page / related problems               | Problem XP (once), Stretch quest                                                         |
| `QUESTION_FLAGGED`   | Quiz results                                   | Adds to the flag list                                                                    |
| `QUESTION_UNFLAGGED` | Settings                                       | Removes it from the flag list, once the question is fixed                                |
| `SETTINGS_CHANGED`   | Settings (intensity)                           | Applies from the next game day's quests                                                  |

### 5.3 State shape

```ts
type GameState = {
  schemaVersion: 3
  topics: Record<TopicId, TopicMastery>
  questions: Record<
    QuestionKey,
    { seen: number; wrong: number; lastSeenAt: number; lastWrongAt?: number }
  > // key = `${topicId}/${questionId}`
  attempts: QuizAttempt[] // newest last, capped at 300
  xp: { total: number; awarded: Record<string, number>; daily: Record<GameDay, number> }
  quests: { day: GameDay; intensity: Intensity; items: Quest[]; bonusAwarded: boolean } | null
  focus: Record<GameDay, { total: number; uncleared: number }> // focused minutes, for quests and minutes XP
  streak: {
    current: number
    longest: number
    lastCountedDay: GameDay | null
    startDay: GameDay | null // first day of the current streak, for milestone ids
    freezes: number
    frozenDays: GameDay[]
  }
  rank: { current: RankId; atRiskSince: GameDay | null; history: { day: GameDay; rank: RankId }[] }
  flags: { topicId: TopicId; questionId: string; at: number; note?: string }[]
  settings: { intensity: Intensity }
  lastOpenedDay: GameDay | null // the last game day DAY_OPENED settled
}

type TopicMastery = {
  state: 'new' | 'reading' | 'cleared' | 'mastered' // 'rusty' is derived, not stored
  stage: 0 | 1 | 2 | 3 | 4 | 5 | 6
  dueDay: GameDay | null
  clearedAt?: number
  masteredAt?: number
  lastClearAttemptAt?: number // for the 30-minute retry cooldown
  clearFails: number // failed clear attempts; the cooldown applies only after a fail
  lapses: number
  readToEnd: boolean
}
```

### 5.4 XP ledger and "once only" awards

- Every award has a stable id: `read:<topic>`, `clear:<topic>`, `clear-first:<topic>`, `mastered:<topic>`, `review:<topic>:<dueDay>`, `quest:<day>:<slot>`, `quests-all:<day>`, `problem:<id>`, `minutes:<day>`, `streak:<startDay>:<milestone>`.
- `xp.awarded[id]` stores the amount paid. Before paying, the reducer checks the id. Paying twice is impossible, even if an event is sent twice.
- `xp.daily` keeps per-day totals for the XP history chart.
- Size: one-time ids are bounded (~600). Repeating ids (reviews, quests, minutes) older than 180 days are compacted into `xp.daily` and removed from `awarded`. Their keys contain a day, so they can't be re-earned anyway.

### 5.5 Derived values (selectors, not stored)

In `game/selectors.ts` and `game/srs.ts`: `level(xp.total)`, `xpToNextLevel`, `isRusty(topic, today)`, `dueReviews(today)`, `topicStatus`, `quizModeFor`, `countingMastered`, `rankEligibility`, `nextUp(today)`, `reviewForecast(14 days)`, `paperMastery(paperId)`.

### 5.6 Storage budget

localStorage holds about 5 MB per origin. Estimated `pt_game` size after a year of daily use: under 400 KB (attempts capped, ledger compacted, question stats ~1,700 small entries). The existing keys add well under 1 MB. If a write fails (quota), the existing `deepdive-storage-error` event shows a toast pointing to export.

---

## 6. Quizzes in code

### 6.1 Loading banks

```ts
const banks = import.meta.glob<string>('../content/quizzes/*.yaml', {
  query: '?raw',
  import: 'default',
}) // lazy, not eager
```

- A bank is loaded only when its quiz opens. It is parsed with `yaml` and checked with the zod schema from `quiz/schema.ts`. An invalid bank shows an error screen naming the file (the content test should have caught it first).
- The quiz route is code-split, so `yaml` and the quiz UI are not in the main bundle.

### 6.2 Selection and scoring

- `select.ts` implements Game_Design §4.2 using question stats and a seeded RNG.
- `score.ts` scores each type as specified in Quiz_Authoring §4. `fill` normalises by trimming, lower-casing and collapsing whitespace.
- An in-progress quiz is kept in `sessionStorage` so an accidental reload doesn't lose answers. Abandoned quizzes are discarded and give nothing.

---

## 7. Migration and backups

### 7.1 v2 → v3

- `SCHEMA_VERSION` (in `utils/storage.ts`) goes from 2 to 3.
- On first load with no `pt_game`, `game/migrate.ts` builds the initial state from `pt_topic_progress` and `pt_daily_log` as described in Game_Design §12. Existing keys are left in place.
- `pt_topic_progress` becomes read-only legacy data after migration (kept for one release in case of rollback, then removed in a v4 migration).
- The import ladder in `utils/migrations.ts` gets a `2 → 3` step that runs the same migration, so v2 backup files still import.
- Daily-log entries written before v3 used UTC dates. They're kept as they are (a few late-night sessions may sit on a neighbouring day). From v3 on, all days are game days.

### 7.2 Backups

- `pt_game` is added to `STORAGE_KEYS`, so manual export and auto-backup include it.
- The auto-backup change check hashes **only the stored data**: no `exportedAt`, no `pt_backup_config`. That way unchanged data is skipped (fixes a v2 bug).
- Import **replaces** all DeepDive keys (clears keys missing from the file) instead of merging, and never restores a running session timer: an imported `pt_active_session` is stored paused.

---

## 8. Routes

| Path                                  | Page               | Notes                                                                              |
| ------------------------------------- | ------------------ | ---------------------------------------------------------------------------------- |
| `/`                                   | Today              | New home                                                                           |
| `/read?topic=<id>`                    | Reader             | Moved from `/`. Old `/?topic=<id>` links redirect here                             |
| `/quiz/:topicId?mode=clear\|practice` | Quiz               | Clear mode refuses (with a message) if the topic is already cleared or in cooldown |
| `/review`                             | Review session     | Runs all due reviews in order                                                      |
| `/profile`                            | Profile & progress | Replaces `/progress` (redirect)                                                    |
| `/problems`, `/settings`              | Existing           |                                                                                    |
| `/dashboard`                          | —                  | Redirects to `/`                                                                   |

`src/constants/routes.constant.ts` holds DeepDive routes only; the template routes (auth, demos) were removed in phase 0.

Keyboard: existing shortcuts stay; add `q` (take quiz for the open topic), `g t` (Today), `g r` (start reviews), and `1`–`5` to pick answers in a quiz. `g r` used to open Progress; `g o` now opens Profile, which replaces it.

---

## 9. Testing

Vitest (with `jsdom` for the few React-facing tests).

| Suite             | Covers                                                                                                                                                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `game/*.test.ts`  | Game day edges (03:59 vs 04:00, DST change days), stage moves on pass and fail, rusty threshold, every XP rule including once-only ids, level formula, each rank rule plus at-risk and demotion timing, quest generation per intensity, streak with freezes, `nextUp` ordering |
| `reducer.test.ts` | Whole scenarios: "clear a topic then pass three reviews → mastered, correct XP"; replaying the same event twice pays once                                                                                                                                                      |
| `migrate.test.ts` | v2 fixture → expected v3 state; v2 backup file import through the ladder                                                                                                                                                                                                       |
| `quiz/*.test.ts`  | Scoring per type; selection respects difficulty mix and prefers unseen / previously wrong                                                                                                                                                                                      |
| `content.test.ts` | Every bank passes Quiz_Authoring §7; every topic has a page; every mermaid block parses (fixes the class of bug where 2 diagrams failed to render)                                                                                                                             |

`npm test` runs all of them. The pre-commit hook runs lint-staged; `npm test` runs before every push or deploy (CI, if added, runs lint, typecheck, test and build).

---

## 10. Performance

- Topic pages load lazily per topic (change `eager: true` to lazy in `utils/study-content.ts`). This removes ~870 KB of markdown from the main bundle.
- Quiz banks load lazily per topic (§6.1).
- Mermaid stays lazy-loaded (already the case).
- Target: main bundle under 500 KB minified; Today screen interactive in under 1 s on a warm cache.
- Every route is lazy, the Reader included, so the markdown stack loads with the first page that renders markdown.
- Code highlighting uses `highlight.js/lib/core` with only the languages the content uses (`utils/highlight.ts`), not rehype-highlight, which bundles 37 grammars.
- The command palette (with its fuzzy search) and the theme dropdown load the first time they open.
- `describe.ts` formats dates with `Intl`, so date-fns loads only with the chart pages.
- Measured (December 2026): main chunk 474 KB minified (154 KB gzip), down from 1,010 KB.
