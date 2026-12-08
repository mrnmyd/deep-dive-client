# Technical leadership: code reviews, mentoring, scope management, on-call ownership

## In one line

Technical leadership is how a senior engineer makes the whole team better. The main tools are code reviews, mentoring, managing scope and owning production. You do not need a manager title to do it.

## Why interviewers ask this

- At senior level, the question changes from "can you do the work?" to "do the people around you get better?"
- Interviewers ask for real examples of reviews, mentoring, pushing back and incidents.
- They check that you balance speed and quality, and that you own outcomes, not just tasks.

## What leadership looks like day to day

| Area                | What a senior engineer does                                   |
| ------------------- | ------------------------------------------------------------- |
| Code reviews        | Fast, clear reviews that catch real risks and teach           |
| Mentoring           | Helps others grow, instead of doing their work                |
| Scope               | Makes trade-offs visible and protects the team's focus        |
| On-call             | Treats production health as their job, whoever wrote the code |
| Technical direction | Writes short design docs and drives decisions to the end      |

## Code reviews

```mermaid
flowchart TD
  PR["Pull request"] --> R["Read it fully, run it if needed"]
  R --> Q{"Risk?"}
  Q -->|small and safe| A["Approve quickly"]
  Q -->|style or naming| N["Non-blocking comments"]
  Q -->|bug, security, data loss| B["Block, explain, suggest a fix"]
  Q -->|large or complex| P["Talk or pair for 30 minutes"]
```

### Label every comment

| Label         | Meaning                             | Example                               |
| ------------- | ----------------------------------- | ------------------------------------- |
| `blocking:`   | Must change before merge            | A missing check that allows data loss |
| `question:`   | I do not understand; please explain | Why the retry here?                   |
| `suggestion:` | A better option, author decides     | A clearer name or a simpler loop      |
| `nit:`        | Very small, can ignore              | Extra blank line                      |
| `praise:`     | Something done well                 | A clean refactor                      |

Labels let the author see at once what matters.

### Good review habits

- **Review quickly.** Aim to respond within one working day. Slow reviews block the team more than imperfect code does.
- **Block only for real risks:** bugs, security, data loss, missing tests on important paths.
- **Do not review for taste.** A different style that works is not a problem.
- **Explain why**, and suggest a fix. "This can double-charge on retry. Can we pass the idempotency key here?"
- **Ask for smaller pull requests.** A 2,000-line change gets a weaker review than four 500-line changes.
- **Let tools handle style.** Formatters and linters stop arguments about spaces and commas.

## Mentoring

The goal is that the other person can do it **without you** next time.

| Situation                       | Approach                                        |
| ------------------------------- | ----------------------------------------------- |
| New joiner, complex code        | Pair on the first tasks, then step back         |
| A repeated task, like a release | Show once, watch once, then let them lead       |
| Knowledge many people need      | Write a short doc or a checklist                |
| A junior's pull request         | Explain the reason behind each comment          |
| Someone stuck for days          | Ask questions that guide, before giving answers |

Habits that work:

- **Give real ownership.** Hand over a whole small feature, not just tickets.
- **Praise in public, correct in private.**
- **Share credit.** In demos and reviews, name the people who did the work.
- **Point to resources.** A good article or an old design doc can teach better than a long talk.
- **Check in regularly**, for example a short weekly chat, so problems surface early.

## Managing scope

Junior engineers often say yes to everything. Senior engineers make the **cost** of each request visible, and let the right person decide.

```mermaid
flowchart LR
  Req["New request"] --> E{"Fits in plan?"}
  E -->|yes| Y["Commit"]
  E -->|only if something moves| T["Yes, if we drop or delay X"]
  E -->|not now| L["Later, with a reason"]
  E -->|no| N["No, with an alternative"]
```

Phrases that work:

- "This adds about four weeks. Can we ship a smaller version first and learn from it?"
- "We can do A or B this quarter. Doing both means doing both badly. Which matters more?"
- "Only one team needs this now. I suggest we build it for them first and make it general later."
- "This works, but it will be hard to operate. A simpler option is X."

### When not to push back

- The decision is small and easy to undo. Just do it.
- Your reason is only "I prefer my way". Without evidence, you spend trust for nothing.
- The decision affects another team more than yours. Their view should count more.

## Owning production

```mermaid
flowchart LR
  A["Alert fires"] --> K["Acknowledge"]
  K --> M["Mitigate first: roll back, scale, fail over"]
  M --> U["Update stakeholders"]
  U --> F["Find the root cause"]
  F --> P["Postmortem and follow-ups"]
```

- **Mitigate first.** Stop the damage before you look for the root cause. A rollback is often the fastest fix.
- **Communicate early.** Post short updates in the incident channel, even when you have no answer yet.
- **Care about the service, not who wrote it.** If you are on call, it is yours tonight.
- **Leave it better.** Fix a wrong runbook, add a missing alert, remove a noisy one.
- **Reduce future pages.** The best on-call work makes the next on-call shift quieter.

The topic "Discussing failure and growth" covers postmortems in detail.

## Setting technical direction

- **Write short design docs** for decisions that are hard to undo: the problem, two or three options, the trade-offs, and a recommendation.
- **Record decisions** in short architecture decision records (ADRs), so new people know why things are the way they are.
- **Drive work to the end.** Many projects stop at 80%. A senior engineer finishes the migration and removes the old code.
- **Pay down technical debt on purpose.** Tie it to a real cost, like slower releases or more incidents, and plan it like a feature.

## Common mistakes

- **Slow reviews.** The team waits, and changes pile up into risky, large merges.
- **Reviewing for personal taste.** Authors stop listening to your important comments.
- **Mentoring by doing the work.** People do not grow, and you become a bottleneck.
- **Saying yes to everything.** Quality drops and deadlines slip.
- **"Not my code" on call.** Production health is a team responsibility.
- **Hero culture.** Fixing everything yourself at night hides problems that the team should solve.

## How to answer in the interview

_Q: How do you approach code reviews?_
A: I try to respond within one working day, because slow reviews block the team. I block only for real risks, like bugs, security problems or missing tests on important paths. Everything else is labelled as a suggestion or a nit, so the author knows what matters. For large or tricky changes, I talk to the author directly instead of writing long comment threads.

_Q: How do you mentor a junior engineer?_
A: I start by pairing on their first tasks, then I step back and let them lead. When they are stuck, I ask guiding questions before I give answers. I give them ownership of a whole small feature, not just tickets. In reviews, I explain the reason behind each comment, so they learn the principle and not just the fix.

_Q: How do you push back when a manager adds scope?_
A: I make the cost visible instead of just saying no. For example, I explain that the new request adds about four weeks, and ask what we should move to make room. Sometimes I suggest a smaller first version. The decision stays with the manager, but now it is an informed one.

_Q: How do you handle an incident on a service you did not write?_
A: I acknowledge the alert and focus on stopping the damage first, often with a rollback or a feature flag. I post short updates so stakeholders know what is happening. After that, I find the root cause with logs, metrics and traces, and bring in the owning team if needed. Afterwards, I fix the runbook or alerts that slowed me down.

_Q: How do you lead without being a manager?_
A: I lead through clear writing and follow-through. For an important decision, I write a short doc with options and trade-offs, and get feedback before the meeting. Then I help the team finish the work, including the boring last 20%. People trust you when your proposals are clear and your projects actually finish.

_Q: How do you handle technical debt?_
A: I link each piece of debt to a real cost, like slower releases, more incidents or longer onboarding. That makes it possible to compare with feature work. I suggest a fixed share of each sprint for debt, or I attach the cleanup to a feature in the same area. I avoid big rewrites and prefer small steps that each leave the code better.

## Words to know

| Term                 | Meaning                                                            |
| -------------------- | ------------------------------------------------------------------ |
| Technical leadership | Making the team and the system better without being their manager. |
| Code review          | Reading a teammate's change before it is merged.                   |
| Blocking comment     | A comment that must be fixed before merge.                         |
| Nit                  | A very small comment that the author may ignore.                   |
| Mentoring            | Helping someone grow so they can work without you.                 |
| Scope creep          | Requests that slowly grow the work beyond the plan.                |
| Mitigate             | Reduce the damage of a problem quickly.                            |
| Runbook              | Written steps for handling a specific alert or task.               |
| Postmortem           | A written review of an incident and what to change.                |
| ADR                  | Architecture decision record: a short note about a key decision.   |
| Technical debt       | Shortcuts in code that make future changes slower.                 |
| Ownership            | Taking responsibility for the outcome, not just the task.          |
| Stakeholder          | A person affected by, or interested in, the work.                  |
| Bottleneck           | The part that limits the speed of the whole team or system.        |
