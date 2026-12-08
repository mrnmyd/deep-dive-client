# DeepDive v3 — Game Design

This document defines how the gamified DeepDive works. It is the product source of truth; [Technical_Design.md](./Technical_Design.md) describes how it is built.

All numbers are **starting values**. They live in one config file in code (see Technical_Design §4) so they can be tuned after a few weeks of real use.

---

## 1. Goals

1. **Prove learning, don't record it.** A topic counts only after a quiz shows you know it, and keeps counting only while spaced reviews show you still know it.
2. **Make the right next step obvious.** Every day the app tells you what to do: due reviews first, then the next new topic.
3. **Make it fun without making it noisy.** Rewards and celebrations happen at the end of a quiz, never while you are reading.
4. **Stay honest.** No XP for clicking, re-reading or retaking the same quiz. Rank reflects what you know _now_, not what you once knew.

### Non-goals

- No multiplayer, leaderboards or accounts.
- No runtime AI. Questions are written into the repo (see [Quiz_Authoring.md](./Quiz_Authoring.md)).
- No hard locks. You can always read or quiz any topic (soft gates, §8).
- No boss battles or skill-tree map in this version. They can be added later on top of the same mastery data.

---

## 2. The core loop

```mermaid
flowchart LR
  Today["Today screen<br/>quests + due reviews"] --> Read["Read a topic"]
  Read --> Clear["Clear quiz<br/>10 questions, pass 80%"]
  Clear -- pass --> Cleared["Topic Cleared<br/>review in 1 day"]
  Clear -- fail --> Reread["Re-read the sections<br/>you missed"] --> Clear
  Cleared --> Review["Scheduled review<br/>5 questions, pass 80%"]
  Review -- pass --> Longer["Next review further away"] --> Review
  Review -- fail --> Shorter["Step back, review tomorrow"] --> Review
  Longer -. stage 4 .-> Mastered["Topic Mastered"]
  Cleared --> XP["XP, levels, rank,<br/>quest progress"]
  Mastered --> XP
```

A typical day (Standard intensity, about 60–90 minutes):

1. Open DeepDive. The **Today** screen shows three quests, the number of reviews due, your streak and your XP bar.
2. Do the due reviews (2–10 minutes each).
3. Continue the recommended topic. When you finish reading it, take its clear quiz. (Topics average about 4 hours of study, so most take a few days.)
4. Optionally do the stretch quest (a linked problem, focused minutes, or a neglected paper).

---

## 3. Topic states

Every topic is in exactly one state. The state replaces v2's `not_started / in_progress / done / needs_review`.

| State        | How you get there                                                           | Shown as              |
| ------------ | --------------------------------------------------------------------------- | --------------------- |
| **New**      | Default.                                                                    | Empty circle          |
| **Reading**  | Opened the topic and scrolled past 25%, or spent 3+ minutes on it.          | Half circle           |
| **Cleared**  | Passed the clear quiz. Stages 1–3 of the review schedule.                   | Check mark            |
| **Mastered** | Passed the stage-3 review (so reached stage 4). Stages 4–6.                 | Filled star           |
| **Rusty**    | An overlay on Cleared or Mastered: the next review is badly overdue (§5.3). | Faded icon + rust dot |

A topic never goes back to New or Reading. Failing a review lowers its stage (§5.2), which can take a Mastered topic back to Cleared.

---

## 4. Quizzes

Questions come from the topic's question bank (target 20–25 questions per topic). All question types are auto-scored: single choice, multiple choice, true/false, put-in-order, short fill-in, and predict-the-output. See [Quiz_Authoring.md](./Quiz_Authoring.md).

### 4.1 Quiz kinds

| Kind         | When                               | Questions | Pass  | Effect                                        |
| ------------ | ---------------------------------- | --------- | ----- | --------------------------------------------- |
| **Clear**    | Any time on a New or Reading topic | 10        | ≥ 80% | Topic becomes Cleared at stage 1              |
| **Review**   | On or after the topic's due day    | 5         | ≥ 80% | Stage goes up (pass) or down (fail)           |
| **Practice** | Any time on any topic              | 10        | —     | Nothing: no XP, no stage change. For drilling |

If a bank has fewer questions than a quiz needs, the quiz uses the whole bank.

### 4.2 Which questions are picked

- **Clear quiz:** a balanced draw by difficulty — about 3 recall, 5 apply, 2 analyse — preferring questions you have not seen.
- **Review quiz:** weighted toward questions you got wrong before and questions you have not seen for the longest time, with at least one analyse-level question.
- Order of questions and answer choices is shuffled every time.

### 4.3 During and after a quiz

- One question per screen. No timer (this is learning, not an exam), but time taken is recorded.
- You can't see answers until you submit the whole quiz.
- The results screen shows every question with your answer, the correct answer, a short explanation, and a **"Read this section"** link that jumps to the exact heading in the topic.
- Each question has a **Flag** button ("this question is wrong or unclear"). Flags are stored locally and listed on the Settings page so they can be fixed in the repo.

### 4.4 Failing a clear quiz

- The results screen lists the sections behind the questions you missed.
- The next clear attempt unlocks after **30 minutes** (time to re-read, not to guess again). Practice mode stays open.
- Each attempt draws a fresh set, so retrying does not just replay the same 10 questions.

---

## 5. Spaced reviews

### 5.1 Schedule

Passing the clear quiz puts the topic at **stage 1**. Each passed review moves it up one stage. The gap before the next review depends on the stage:

| Stage | Next review after | State    |
| ----- | ----------------- | -------- |
| 1     | 1 day             | Cleared  |
| 2     | 3 days            | Cleared  |
| 3     | 7 days            | Cleared  |
| 4     | 16 days           | Mastered |
| 5     | 35 days           | Mastered |
| 6     | 90 days (max)     | Mastered |

So **Mastered** means you passed the topic four times (clear + three reviews) over at least 11 days. Stage 6 repeats every 90 days.

### 5.2 Failing a review

- Stage drops by 2 (never below 1). Next review is **tomorrow**.
- Example: a stage-5 topic that fails drops to stage 3 and becomes Cleared again until it climbs back.

### 5.3 Overdue and rusty

- A review is **due** on its due day and stays due until taken. There is no penalty for being a day or two late.
- A topic becomes **Rusty** when it is overdue by more than `max(3 days, half its interval)`. Example: a stage-4 topic (16-day interval) turns rusty 8 days after its due day.
- Rusty topics do **not count toward rank** (§7) until their review is passed. Passing the review removes the rust and advances the stage as normal.
- Reviews can't be taken early (that would defeat the spacing). Practice mode is always available instead.

---

## 6. XP and levels

### 6.1 Earning XP

| Action                                | XP                                          | Limit                         |
| ------------------------------------- | ------------------------------------------- | ----------------------------- |
| Read a topic to the end               | 10                                          | Once per topic                |
| Pass a clear quiz                     | 20 × topic's estimated hours (40–120)       | Once per topic                |
| …on the first attempt                 | +25% bonus                                  | Once per topic                |
| Pass a review                         | 10 + 5 × stage before the review (15–40)    | Once per due review           |
| …on its due day or the day after      | +5                                          |                               |
| Fail a review                         | 2 (effort still counts)                     | Once per due review           |
| Topic reaches Mastered                | 100                                         | Once per topic                |
| Complete a daily quest                | 20                                          | 3 per day                     |
| Complete all of the day's quests      | +30                                         | Once per day                  |
| Solve a linked problem (first time)   | Easy 10, Medium 15, Hard 25                 | Once per problem              |
| Focused study minutes (session timer) | 1 per 5 minutes                             | 24 per day (2 hours)          |
| Streak milestones                     | 7 days: 50 · 30 days: 250 · 100 days: 1,000 | Once per milestone per streak |
| Practice quizzes, re-reading, retakes | 0                                           |                               |

"Once per …" is enforced by the XP ledger: each award has a unique id (for example `clear:topic_trees`), so the same achievement can never pay twice (Technical_Design §5).

**Rough totals:** mastering all 68 core topics is worth about 22,000 XP (the 8 optional topics add about 2,500 more); daily quests over six months add about 13,000.

### 6.2 Levels

Levels measure **effort**. They only go up.

- XP needed to reach level _n_: **50 × n × (n − 1)** in total.
- Level 2 = 100 · Level 5 = 1,000 · Level 10 = 4,500 · Level 20 = 19,000 · Level 28 ≈ 37,800 (about where full completion lands).
- Level-up is shown on the quiz results screen, never mid-reading.

---

## 7. Ranks

Ranks measure **what you know right now**. They count **core topics only** (§8): topics that are Mastered and not Rusty ("counting mastered"). They also need a spread across papers, so you can't reach Senior on one paper alone.

| Rank          | Requirements                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Intern**    | Starting rank.                                                                                                                                    |
| **Junior**    | 8 core topics Cleared or better.                                                                                                                  |
| **Mid-level** | 15 core topics counting mastered, with at least 1 in each of the first four papers on the path (Backend, Frontend, System Design, Senior Skills). |
| **Senior**    | 50% of core topics counting mastered, and every paper at least 40% of its core topics.                                                            |
| **Staff**     | 80% of core topics counting mastered, every paper at least 70%, and every high-priority core topic at least Cleared.                              |
| **Principal** | Every core topic mastered and none Rusty.                                                                                                         |

**Keeping a rank:** if you fall below your rank's requirements (usually because topics went rusty), the Today screen shows **"Rank at risk"** with the topics to review. After **7 days** still below, the rank drops one step. Ranks are re-earned the same way they were first earned.

---

## 8. Soft gates and the recommended path

Nothing is locked. Soft gates mean:

- Rewards (XP, rank, module and paper completion) come only from passing checks, never from reading or clicking.
- The app recommends what to do next; going off-path is allowed and is still rewarded.

### Core and optional topics

- Every topic is **core** or **optional** (the `tier` field in `syllabus.ts`). 68 topics are core and 8 are optional extras, such as segment trees and consensus algorithms.
- Optional topics can be read and quizzed like any other topic, and they earn XP.
- They never count toward ranks, paper percentages or module completion, and Next up never suggests them.
- The syllabus tree shows them with an "Optional" label.

### Next up

**Next up** (shown on Today and in the reader's top bar) is chosen in this order:

1. Due reviews, oldest due first (rusty ones first of all).
2. A core topic you are already Reading but haven't cleared.
3. The next New core topic on the **path**:
   - Papers in priority order: Backend & Java, Frontend & React, System Design, Senior Skills, DevOps/Cloud/AI, Systems Fundamentals, and **DSA last**.
   - Inside a paper: modules and topics in syllabus order, high-priority topics first within a module.
   - Inside DSA: all tier-1 topics (arrays, linked lists, stacks, queues, searching and sorting, trees) before tier-2 topics (heaps, graphs, dynamic programming, greedy, backtracking).

Optional topics are never suggested.

Opening a topic far from the path shows a small "Off path" label. There is no penalty.

### Completion

**Module complete:** every core topic in it is Cleared. **Paper complete:** every module complete. Both show a badge on the syllabus tree. Mastery percentages per paper appear on the Profile page and count core topics only.

---

## 9. Daily quests

### 9.1 Game day

A game day runs from **04:00 to 04:00 local time**. Study at 1 a.m. counts toward the day you started. Every daily feature (quests, streak, heatmap, minutes) uses the game day.

### 9.2 The three quests

Quests are generated the first time you open the app on a game day and don't change for the rest of that day.

| Slot        | Quest                                                                                                                        | If it doesn't apply                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **Review**  | Pass N due reviews, N = min(reviews due, 8)                                                                                  | No reviews due → "Do one practice quiz on a cleared topic" |
| **Learn**   | Make progress on new material: 30 focused minutes on uncleared topics, **or** clear any topic                                | Everything cleared → "Do 2 practice quizzes"               |
| **Stretch** | Rotates: solve a linked problem · 45 focused minutes · pass a quiz in a paper untouched for 7+ days · score 100% on any quiz | Skip options that can't apply today                        |

### 9.3 Intensity

Chosen in Settings; changes quest sizes, not rules.

| Intensity    | Review quest cap | Learn quest | Stretch quest |
| ------------ | ---------------- | ----------- | ------------- |
| Light        | 5                | 20 minutes  | Off           |
| **Standard** | 8                | 30 minutes  | On            |
| Intense      | 12               | 60 minutes  | On            |

The core syllabus is estimated at 266 hours of study (optional topics add about 29). At about 1.5 hours a day that is roughly 6 months to clear every core topic, with reviews continuing after.

---

## 10. Streaks

- A game day **counts** if you complete at least one quest. Opening the app or reading alone doesn't count.
- **Streak freezes:** you earn 1 for every 7 consecutive counted days, and can hold at most 2. A freeze is used automatically on a missed day, and the streak carries on.
- A missed day with no freeze resets the current streak to 0. Longest streak is kept.
- Milestone XP at 7, 30 and 100 days (§6.1).

---

## 11. Screens

| Screen                 | Purpose                                                                                                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Today** (home)       | Quests with progress, reviews due (with a "Start reviews" button), streak and freezes, level/XP bar, rank (and "at risk" warning), Next up.                                                                        |
| **Reader**             | Existing reader. Topic header shows state and stage. The end of every topic has a **Take the clear quiz** (or **Practice**) button, replacing "Mark done". Syllabus tree shows state icons, due and rusty markers. |
| **Quiz**               | One question per screen, then results with explanations, section links, flags, XP earned, level-ups.                                                                                                               |
| **Review session**     | Runs all due reviews back to back, with a summary at the end.                                                                                                                                                      |
| **Profile & progress** | Rank ladder with what's needed for the next rank, XP history, mastery by paper, review forecast (next 14 days), study heatmap.                                                                                     |
| **Problems**           | Existing page; solving a linked problem gives XP and can complete the stretch quest.                                                                                                                               |
| **Settings**           | Existing settings plus intensity, flagged questions, and data export/import.                                                                                                                                       |

### Tone

- Celebrations (XP earned, level-ups, new rank, mastered topic) appear on the results screen only. No sounds. Animations respect reduced motion.
- No guilt messaging. Missed days are shown plainly; freezes and rank-at-risk give a clear way back.

---

## 12. Existing progress (from v2)

Your v2 data carries over when v3 first loads:

| v2 data                                             | Becomes in v3                                                                                                                     |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Topic `done`                                        | **Cleared at stage 1, review due today.** No clear-quiz XP (it wasn't earned by quiz); passing the review earns normal review XP. |
| Topic `needs_review`                                | Cleared at stage 1, review due today.                                                                                             |
| Topic `in_progress`                                 | Reading.                                                                                                                          |
| Topic `not_started`                                 | New.                                                                                                                              |
| Daily log, minutes, notes, problem status, settings | Kept as they are.                                                                                                                 |
| Streak                                              | Recalculated with the new rules from the existing daily log.                                                                      |

So anything you marked done in v2 has to be proven once with a review before it counts.

---

## 13. Open questions

To settle after a few weeks of real use:

- Are 10-question clear quizzes and 5-question reviews the right sizes?
- Is the 80% pass mark too strict for analyse-level-heavy topics?
- Should practice quizzes give a small amount of XP (for example 5, once a day) to reward drilling?
- Add boss battles (end-of-module mock interviews) or a skill-tree map later?
