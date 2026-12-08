# STAR method: Situation, Task, Action, Result; story bank construction

## In one line

STAR is a simple shape for answering "tell me about a time…" questions. It has four parts: the Situation, your Task, the Actions you took, and the Result. A **story bank** is a set of 6–8 prepared stories that you can use for most behavioural questions.

## Why interviewers ask this

- Behavioural rounds decide many senior offers. Interviewers want proof from your past work, not opinions about what you would do.
- They listen for what **you** did, your judgement, and the measurable result.
- A clear structure makes your answer easy to follow, even in a second language.

## The four parts

```mermaid
flowchart LR
  S["Situation: the context"] --> T["Task: your goal"]
  T --> A["Action: what you did"]
  A --> R["Result: what changed"]
```

| Part      | Question it answers                   | Share of the answer |
| --------- | ------------------------------------- | ------------------- |
| Situation | Where were you, and what was wrong?   | About 10%           |
| Task      | What were you responsible for?        | About 10%           |
| Action    | What did **you** do, step by step?    | About 60%           |
| Result    | What changed? Use numbers if you can. | About 20%           |

- Keep the Situation and Task short: two or three sentences together.
- Spend most of the time on the Action. That is where the interviewer learns how you work.
- End with the Result, and add one line about what you learned or what changed after.

### How long

A good answer takes **about two minutes** when spoken, and at most three. People speak about 130–150 words per minute, so that is roughly 250–400 words. The interviewer will ask follow-up questions for the details you leave out.

## A weak and a strong answer

**Weak:**

> We had performance problems, so we improved the queries and it got better.

There is no context, no number, no clear action and no sign of who did the work.

**Strong:**

> **Situation:** Our checkout API had slowed down over six months. The p99 latency went from 250 ms to 1.4 seconds, and about 3% of users left at the payment step.
>
> **Task:** My manager asked me to find the cause and fix it within the sprint.
>
> **Action:** First, I added OpenTelemetry tracing to the checkout path. The traces showed that 80% of the time was one N+1 query in the line-item loader. I replaced it with one batch query. I added an integration test with Testcontainers, so the N+1 could not come back. I also added an alert on the p99 latency SLO.
>
> **Result:** The p99 dropped from 1.4 seconds to 280 ms, and drop-off went back to normal within two days. Six weeks later, the new alert caught a similar problem before customers noticed.

This example is about 130 words, so it takes about **one minute** to say. In a real interview, add a little more detail to the Action. For example, say how you chose between two fixes, or how you got the change reviewed and released safely.

What makes it strong:

- **Numbers:** 250 ms, 1.4 seconds, 3%, 280 ms.
- **Specific actions and tools:** tracing, a batch query, a test, an alert.
- **"I", not "we",** for the work the speaker did.
- **A lasting effect:** the alert caught the next problem.

## The story bank

Prepare **6–8 real stories** before the interview. Each story should fit several types of question.

```mermaid
flowchart TD
  Bank["Story bank"] --> A["Hard technical problem"]
  Bank --> B["Disagreement"]
  Bank --> C["Failure or mistake"]
  Bank --> D["Initiative beyond your role"]
  Bank --> E["Mentoring or helping others"]
  Bank --> F["Tight deadline or pressure"]
  Bank --> G["Ambiguous problem"]
  Bank --> H["System you designed"]
```

For each story, write short notes:

1. Situation and Task: two or three sentences.
2. Action: five to eight bullet points of what you did.
3. Result: numbers, dates and what happened later.
4. Which questions it can answer.

Do not write a full script. Memorise the shape and the numbers, not the exact words.

### Which story for which question

| Question                                       | Story type                 |
| ---------------------------------------------- | -------------------------- |
| "Tell me about a hard technical problem."      | Hard technical problem     |
| "Tell me about a conflict with a colleague."   | Disagreement               |
| "Tell me about a time you failed."             | Failure or mistake         |
| "Tell me about a time you took initiative."    | Initiative                 |
| "How have you helped others grow?"             | Mentoring                  |
| "How do you work under pressure?"              | Tight deadline             |
| "How do you deal with unclear requirements?"   | Ambiguous problem          |
| "Tell me about a system you designed."         | System you designed        |
| "Tell me about influencing without authority." | Disagreement or initiative |

### One story, many questions

Take one story about migrating a login system. Change the focus of the Action and Result to match the question:

| Question asked         | What you stress                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------- |
| Hard technical problem | Moving 5 million users with no downtime, and how you tested it                      |
| Disagreement           | The PM wanted one big release; you showed the risks and agreed on a gradual rollout |
| Mentoring              | You taught two engineers the OAuth flows; one led the next migration                |
| Initiative             | You added missing integration tests before the migration started                    |

## Matching the story to the level

| Level     | Typical story scope                                            |
| --------- | -------------------------------------------------------------- |
| Mid-level | One feature or project, your own work                          |
| Senior    | A larger project, technical decisions, helping others          |
| Staff     | Work across teams, changes to how several teams build software |

A senior candidate with only "I built a feature" stories sounds junior. A mid-level candidate who claims to have "rebuilt the whole platform" sounds unbelievable. Pick stories that match the role.

## Numbers

Good results have numbers:

- Latency or throughput, before and after.
- Users or customers affected.
- Money saved or earned, or cloud cost cut.
- Time saved: build time, deploy time, on-call pages.
- Error rate, incident count, test coverage.

If you do not know the exact number, give an honest estimate: "about 200 customers", "roughly 30% less". Never invent numbers. Interviewers ask follow-up questions, and made-up numbers fall apart.

## Practising

```mermaid
flowchart LR
  W["Write notes"] --> S["Say it out loud"]
  S --> T["Time it"]
  T --> C["Cut the setup"]
  C --> M["Mock interview"]
```

- Say each story out loud at least three times before the interview. Time it.
- Most stories are too long at first, and the setup is usually the problem. Cut it.
- Record yourself once. You will hear filler words and unclear parts.
- Do at least one mock interview with a friend or colleague.

## Common mistakes

- **Saying "we" for everything.** Say what you did: "I led…", "I wrote…", "the team did X, and I owned Y".
- **A long Situation.** Context should take seconds, not minutes.
- **No result, or no numbers.** The story feels unfinished.
- **Hypothetical answers.** "I would…" is not a story. Use a real event.
- **The same story for every question.** Interviewers want to see range.
- **Reading a script.** It sounds stiff. Know the shape and speak naturally.

## How to answer in the interview

_Q: How do you pick a story for a behavioural question?_
A: Before the interview, I map each of my stories to two or three types of question. When a question comes, I pick the story whose strongest point matches it. If two stories fit, I choose the more recent one. If I am not sure what they want, I ask one short question, like "would you like a technical or a team example?"

_Q: How long should a STAR answer be?_
A: About two minutes, and at most three. I keep the Situation and Task to a few sentences and spend most of the time on my actions. Then I give the result with numbers. The interviewer can always ask for more detail, so I do not try to say everything.

_Q: How do you answer "tell me about a time you failed"?_
A: I pick a real failure of judgement or process, not something careless. I say clearly what I did wrong and what it cost, without blaming others. Then I explain what I changed, and how that change helped later. The story shows that I learn and improve, which is what the question is about.

_Q: How do you answer "what is your biggest weakness"?_
A: I give a real weakness and how I manage it. For example, I sometimes research a problem for too long when a quick decision would be enough. Then I say what I do about it: now I set a time limit of two days, write up what I found, and decide. I avoid fake weaknesses like "I work too hard", because they sound dishonest.

_Q: What if the interviewer interrupts your story?_
A: I answer the follow-up question directly, because it shows what they care about. Then I go back briefly: "To finish the earlier point, the result was…". Interruptions usually mean the interviewer is interested. I stay flexible and do not insist on my prepared order.

_Q: Can you tell the same story to two interviewers at one company?_
A: Yes, if it is a strong story and it fits the question. Different interviewers usually score different skills. I change the focus to match the question, for example the technical part for one and the teamwork part for the other. I still try to show range across the whole interview day.

## Words to know

| Term                 | Meaning                                                     |
| -------------------- | ----------------------------------------------------------- |
| Behavioural question | A question about how you acted in a real past situation.    |
| STAR                 | Situation, Task, Action, Result: a shape for these answers. |
| Story bank           | A prepared set of real stories for behavioural rounds.      |
| Situation            | The background of the story.                                |
| Task                 | What you were responsible for.                              |
| Action               | The steps you took yourself.                                |
| Result               | What changed because of your actions.                       |
| Impact               | The effect of your work, ideally measured.                  |
| Ownership            | Taking responsibility for a result, not just a task.        |
| Follow-up question   | A question the interviewer asks to get more detail.         |
| Range                | Showing different skills across different stories.          |
| Trade-off            | What you give up to get something else.                     |
