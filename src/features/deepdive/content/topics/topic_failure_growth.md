# Discussing failure and growth: post-mortems, blameless retrospectives

## In one line

This topic is about talking calmly and honestly about things that went wrong. In interviews, you tell a failure story that ends in a real change. At work, you run blameless postmortems that fix systems, not people.

## Why interviewers ask this

- "Tell me about a time you failed" is asked in almost every behavioural round. Many candidates answer it badly.
- Interviewers want to see ownership, self-awareness and learning, without excuses and without drama.
- Seniors lead incident reviews. Interviewers check that you know how a good postmortem works.

## The shape of a good failure story

```mermaid
flowchart LR
  O["What you owned"] --> W["What went wrong"]
  W --> L["What you missed"]
  L --> C["What you changed"]
  C --> P["Proof it worked"]
```

1. **What you owned.** Make your responsibility clear. Say "I", not "the team".
2. **What went wrong.** Give specific facts: what broke, for whom, for how long.
3. **What you missed.** What should you have noticed earlier?
4. **What you changed.** A concrete change in how you work, or in the system or process.
5. **Proof it worked.** Show that the change helped later.

Step 5 is the one most people skip, and it matters most. A lesson with no proof is just an apology.

## A weak and a strong story

**Weak:**

> We had a bug in production once. It was hard to find. I learned to write better tests.

There are no facts, no clear ownership, and the lesson is too general.

**Strong:**

> **Owned:** I owned the service that ranks the products on our home page. I released a new ranking model behind a feature flag, planned for 5% of users.
>
> **Went wrong:** I set up the flag wrongly. All of our most active users got the new model, not a random 5%. Their results were worse for six hours, until customer support noticed.
>
> **Missed:** I had tested the flag with one user id, but not with the user groups turned on. No test covered the group logic.
>
> **Changed:** I added integration tests for the group logic. I also wrote a three-step rollout checklist: check the percentage, check that no group gets 100%, and check the traffic split on the dashboard. It is now part of our release template.
>
> **Proof:** Six months later, a colleague used the checklist and caught the same kind of mistake before release.

What makes it strong:

- Clear facts: the flag, the wrong user group, six hours.
- The speaker owns the mistake and does not blame others.
- The change is concrete: tests and a checklist that others now use.
- There is proof that the change helped.

## Which failure to choose

Choose a failure of **judgement or process**, not of basic skill.

| Good choices                               | Why they work                                          |
| ------------------------------------------ | ------------------------------------------------------ |
| You underestimated the work                | Common, and the lesson is useful to others             |
| You released without enough monitoring     | You fixed it, and the lesson can be reused             |
| You chose the wrong design                 | Easy to explain; happens to every engineer             |
| You raised a risk too late                 | Shows a communication lesson, not only a technical one |
| You did not push back when you should have | Shows growth in ownership                              |
| You built something too complex            | Shows you learned to keep things simple                |

| Choices to avoid                        | Why                                          |
| --------------------------------------- | -------------------------------------------- |
| A disaster from carelessness            | Raises doubts about hiring you               |
| A fake failure, like "I work too hard"  | Interviewers notice, and it sounds dishonest |
| A weakness in a core skill for the role | It disqualifies you                          |
| A story where others were at fault      | It shows no ownership                        |

Tell the story calmly, as facts. You do not need to sound sorry. Mistakes happen; what matters is what you did next.

## Blameless postmortems

A **postmortem** is a written review after an incident. It explains what happened, why, and what will change. **Blameless** means it looks for causes in systems and processes, not for a person to blame.

### Why blameless

- If people fear blame, they hide mistakes, and the same problems come back.
- A person's mistake is usually a sign that the system made the mistake easy.
- Fixing one person helps once. Fixing the process prevents the next incident.

Blameless does not mean nobody is responsible. People still own their work. But the review asks "how did our system allow this?", not "who did this?"

| Blaming                     | Blameless                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------ |
| "Alice deployed the bug."   | "Our pipeline did not run integration tests on this change."                         |
| "Bob ignored the alert."    | "The alert fired 50 times that day, mostly false. It was easy to miss the real one." |
| "Carol forgot the runbook." | "Updating the runbook is not part of our release checklist."                         |

### The postmortem document

```mermaid
flowchart TD
  S["Summary: what broke, who was affected, how long"] --> T["Timeline with times"]
  T --> I["Impact: users, money, errors"]
  I --> R["Root cause"]
  R --> G["What went well, what did not"]
  G --> A["Action items: owner and due date"]
  A --> F["Check again after about 30 days"]
```

- **Timeline:** when it started, when we detected it, when we mitigated it, when it was fully fixed.
- **Impact:** numbers, like failed orders or minutes of downtime.
- **What went well:** for example, the alert fired within two minutes. Keep doing these things.
- **What did not go well:** for example, the runbook was out of date.

### Five whys

Ask "why?" again and again, until you reach a cause in the system that you can fix.

```text
Problem: the site was down for 30 minutes.
Why? The new release crashed at startup.
Why? It read an environment variable that did not exist.
Why? The variable was added to staging, but not to production.
Why? Nothing compares the variables between environments.
Root cause: no check that staging and production config match.
Action: a CI step that fails the release if the two lists differ.
```

Stopping at the first "why" usually gives a trigger, not a root cause. Real incidents often have several causes, so you may follow more than one chain.

### Action items that get done

The most common postmortem failure is action items that never happen.

| Weak action item     | Strong action item                                                        |
| -------------------- | ------------------------------------------------------------------------- |
| "Improve monitoring" | "Alice: add a p99 latency alert for checkout, by 15 March"                |
| "Better tests"       | "Bob: add integration tests for user groups, by 8 March"                  |
| "Update the runbook" | "Carol: rewrite the failover runbook and test it in a drill, by 20 March" |

- Each item has **one owner** and a **date**.
- Keep the list short, about three to five items. Long lists do not get done.
- Track the items like normal work, and check them again after about 30 days.

## Retrospectives

A **retrospective** ("retro") is a regular team meeting about how the work went. It usually happens at the end of a sprint or project. It uses the same blameless ideas as a postmortem.

- Three simple questions: what went well, what did not, what will we try next?
- Pick one or two changes, with owners. Check them at the next retro.
- Everyone speaks. A senior engineer can help by naming their own mistakes first, which makes it safe for others.

## Common mistakes

- **A fake failure.** "I am a perfectionist" is not a failure story.
- **Blaming others or the situation.** Even if others played a part, talk about your part.
- **No lesson, or a lesson that is too general.** "I learned to test more" says nothing.
- **No proof.** Show that the change helped later.
- **Sounding very sorry.** Calm facts work better than regret.
- **Postmortems that name people as the cause.** People start hiding problems.
- **Action items with no owner or date.** They will not happen.

## How to answer in the interview

_Q: Tell me about a time you failed._
A: I tell a real story in about two minutes, with a clear structure. I say what I owned, what went wrong with specific facts, and what I should have noticed earlier. Then I explain what I changed, like a new test or a checklist. I finish with proof that the change worked, for example when it caught a later problem.

_Q: How do you run a postmortem?_
A: I keep it blameless, so we ask how the system allowed the problem, not who caused it. We write a timeline with times, the impact in numbers, and the root cause, using five whys. Then we agree on three to five action items, each with one owner and a date. After about 30 days, we check that they are really done.

_Q: Why should postmortems be blameless?_
A: When people fear blame, they hide mistakes and give less information. Then the real causes stay, and the incident comes back. A mistake by one person usually shows a gap in the system, like a missing test or a noisy alert. Fixing that gap protects the whole team, not just one person.

_Q: What makes a good action item?_
A: It is specific, it has one owner, and it has a due date. "Improve monitoring" never gets done, but "add a p99 alert for checkout by Friday" either happens or it does not. I keep the list short, so the team can actually finish it. We track the items like normal work and review them later.

_Q: When was the last time you made a wrong decision?_
A: I pick a recent example, because it shows I am still learning. I explain the decision, the reasons I had at the time, and what new data showed me I was wrong. Then I describe how I corrected it and what I do differently now. I keep it factual and short, and spend most of the time on the change.

_Q: How do you talk about failure without looking bad?_
A: I choose a failure of judgement or process, not a basic skill for the role. I tell it calmly, with facts, and take ownership of my part. I spend more time on the change and the proof than on the mistake itself. That shows the interviewer how I learn, which is what they are really asking.

## Words to know

| Term           | Meaning                                                              |
| -------------- | -------------------------------------------------------------------- |
| Incident       | An unplanned problem that affects users or the business.             |
| Postmortem     | A written review of an incident and what will change.                |
| Blameless      | Looking for causes in systems, not people to blame.                  |
| Retrospective  | A regular team meeting about how the work went.                      |
| Root cause     | The real reason for a problem, not just the symptom.                 |
| Trigger        | The event that started the incident.                                 |
| Five whys      | Asking "why" again and again to reach the root cause.                |
| Mitigation     | A quick step that reduces the damage.                                |
| Action item    | A specific task, with an owner and a date, that comes from a review. |
| Ownership      | Taking responsibility for a result, including mistakes.              |
| Self-awareness | Knowing your own strengths and weak points.                          |
| Feature flag   | A switch that turns a feature on or off without a new release.       |
| In production  | In the live system that real users use.                              |
