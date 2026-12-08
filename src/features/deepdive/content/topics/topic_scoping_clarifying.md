# Scoping & clarifying questions: requirements, constraints, assumptions in interviews

## In one line

Scoping means asking a few sharp questions before you solve a problem, so you solve the right one. You agree on requirements, constraints and assumptions, and you say them out loud.

## Why interviewers ask this

- Design and coding prompts are vague on purpose. Interviewers watch whether you find the real problem before you start.
- Good questions show judgement and experience. Bad or missing questions are one of the clearest signs of a junior candidate.
- Real projects work the same way. Engineers who clarify first build the right thing the first time.

## What scoping gives you

```mermaid
flowchart LR
  P["Vague prompt"] --> J{"Your first move"}
  J -->|start drawing at once| W["You may solve the wrong problem"]
  J -->|ask, then summarise| R["You solve the problem they mean"]
```

1. **Agreement:** you and the interviewer agree on what is in scope and what is not.
2. **Hidden constraints:** interviewers often keep important details until you ask.
3. **A signal of seniority:** choosing the right questions is itself part of the score.

## Three kinds of input

| Kind        | Meaning                                         | Example                                  |
| ----------- | ----------------------------------------------- | ---------------------------------------- |
| Requirement | What the system must do, or how well            | "Users can send messages to groups"      |
| Constraint  | A limit you cannot change                       | "It must run on our existing Postgres"   |
| Assumption  | Something you decide yourself, and say out loud | "I'll assume text messages only for now" |

When the interviewer does not know or does not care, make an assumption, say it, and move on.

## Scoping a coding question

Ask only what changes your solution:

| Question                               | Why it matters                                |
| -------------------------------------- | --------------------------------------------- |
| How large can the input be?            | n = 100 and n = 10⁹ need different algorithms |
| Can there be duplicates?               | Changes the data structure and edge cases     |
| What should empty input return?        | A common edge case                            |
| Are negative numbers or zero allowed?  | Changes sums, products and boundary checks    |
| Can I change the input in place?       | Saves memory                                  |
| Must the output be in a certain order? | Sorting may or may not be needed              |
| Does the data fit in memory?           | Streaming input needs a different approach    |

State your assumption before you code:

> I'll assume the array fits in memory and has at least one element. If it could be empty, I'll return an empty list. Is that okay?

For a clear, well-known problem, one or two questions are enough. Too many questions here look like stalling.

## Scoping a system design question

Spend about **5 minutes** of a 45-minute round on scoping. Work through these areas:

```mermaid
flowchart LR
  U["Users and scale"] --> F["Features in and out"]
  F --> N["Latency, consistency, availability"]
  N --> C["Constraints"]
  C --> S["Summary"]
```

| Area           | Questions                                                              |
| -------------- | ---------------------------------------------------------------------- |
| Users          | Who uses it? How many daily users? Which regions? Mobile or web?       |
| Features       | What must the first version do? What can wait?                         |
| Traffic shape  | More reads or more writes? Are there big spikes?                       |
| Latency        | What response time do users expect, at p99?                            |
| Consistency    | Must every read be up to date, or is a short delay fine?               |
| Availability   | How bad is downtime? 99.9% or 99.99%?                                  |
| Data rules     | Personal data? Payments (PCI DSS)? Data that must stay in one country? |
| Existing parts | A new system, or one that must fit into existing services?             |

You do not need every answer. Pick the five or six that change the design most.

### Example: "Design a chat system"

```text
Me: How many daily users, and where are they?
Interviewer: 50 million, all over the world.
Me: One-to-one, groups, or both? Is there a group size limit?
Interviewer: Both. Groups of up to 200.
Me: Text only for the first version, or media too?
Interviewer: Text only.
Me: Do we need read receipts and online status?
Interviewer: Yes, both.
Me: What delivery time do you expect, and must order be kept?
Interviewer: Under 200 ms, in order inside each chat.
```

Then **summarise** before you design:

> So: a global, text-only chat for 50 million daily users. It has one-to-one chats and groups up to 200, read receipts and online status. Messages arrive in under 200 ms, in order per chat. End-to-end encryption is out of scope. I'll start with the high-level design.

The summary is the most valuable minute of the round. It confirms you agree, and it gives the interviewer one last chance to add something.

## Scoping a behavioural question

If a behavioural question is broad, one short question helps you pick the right story:

> Would you like an example of a conflict inside my team, or with another team?

Ask one question at most, then tell the story. More than one sounds like you are avoiding the question.

## Scoping in real work

The same habit matters on the job. Before you build a feature, clarify:

- **The problem:** what user pain are we solving, and how will we measure success?
- **The scope:** what is in the first release, and what is explicitly out?
- **The constraints:** deadline, budget, systems we must use, rules we must follow.
- **The risks:** what could make this fail, and what do we do then?

Write the answers in a short document and share it. Most project problems come from different people having different scopes in their heads.

## How much to scope

Scope in proportion to how unclear the problem is.

| Prompt                             | Scoping                                  |
| ---------------------------------- | ---------------------------------------- |
| Clear coding problem               | One or two questions                     |
| Machine coding problem             | 5–10 minutes: features in priority order |
| Open system design ("Design Uber") | About 5 minutes, then a summary          |
| Interviewer says "you decide"      | State your assumptions and move on       |

## Common mistakes

- **No questions at all.** You design for a problem the interviewer did not mean.
- **Too many questions.** Fifteen minutes of questions and no design looks like stalling.
- **Questions that do not change anything.** Ask only when the answer changes your solution.
- **No summary.** You miss the chance to confirm you agree.
- **Asking too late.** Finding a key constraint halfway through means redoing work.
- **Ignoring hints.** When the interviewer adds a constraint, like "it must work offline", change your plan at once.
- **The same script for every problem.** Asking about read/write ratio for a problem without reads sounds memorised.

## How to answer in the interview

_Q: How long should you spend scoping in a 45-minute design round?_
A: About five minutes, and never more than ten. That leaves time for the high-level design, one or two deep dives and a short wrap-up. If the interviewer seems impatient, I state my remaining assumptions and start. I can always come back to a question later if it matters.

_Q: What questions do you ask first in a system design round?_
A: I ask about users and scale first, then the must-have features for the first version. Next I ask about latency, consistency and availability, because these drive the biggest design choices. I also ask about special data, like payments or personal data. Then I summarise what we agreed and start the design.

_Q: What do you do if the interviewer says "you decide"?_
A: I make a reasonable assumption, say it out loud and move on. For example, I assume ten million daily users and that a delay of a few seconds is fine for the feed. I write the assumptions down where the interviewer can see them. If one turns out to matter, I can change it later and show how the design changes.

_Q: What if two requirements conflict?_
A: I point out the conflict and ask which one wins. For example, very low latency and strong consistency across regions pull in opposite directions. I explain the trade-off in one or two sentences and suggest what I would choose. That turns a hidden problem into a clear decision.

_Q: How do you avoid looking like you are stalling?_
A: Every question I ask should change my design or my code. After a few questions, I summarise and commit to a plan, even if some details are still open. I say that I will make assumptions for the rest and revisit them if needed. Stalling produces questions without a plan, while scoping always ends in a plan.

_Q: How do you scope work in your current job?_
A: Before I start a feature, I write a short document with the problem, the success measure, what is in and out of scope, and the main risks. I review it with the product manager and one other engineer. This usually takes an hour and often removes a week of wrong work. It also gives us something to point to when new requests arrive.

## Words to know

| Term                       | Meaning                                                  |
| -------------------------- | -------------------------------------------------------- |
| Scope                      | What is included in the work, and what is not.           |
| Requirement                | Something the system must do, or how well it must do it. |
| Functional requirement     | A feature: what the system does.                         |
| Non-functional requirement | A quality: speed, uptime, security, cost.                |
| Constraint                 | A limit you cannot change.                               |
| Assumption                 | Something you decide and state, when it is not given.    |
| Out of scope               | Agreed not to be part of this work.                      |
| Edge case                  | Unusual input that can break simple code.                |
| Stalling                   | Asking questions to avoid starting.                      |
| Trade-off                  | What you give up to get something else.                  |
| Latency                    | How long one request takes.                              |
| Throughput                 | How many requests are handled per second.                |
