# DeepDive v3 — Roadmap

What to build, in what order, and how each phase is judged done. Mark tasks `[x]` as they land; add a short note when the result isn't obvious.

```mermaid
flowchart LR
  P0["0 · Foundations<br/>fix known bugs"] --> P2["2 · Quiz pipeline<br/>+ pilot banks"]
  P1["1 · Content refresh<br/>fix + update pages"] --> P2
  P2 --> P3["3 · Mastery engine"]
  P3 --> P4["4 · Game layer"]
  P2 --> P5["5 · All question banks<br/>(in waves, alongside 3–4)"]
  P4 --> P6["6 · Polish, ship, tune"]
  P5 --> P6
```

Phases 0 and 1 can run in parallel. Phase 5 (writing the remaining banks) runs alongside phases 3 and 4.

---

## Phase 0 — Foundations

Fix what the December 2026 review found, so the game isn't built on wrong numbers.

- [x] **0.1 Game day.** Add `game/day.ts` (04:00 local boundary). Replace `todayKey()` in `utils/storage.ts` and the `toISOString().slice(0, 10)` calls in `utils/progress.ts`. Streak maths uses calendar days, not 24-hour steps. _Done: also the charts and the dashboard date; tests pin America/New_York for DST._
- [x] **0.2 Honest timer.** Idle auto-pause stops the clock at the _last activity_, not when idleness is detected. Store `lastActivityAt` in the session (throttled). On load, or when the tab becomes visible again, a running session whose last activity is older than the idle limit is paused at that last activity. Sleep and closed tabs no longer count. _Done: `SessionIdleWatch` in the root layout, so it works on every page. Sessions saved before this change aren't settled on load._
- [x] **0.3 Backup change check.** Hash only stored data (exclude `exportedAt` and `pt_backup_config`), so unchanged data isn't re-written every interval. _Done: the running session is also left out, since it now writes every 15 s._
- [x] **0.4 Daily-log writes.** `useDailyLog` mutators build on the latest stored value (functional updates), so "mark done" no longer loses `topicsStudied`. _Done: pure changes in `utils/daily-log.ts`._
- [x] **0.5 Storage events.** `useLocalStorage` ignores `deepdive-storage` events for other keys. _Done: also skips its own echo, and no longer re-subscribes every render._
- [x] **0.6 Lazy topic pages.** Switch `utils/study-content.ts` to lazy loading; the reader shows a short loading state. Main bundle drops by ~870 KB. _Done: main chunk 2,006 kB to 983 kB; the next topic is fetched in the background._
- [x] **0.7 Vitest.** Add Vitest + jsdom; first tests cover 0.1–0.4. _Done: 56 tests, including the session timer, storage hook and backup fingerprint._
- [x] **0.8 Repo hygiene.** Add `.env` to `.gitignore` and untrack it (keep `.env.example`). Add `lint-staged`, `zod` and `yaml` as direct dependencies. Rewrite the root `README.md` for DeepDive (the template README moves out or is deleted, along with `README.ABOUT.md` and `README.SPRING-BOOT-EXCEPTION-HANDLER.md` if not needed). _Done: `.env.example` is kept but nothing reads it since 0.9._
- [x] **0.9 (Optional) Remove template leftovers** not used by any route: auth feature, admin/public layouts, form and table demos, unused stores and route constants. _Done: also axios and React Query; shadcn/ui primitives kept for the quiz UI._

**Done when:** lint, typecheck, test and build pass; a manual check at 01:00 local logs minutes to the right day; a session left running over a closed lid logs only real minutes.

_Status: lint, typecheck, test and build pass, and tests cover both manual checks. The two manual checks in the browser are still to do._

---

## Phase 1 — Content refresh

Questions will be written from these pages, so the pages must be right first (Quiz_Authoring §1.5).

### 1A. Known errors

- [x] `topic_networking_deep.md` — broken diagram (line ~51: `;` inside a message); TLS 1.3 diagram shows early data after Finished (0-RTT data travels with the ClientHello). _(Fixed in the Optional batch.)_
- [x] `topic_payments_deep.md` — broken diagram (line ~48: `;` inside a message). _(Fixed in the System Design batch.)_
- [x] `topic_multithreading.md` — `LinkedBlockingQueue` described as bounded; it is optionally bounded and unbounded by default (contradicts `topic_collections.md`). _(Fixed in the Backend batch.)_
- [x] `topic_caching.md` — "Cache-aside (read-through)" conflates two patterns; split them and explain the difference (Caffeine's `LoadingCache` is read-through). _(Fixed in the System Design batch.)_
- [x] `topic_ai_engineering.md` — chunker example says "recursive" and "tokens" but slices fixed-size characters. _(Fixed in the DevOps batch.)_
- [x] `topic_star_method.md` — the strong example is ~130 words (~50 seconds spoken), not "110 seconds". _(Fixed in the Senior Skills batch.)_
- [x] `topic_arrays_kadane.md` — remove the leftover draft sentence ("— wait, -2 > -3") in the walkthrough. _(Fixed in the DSA batch.)_

### 1B. Out-of-date topics (as of December 2026)

- [x] **OWASP** (`topic_owasp_top10`) — move from the 2021 list to the 2025 edition. _(Backend batch.)_
- [x] **React** (`topic_react_engine`, `topic_react_hooks`, `topic_state_management`, `topic_react_patterns`) — React 19: Actions, `useActionState`, `useOptimistic`, `use()`, the React Compiler and what it means for `useMemo`/`useCallback`, Server Components at interview depth. _(Frontend batch.)_
- [x] **Java** (`topic_modern_java`, `topic_multithreading`, `topic_jvm`) — Java 25 LTS: structured concurrency, scoped values, virtual-thread pinning changes, current GC defaults. _(Backend batch.)_
- [x] **Spring** (`topic_core_spring`, `topic_spring_security`, `topic_jpa_transactions`) — Spring Boot 3/4 and Spring Framework 7, `jakarta.*`, Spring Security's current configuration style. _(Backend batch.)_
- [x] **AI engineering** (`topic_ai_engineering`) — agents and tool use, MCP, evaluation practice, structured outputs; remove hard-coded model prices (they date quickly) in favour of how to reason about cost.

### 1C. Coverage decisions

- [x] Paper 7 (Systems Fundamentals) has one topic. **Decided:** it stays at one topic.
- [x] The problem bank has 25 problems, all linked to 4 DSA topics. **Decided:** add about 40 problems, for DSA tier 1–2 topics only. Done with the DSA batch in 1D: 45 added, 70 in total.

### 1D. New pages and the Content_Style pass

Every page is rewritten to [Content_Style.md](./Content_Style.md) (reference page: `topic_jvm.md`), fixing any errors found on the way. New topics are written in the same style.

New topic pages (9):

- [x] `topic_rest_api_design` (Backend)
- [x] `topic_spring_boot_practice` (Backend)
- [x] `topic_js_core` (Frontend)
- [x] `topic_js_async` (Frontend)
- [x] `topic_html_css` (Frontend)
- [x] `topic_kafka_messaging` (System Design)
- [x] `topic_lld_method` (System Design)
- [x] `topic_machine_coding` (System Design)
- [x] `topic_project_deep_dive` (Senior Skills)

Batches, in path order:

| Batch                                    | Pages                             | Status |
| ---------------------------------------- | --------------------------------- | ------ |
| Backend & Java                           | 16 core (14 rewritten, 2 new)     | [x]    |
| Frontend & React                         | 12 (3 new, React 19 refresh of 9) | [x]    |
| System Design                            | 17 core (3 new)                   | [x]    |
| Senior Skills                            | 6 (1 new)                         | [x]    |
| DevOps/Cloud/AI and Systems Fundamentals | 6                                 | [x]    |
| DSA, tiers 1–2                           | 11, plus about 40 new problems    | [x]    |
| Optional topics                          | 8                                 | [x]    |

After each batch: every diagram parses, code fences balance, every page has the five fixed sections, and lint, typecheck and build pass.

**Done when:** 1A, 1B and 1D are merged, every diagram parses, and 1C is decided.

The rest of the pages get an accuracy pass as their banks are drafted (phase 5): writing 20 questions from a page forces a careful read, and any error found is fixed in the page in the same change.

---

## Phase 2 — Quiz pipeline and pilot

- [x] **2.1** Zod schema in `quiz/schema.ts` matching Quiz_Authoring §3–4.
- [x] **2.2** `content.test.ts`: schema, file/topic match, ids, answer ranges, `source` slugs against real headings, composition warnings, mermaid parse check, coverage report.
- [x] **2.3** Pilot banks (draft → check code → validate → review): `topic_collections` (Java with code), `topic_react_hooks` (frontend, after 1B), `topic_caching` (system design), `topic_star_method` (behavioural). _Done: 95 questions, output answers run, reviewed._
- [x] **2.4** Review the pilots together and adjust Quiz_Authoring.md (question types, mix, size) before writing more.

**Done when:** four reviewed banks pass validation and the authoring guide reflects what was learned.

---

## Phase 3 — Mastery engine

- [x] **3.1** `game/config.ts`, `game/types.ts`, `game/srs.ts` with tests.
- [x] **3.2** `game/reducer.ts` for `TOPIC_READING`, `TOPIC_READ_TO_END`, `QUIZ_COMPLETED` (mastery, stats, attempts; XP comes in phase 4), with scenario tests.
- [x] **3.3** `store/game.store.ts` (Zustand + persist to `pt_game`).
- [x] **3.4** `game/migrate.ts` (v2 → v3 per Game_Design §12), the `2 → 3` import step, `pt_game` in backups, import replaces instead of merging; tests with a v2 fixture.
- [x] **3.5** `quiz/load.ts`, `select.ts`, `score.ts` with tests.
- [x] **3.6** Quiz page: one question per screen, all six types, `sessionStorage` recovery, results with explanations, section links and flags; clear-retry cooldown.
- [x] **3.7** Review session page.
- [x] **3.8** Reader: replace "Mark done" with **Take the clear quiz / Practice**; state and stage in the header; state, due and rusty icons in the syllabus tree; `q` shortcut; route move to `/read`.

**Done when:** on the four pilot topics you can read → clear → see the review come due the next game day → pass it → stage 2, and v2 data migrates as specified.

---

## Phase 4 — Game layer

- [x] **4.1** XP ledger and every rule in Game_Design §6.1 (`game/xp.ts`), levels, with tests including "same event twice pays once".
- [x] **4.2** Ranks, at-risk and demotion (`game/ranks.ts`) with tests.
- [x] **4.3** Daily quests per intensity (`game/quests.ts`) and `DAY_OPENED` handling.
- [x] **4.4** Streak and freezes (`game/streak.ts`).
- [x] **4.5** `recommend.ts`: path order and Next up.
- [x] **4.6** Session timer sends `FOCUS_MINUTES`; problems send `PROBLEM_SOLVED`.
- [x] **4.7** **Today** page (new home).
- [x] **4.8** **Profile** page: rank ladder and next-rank checklist, XP history, mastery by paper, 14-day review forecast, heatmap.
- [x] **4.9** Results screen effects: XP breakdown, level-up, rank change, topic mastered, quests completed.
- [x] **4.10** Settings: intensity, flagged-question list with export.

**Done when:** a full simulated month (test fixture driving events day by day) produces the expected XP, level, rank, quests and streak, and the screens show it correctly.

_Status: done. `game/simulation.test.ts` drives May 2026 day by day (one missed day, covered by a freeze) and checks XP rule by rule, level, rank, quests and streak; `pages/SimulatedMonth.test.tsx` renders Today and Profile from the final state._

---

## Phase 5 — All question banks

Each wave: draft → check code → validate → fix page errors found → review → `status: reviewed`.

Waves follow the path order (Game_Design §8). Optional topics come last.

| Wave | Paper                                    | Topics | Status   |
| ---- | ---------------------------------------- | ------ | -------- |
| 1    | Backend & Java                           | 16     | Reviewed |
| 2    | Frontend & React                         | 12     | Reviewed |
| 3    | System Design                            | 17     | Reviewed |
| 4    | Senior Skills                            | 6      | Reviewed |
| 5    | DevOps/Cloud/AI and Systems Fundamentals | 6      | Reviewed |
| 6    | DSA (tier 1, then tier 2)                | 11     | Reviewed |
| 7    | Optional topics                          | 8      | Reviewed |

(Pilot topics from 2.3 count toward their waves.)

**Done when:** all 76 banks (68 core, 8 optional) are `reviewed` and the content test reports no warnings.

---

## Phase 6 — Polish, ship, tune

- [x] **6.1** Accessibility pass on quiz and Today (keyboard-only quiz, screen-reader labels, reduced motion).

  _Covered by tests: radio groups are one tab stop with arrow keys, order moves keep focus and are announced, focus moves to each new screen (first question, results, next review), progress bars and card headings are labelled. Reduced motion is a global CSS rule. A manual VoiceOver pass in Safari found no problems._

- [x] **6.2** Bundle check against the Technical_Design §10 targets.
- [x] **6.3** Deploy to Vercel; check Chrome, Firefox and Safari; export from one browser and import in another.

  _Live at deepdive-pro.vercel.app. Today, the reader, a quiz and Profile work in all three browsers, and a backup exported from one imports into another with progress intact._

- [ ] **6.4** Use it daily for two weeks. Record the numbers that felt wrong (quiz size, pass mark, XP pacing, quest sizes) and tune `game/config.ts`. Answer the open questions in Game_Design §13.
- [ ] **6.5** Tag `v3.0.0`.

---

## Backlog (not planned yet)

- Boss battles: timed mixed mock interview per module.
- Skill-tree map of the papers.
- Problem bank expansion (if deferred in 1C).
- Optional AI mode for free-text answers (would need an API key and a small proxy).
