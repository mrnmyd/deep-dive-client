# DeepDive — Documentation

DeepDive is a personal study app for senior full-stack interview preparation. It runs entirely in the browser: no backend, no accounts, all data on the device.

**Version 3 turns it from a tracker into a game.** In v2 you read a topic and clicked "Mark done". In v3 a topic counts only when you prove you know it — by passing a quiz — and it stays counted only while you keep passing spaced reviews. XP, levels, ranks, daily quests and streaks sit on top of that loop to make it fun and to keep you coming back at the right times.

## Documents

| Document                                     | What it answers                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [Game_Design.md](./Game_Design.md)           | How the game works: the learning loop, mastery, quizzes, reviews, XP, levels, ranks, quests |
| [Quiz_Authoring.md](./Quiz_Authoring.md)     | How question banks are written, formatted, validated and reviewed                           |
| [Technical_Design.md](./Technical_Design.md) | How it is built: architecture, state, storage and migration, routes, testing                |
| [Roadmap.md](./Roadmap.md)                   | What to build, in what order, and how we know each phase is done                            |

Read Game_Design first. Every number in it (XP amounts, thresholds, intervals) is a starting value to tune after real use, not a promise.

## Decisions

| Date       | Decision                                                                                                                                                                                                                                                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-07 | Previous v2 docs (spec, build tracker, syllabus, migrations, hosting) discarded; recoverable from git history.                                                                                                                                                                                                                    |
| 2026-12-07 | Mastery is proven by **auto-scored quizzes** plus **spaced-repetition reviews**. "Mark done" is removed.                                                                                                                                                                                                                          |
| 2026-12-07 | **Soft gates**: everything stays readable and quizzable; rewards come only from passing checks; the app recommends a path but never locks content.                                                                                                                                                                                |
| 2026-12-07 | Game layer: **XP, levels and ranks** plus **daily quests and streaks**. No boss battles, no skill-tree map (for now).                                                                                                                                                                                                             |
| 2026-12-07 | Questions are **written into the repo** as files, drafted from the existing study material and reviewed by hand. No runtime AI, no API keys, works offline.                                                                                                                                                                       |
| 2026-12-07 | Known bugs and the content refresh are fixed **before** the game is built on top (Roadmap phase 0 and 1).                                                                                                                                                                                                                         |
| 2026-12-08 | Every topic is **core** or **optional** (`tier` in `syllabus.ts`). Optional: strings algorithms, segment trees, bit manipulation, probabilistic data structures, union-find, networking deep dive, test doubles, consensus and leader election. Ranks and paper % count core topics only; Next up never suggests optional topics. |
| 2026-12-08 | Path order (paper priority): Backend 1, Frontend 2, System Design 3, Senior Skills 4, DevOps 5, Systems 6, **DSA 7 (last)**. DSA core topics are split into tier 1 (arrays, linked lists, stacks, queues, search and sort, trees) and tier 2 (heaps, graphs, DP, greedy, backtracking).                                           |
| 2026-12-08 | Nine new topics: REST API design, Spring Boot in practice, JavaScript core, async JavaScript, HTML & CSS (new first Frontend module), Kafka and messaging, low-level design method, machine coding (new Low-Level Design module), project deep dive.                                                                              |
| 2026-12-08 | Paper 7 stays at one topic. The problem bank grows by about 40 problems, for DSA tier 1–2 topics only.                                                                                                                                                                                                                            |
| 2026-12-08 | All pages follow [Content_Style.md](./Content_Style.md) (reference page: `topic_jvm.md`), rewritten in batches in path order.                                                                                                                                                                                                     |

## Glossary

| Term            | Meaning                                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paper           | One of the 7 top-level subject areas (DSA, Backend & Java, Frontend & React, System Design, DevOps/Cloud/AI, Senior Skills, Systems Fundamentals). |
| Module          | A group of topics inside a paper (23 in total).                                                                                                    |
| Topic           | One study unit with its own markdown page (76 in total: 68 core, 8 optional). The unit of mastery.                                                 |
| Core / optional | Core topics count toward ranks and paper %. Optional topics are extra study: they earn XP but never count toward rank.                             |
| DSA tier        | Study order inside DSA: tier 1 is the must-know base, tier 2 builds on it.                                                                         |
| Path            | The recommended study order: papers by priority (DSA last), then syllabus order.                                                                   |
| Question bank   | The pool of quiz questions written for one topic.                                                                                                  |
| Clear quiz      | The first quiz on a topic. Passing it moves the topic to **Cleared**.                                                                              |
| Review          | A short scheduled quiz on a cleared topic. Passing reviews moves a topic toward **Mastered**.                                                      |
| Stage           | How far along its review schedule a topic is (1–6). Higher stage = longer gap to the next review.                                                  |
| Rusty           | A cleared or mastered topic whose review is badly overdue. It stops counting toward rank until reviewed.                                           |
| Game day        | A day that starts at 04:00 local time, so late-night study counts toward the day you started it.                                                   |
| Quest           | One of the three daily missions.                                                                                                                   |
