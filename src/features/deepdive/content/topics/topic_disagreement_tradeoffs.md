# Disagreement, tradeoffs, and influence without authority

## In one line

Senior engineers disagree often: about designs, scope and priorities. The skill is to make your case clearly with evidence and accept decisions that go against you. You also need to know the few cases where you must escalate.

## Why interviewers ask this

- "Tell me about a time you disagreed" is one of the most common behavioural questions.
- Interviewers check two things: can you push back with evidence, and can you commit once a decision is made?
- Senior work needs influence across teams, where you have no authority. They want to hear how you get decisions made.

## Disagree and commit

The idea is simple: argue well before the decision, then support the decision fully, even if you lost. Amazon made the phrase famous, but most good teams work this way.

```mermaid
flowchart TD
  S["State your case once, with evidence"] --> L["Listen to the other side"]
  L --> D{"Decision"}
  D -->|your way| E1["Do it well"]
  D -->|another way| X{"Risk to safety, data, law or ethics?"}
  X -->|no| E2["Commit and do it well"]
  X -->|yes| Esc["Escalate"]
```

1. **State your case clearly**, in writing if it matters. Use evidence, not volume.
2. **Listen** to the other side. Try to state their view better than they did. This is called **steelmanning**.
3. **Change your mind** if their argument is better. Say so openly.
4. If you still disagree, say it **one more time**, then accept the decision.
5. **Do the chosen plan well.** No slow work, no "I told you so" later.

### Make your case once, well

Repeating the same point ten times does not help. People stop listening. One clear, written message works better:

```text
Subject: Auth migration: 2 weeks or 4 weeks?

I have three concerns about the 2-week plan:
1. The data backfill took about 10 days in our last similar migration (ticket link).
2. We have no rollback plan yet, and 2 weeks leaves no time to write one.
3. The cutover date falls in the same week as our team's on-call rotation.

Proposal: 4 weeks, with a tested rollback plan and a cutover after on-call.
If 2 weeks is fixed, I suggest we ship the API changes first and move the schema change later.

Happy to talk it through. I'll go with whatever we decide.
```

This message works because it is specific, has evidence, offers an alternative, and promises to commit.

## Influence without authority

You usually cannot tell peers or other teams what to do. Influence comes from trust and clear thinking.

| Tactic                                | Why it works                                                      |
| ------------------------------------- | ----------------------------------------------------------------- |
| Start with the problem                | "I'm worried about X" invites help; "we must do Y" starts a fight |
| Write a short doc with options        | People read one page; they skip long chat threads                 |
| Talk to key people before the meeting | You learn their concerns early and fix them in the proposal       |
| Build a small prototype               | A working example convinces faster than arguments                 |
| Give way on small points              | You keep trust for the points that really matter                  |
| Show the cost of no decision          | "If we do not decide this week, we miss the release"              |
| Choose few fights                     | Only a few strong opinions each quarter keep their weight         |

```mermaid
flowchart LR
  P["Find who decides"] --> O["Talk to them one by one"]
  O --> W["Write a one-page doc"]
  W --> M["Meeting: present, listen, decide"]
  M --> F["Send a short summary with owners"]
```

The follow-up summary matters. It records what was decided and who does what, so the decision does not fade away.

## Talking about trade-offs

A **trade-off** is what you give up to get something else. Seniors name the trade-off clearly and tie the choice to the context.

| Trade-off                   | How to say it                                                                                                  |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Speed or quality            | "A simple version ships in 2 weeks and teaches us what users need. The full version takes 6."                  |
| Build or buy                | "Buying costs about X per month. Building costs two engineers for a quarter, plus maintenance."                |
| General or simple           | "I'll add the abstraction when the second use case appears, not before."                                       |
| Consistency or availability | "For payments I want correct data, even if it is slower. For likes, speed wins."                               |
| Cost or latency             | "Cutting 50 ms costs extra cache. Worth it for checkout, not for reports."                                     |
| Now or later                | "Fixing this debt takes 2 weeks now, or about a day of slowdown every month."                                  |
| Compatible or clean break   | "Breaking the API is faster for us, but ten client teams must change. I'd keep both versions for one quarter." |

There is rarely a "best" option in general. There is a best option **for this use case**, and you should say which use case you mean.

## When someone disagrees with you

| Weak reaction      | Strong reaction                                     |
| ------------------ | --------------------------------------------------- |
| Defend at once     | Ask what their real concern is                      |
| Take it personally | Treat it as feedback on the design, not on you      |
| Argue every point  | Agree with what is right; hold firm on what matters |
| Try to win         | Try to find the right answer                        |

Ask for criticism on purpose, for example: "What would break first in this design?"

Weak designs get caught early, and strong designs get stronger.

## When to escalate

Escalate only when the decision puts something serious at risk:

- **Correctness:** shipping code you know is broken.
- **Security or privacy:** putting user data at risk.
- **Law and compliance:** for example GDPR or payment rules.
- **Ethics:** misleading users.
- **One-way doors:** decisions that are very hard to undo, like deleting data or breaking a public API.

How to escalate well:

1. Explain the risk again to the person who decided, in writing.
2. Make the risk concrete: what can happen, to whom, how likely, how bad.
3. If it is still unresolved, go one level up, and tell the decider that you are doing so.
4. Stay open. The higher level may know something you do not.

Escalation spends a lot of trust. Use it rarely, and only for real risks.

## Common mistakes

- **Disagreeing about everything.** You become "the person who always pushes back", and people stop listening.
- **Repeating the same argument.** State it once well, then move on.
- **Arguing in chat.** Long threads repeat the same points. Write a short doc or meet.
- **Working slowly on a decision you lost.** Either escalate for a real reason, or commit fully.
- **Making it personal.** Talk about the approach, not the person.
- **Criticism with no alternative.** Always bring another option.
- **Escalating small things.** It wastes trust you will need later.

## How to answer in the interview

_Q: Tell me about a time you disagreed with your manager._
A: I would tell a STAR story with a clear structure. I explain the disagreement and the evidence I brought, and that I said it once, clearly, often in writing. Then I say what was decided and how I committed to it, even if it was not my option. I finish with the result and what I learned from the other side's view.

_Q: How do you influence a team you have no authority over?_
A: I start with the problem, not my solution, because that invites people to help. I write a short doc with two or three options and the trade-offs. Before the meeting, I talk to the key people one by one and use their concerns to improve the proposal. After the decision, I send a summary with owners, so it actually happens.

_Q: When would you escalate instead of committing?_
A: I escalate only when the decision risks correctness, security, user data, legal rules or ethics, or when it is very hard to undo. For example, shipping without a needed security review is a reason to escalate. Choosing a different framework than I wanted is not; I commit and move on. When I escalate, I tell the decider first and make the risk concrete.

_Q: How do you handle a colleague who keeps pushing a different design?_
A: First I make sure I really understand their concern, and I say it back to them. If their point is good, I change the design. If we still disagree, we both write down the options with trade-offs, so the choice is based on evidence. If that does not settle it, we ask the tech lead or the team to decide, and we both commit.

_Q: How do you react when someone criticises your design?_
A: I ask for criticism early, because finding problems in a doc is much cheaper than in production. I listen, repeat the concern to check that I understood, and ask for an example. Then I either change the design or explain my reasons. I try to separate the design from myself, so feedback does not feel personal.

_Q: How do you decide between two good technical options?_
A: I first name the trade-off, for example consistency against availability, or speed against quality. Then I look at what this use case needs most. Payments need correct data even if they are slower, while a dashboard can show slightly old data. I also prefer the option that is easier to undo, when the two are close.

_Q: What is the hardest part of disagree and commit?_
A: The commit part. After arguing for another option, you must do the chosen plan really well, with no hidden resistance. The team must trust that both your disagreement and your commitment are honest. If the chosen plan later fails, I help fix it instead of saying "I told you so".

## Words to know

| Term                        | Meaning                                                             |
| --------------------------- | ------------------------------------------------------------------- |
| Disagree and commit         | Argue your view, then fully support the final decision.             |
| Steelmanning                | Stating the other side's best argument, fairly.                     |
| Influence without authority | Getting decisions made without being anyone's manager.              |
| Trade-off                   | What you give up to get something else.                             |
| Escalate                    | Take a decision to a higher level.                                  |
| One-way door                | A decision that is very hard or impossible to undo.                 |
| Stakeholder                 | A person affected by, or interested in, the decision.               |
| Prototype                   | A small, quick version that proves an idea works.                   |
| Alignment                   | People agreeing on the goal and the plan.                           |
| Build or buy                | Choosing between making something yourself or paying for a product. |
| Compliance                  | Following laws and rules, like data protection laws.                |
