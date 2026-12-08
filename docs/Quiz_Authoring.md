# DeepDive v3 — Quiz Authoring Guide

How question banks are written, stored, validated and reviewed. The game rules that use them are in [Game_Design.md](./Game_Design.md) §4–5.

---

## 1. Principles

1. **Test understanding, not wording.** A good question can only be answered by someone who understands the idea, not someone who memorised a sentence from the page.
2. **Every question is grounded in the topic page.** Each one links to the heading it comes from. If the page doesn't cover it, fix the page first or don't ask it.
3. **Every answer is unambiguous.** One defensible correct answer (or set of answers). No "best answer" debates.
4. **Explanations teach.** The explanation says why the right answer is right _and_ why the tempting wrong one is wrong.
5. **The bank is only as good as the page.** Topics flagged in [Roadmap.md](./Roadmap.md) phase 1 for factual fixes or updates are corrected **before** their bank is written, so questions don't lock in outdated facts.

---

## 2. Where banks live

```
src/features/deepdive/content/
├── topics/<topicId>.md          # study page (existing)
├── supplements/<moduleId>.md    # module extras (existing)
└── quizzes/<topicId>.yaml       # question bank (new), one per topic
```

- File name must equal the topic id from `src/features/deepdive/data/syllabus.ts`.
- YAML because code snippets and multi-line explanations are readable with block scalars (`|`), unlike JSON.
- Every topic must have a bank before v3 ships. The validation test (§7) reports missing banks.

---

## 3. File format

```yaml
topic: topic_arrays_kadane
status: draft # draft | reviewed (see §8)
questions:
  - id: kadane-complexity
    type: single
    difficulty: recall
    source: kadanes-algorithm--maximum-subarray-sum
    prompt: What are the time and extra-space costs of Kadane's algorithm?
    choices:
      - O(n) time, O(1) space
      - O(n) time, O(n) space
      - O(n log n) time, O(1) space
      - O(n²) time, O(1) space
    answer: 0
    explanation: |
      One pass over the array, keeping only two running values (`current` and `best`).
      O(n) space would be the DP-table version that stores the best sum ending at every index,
      which Kadane avoids because each step only needs the previous one.

  - id: kadane-all-negative
    type: output
    difficulty: analyse
    source: kadanes-algorithm--maximum-subarray-sum
    prompt: This version starts from zero. What does it return for `[-3, -1, -4]`?
    code:
      lang: java
      text: |
        int maxSubArray(int[] nums) {
            int current = 0, best = 0;
            for (int n : nums) {
                current = Math.max(n, current + n);
                best = Math.max(best, current);
            }
            return best;
        }
    choices: ['0', '-1', '-3', '-8']
    answer: 0
    explanation: |
      `best` starts at 0 and every running sum is negative, so `best` never changes and 0 is returned.
      The correct answer is -1 (the largest single element). That is why both values must be
      initialised to `nums[0]`, not 0.

  - id: boyer-moore-space
    type: fill
    difficulty: recall
    source: boyer-moore-voting--majority-element
    prompt: Boyer-Moore voting finds the majority element in O(n) time and ____ extra space.
    accept: ['O(1)', 'constant', 'constant space']
    explanation: |
      It keeps just one candidate and one counter. A hash map of counts would need O(n) space.

  - id: boyer-moore-validate
    type: truefalse
    difficulty: apply
    source: boyer-moore-voting--majority-element
    prompt: If the input is not guaranteed to have a majority element, the candidate Boyer-Moore returns is still always correct.
    answer: false
    explanation: |
      Without a guaranteed majority the algorithm still returns *some* candidate, but it may not
      appear more than n/2 times. A second pass must count it to confirm.
```

### 3.1 Fields

| Field         | Required | Meaning                                                                                  |
| ------------- | -------- | ---------------------------------------------------------------------------------------- |
| `topic`       | yes      | Topic id; must match the file name.                                                      |
| `status`      | yes      | `draft` or `reviewed` (§8).                                                              |
| `id`          | yes      | Unique within the bank, kebab-case, **never reused or renamed** (stats are keyed by it). |
| `type`        | yes      | One of the types in §4.                                                                  |
| `difficulty`  | yes      | `recall`, `apply` or `analyse` (§5).                                                     |
| `source`      | yes      | Slug of the heading in the topic page the question comes from (§6).                      |
| `prompt`      | yes      | The question. Markdown allowed (inline code, bold).                                      |
| `code`        | no       | `{ lang, text }`, a snippet shown under the prompt with syntax highlighting.             |
| `choices`     | per type | Answer options. 3–5 for `single`/`multi`/`output`.                                       |
| `answer`      | per type | See §4.                                                                                  |
| `accept`      | `fill`   | List of accepted answers.                                                                |
| `explanation` | yes      | Why the answer is right and the main distractor is wrong. Markdown allowed.              |

### 3.2 YAML pitfalls

- A plain (unquoted) value can't contain `: ` (colon and space): YAML reads it as a nested key. Use a `|` block for prompts with code or colons, and quote such choices.
- Quote choices that start with a backtick, `[`, `{`, `"` or `'`, and numbers meant as text (`'0'`, `'-1'`). Inside single quotes, write `'` as `''`.
- Keys must be unique; a repeated key is an error, not an override.

---

## 4. Question types

| Type        | Use it for                                  | `answer` format                | Scoring                                                                 |
| ----------- | ------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------- |
| `single`    | One correct option                          | Index of the correct choice    | Exact                                                                   |
| `multi`     | "Select all that apply"                     | List of indices                | All correct and no wrong ones selected; no partial credit               |
| `truefalse` | A crisp claim, often a common misconception | `true` or `false`              | Exact                                                                   |
| `order`     | Steps of a process, phases, layers          | None: write `choices` in order | Exact order. The app shuffles them for display                          |
| `fill`      | A short term, complexity, keyword, number   | — (use `accept`)               | Case-insensitive, whitespace-collapsed match against any `accept` entry |
| `output`    | Predict what code prints or returns         | Index of the correct choice    | Exact                                                                   |

Rules:

- `fill` answers must be short (one term or value). Long free text can't be auto-scored reliably.
- Don't use "All of the above" or "None of the above".
- Distractors must be plausible: real misconceptions, off-by-one complexities, the neighbouring concept. A distractor nobody would pick wastes the slot.
- Keep `truefalse` to at most 15% of a bank. A coin flip is weak evidence.
- Code in `output` questions must be runnable as written (or obviously a fragment) and its answer checked by actually running it where possible. Java runs with `java File.java`; React snippets run by rendering them with Testing Library in a scratch Vitest test.
- The answer must not depend on luck. If it relies on something only overwhelmingly likely (two objects having different identity hash codes), say so in the explanation.
- A distractor should be something a learner would really pick: the page's _Common mistakes_ are the best source.

---

## 5. Difficulty and bank composition

| Level     | Tests                                                                      | Example                                                        |
| --------- | -------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `recall`  | Knowing a fact, definition or complexity                                   | "What does the `volatile` keyword guarantee?"                  |
| `apply`   | Using the idea on a small, concrete case                                   | "Which cache strategy fits a write-heavy counter?"             |
| `analyse` | Spotting a bug, comparing trade-offs, predicting behaviour in an edge case | "Why does this double-checked locking break without volatile?" |

Each bank needs:

| Rule                         | Target                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Total questions              | **20–25** (minimum 15)                                                                                                   |
| Mix                          | about 30% recall · 50% apply · 20% analyse (checked as 20–40% · 40–60% · at least 10%), at least 4 analyse               |
| Coverage                     | Every H2 section of the topic page has at least one question, except _In one line_ and _Why interviewers ask this_       |
| Interview answers section    | At least 3 questions built from it                                                                                       |
| Common mistakes section      | At least 3 questions built from it (these make the best distractors)                                                     |
| Code                         | DSA, Java, Spring, JavaScript, React and TypeScript modules: at least 4 questions with `code`                            |
| Behavioural topics (Paper 6) | Scenario-style `single`/`multi` (at least 60%): "which answer shows ownership?", "what's missing from this STAR answer?" |

Across the syllabus that's about 1,400–1,700 questions.

### 5.1 What the pilots looked like

The four pilot banks (Collections, React hooks, Caching, STAR) settled on a shape worth copying:

- 23–24 questions: about 9 recall, 11–12 apply, 4 analyse.
- Mostly `single`, 1–2 `multi`, at most 1 `truefalse`, 1 `order`, 1–2 `fill`. Code topics add 5 `output` questions.
- Recall questions come from definitions, tables and _Words to know_; apply questions are small scenarios ("which fits…", "what is the fix…"); analyse questions are bugs, races and trade-offs, often from the interview answers.
- Behavioural banks were almost all scenario `single`/`multi` (about 85%).

---

## 6. Linking to the source section

Headings in topic pages get anchor ids from `rehype-slug` (GitHub style):

- lowercase, punctuation removed, each space becomes `-`.
- `## Kadane's algorithm — maximum subarray sum` → `kadanes-algorithm--maximum-subarray-sum` (the dash and its spaces leave `--`).

The validation test checks every `source` against the real heading slugs of the topic page, so a renamed heading is caught immediately. When you rename a heading, update the questions that point to it.

---

## 7. Validation

`npm test` runs a content test (see [Technical_Design.md](./Technical_Design.md) §9) that fails if:

- a bank's YAML doesn't parse (including duplicate keys) or doesn't match the schema, which also rejects unknown fields, so a typo like `answers:` is caught;
- `topic` doesn't match the file name or isn't in the syllabus;
- a question id is duplicated within the bank;
- `answer` indices are out of range, `multi` has fewer than 2 correct answers or no wrong one, or `order` has fewer than 3 items;
- a question repeats a choice or uses "All of the above" / "None of the above";
- a `source` slug isn't a section heading (H2 or below) in the topic page;
- the bank breaks the composition rules in §5 (reported as warnings while `status: draft`, errors once `reviewed`).

It also checks that every topic has a page and that every Mermaid diagram in the pages parses. Then it prints a coverage report: topics without banks, sections without questions, and counts by type and difficulty.

The code is in `src/features/deepdive/quiz/` (`schema.ts`, `bank.ts`, `validate.ts`) and `content/content.test.ts`. The example in §3 is checked against the schema by `quiz/bank.test.ts`.

---

## 8. Workflow

1. **Page first.** Make sure the topic page is correct and current (Roadmap phase 1).
2. **Draft.** Claude drafts the bank from the page, following this guide, with `status: draft`. Start from the slugs the content test prints for the page, so every H2 gets a question.
3. **Check code.** Run every `output` snippet and confirm the answer.
4. **Validate.** `npm test` passes.
5. **Review.** You read every question and explanation. Fix anything ambiguous, too easy or wrong. Then set `status: reviewed`.
6. **Use and flag.** Questions flagged in the app (Game_Design §4.3) are exported from Settings and fixed in the repo.

Draft banks can be used in the app (so you're not blocked), but their questions show a small "draft" label on the results screen.

### Changing questions later

- Fixing wording, choices or explanations: edit in place and keep the `id`.
- Changing what a question tests: give it a **new id** and delete the old one. Stats for the old id are simply ignored.
