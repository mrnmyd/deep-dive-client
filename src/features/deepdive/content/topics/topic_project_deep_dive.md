# Project deep dive: presenting your project, architecture, decisions, impact

## In one line

In a project deep dive, you explain one real project from your work. You cover the problem, the architecture, your role, the key decisions and the result. Then the interviewer asks hard follow-up questions to test how deeply you understand it.

## Why interviewers ask this

- It is the best way to check real experience. Anyone can learn a textbook design, but only the people who built a system can answer deep "why" questions about it.
- Interviewers use it to judge your level: the scope you owned, the trade-offs you made, and how you measured success.
- It tests communication: can you explain a complex system clearly, at the right level of detail, in a limited time?

## What the round looks like

1. You get 5–15 minutes to present one project, often with a whiteboard or a shared drawing tool.
2. The interviewer interrupts with questions, or waits until the end.
3. Most of the time goes to follow-up questions: why, what if, what would you change.
4. Some companies ask you to choose the project. Others ask for "the most complex system you worked on".

## Choosing the project

Pick one project that fits these points:

| Point                          | Why it matters                                                |
| ------------------------------ | ------------------------------------------------------------- |
| You had a large, clear role    | You can answer detailed questions about your part             |
| It had real technical problems | There are decisions and trade-offs to discuss                 |
| It had measurable results      | You can show impact with numbers                              |
| It is recent                   | You remember the details, and the tools are current           |
| It fits the role               | A backend role wants backend depth; a senior role wants scope |

Prepare one main project and one backup. A backup helps if the interviewer asks for a different kind of example.

## The structure

```mermaid
flowchart LR
  C["Context and problem"] --> R["Your role"]
  R --> A["Architecture"]
  A --> D["Key decisions"]
  D --> H["Hardest problem"]
  H --> I["Results"]
  I --> L["What you would change"]
```

| Part                  | What to say                                           | Time        |
| --------------------- | ----------------------------------------------------- | ----------- |
| Context and problem   | The business, the users and what was wrong or missing | 1 minute    |
| Your role             | Team size, what you owned, what others owned          | 30 seconds  |
| Architecture          | A simple diagram and the main request flow            | 2–3 minutes |
| Key decisions         | Two or three choices, with the options and trade-offs | 2–3 minutes |
| Hardest problem       | One deep technical problem and how you solved it      | 2 minutes   |
| Results               | Numbers: latency, cost, users, incidents, revenue     | 1 minute    |
| What you would change | Honest improvements with what you know now            | 30 seconds  |

## Context and role

Start with the **why**, in plain words:

> We run a food delivery app in three cities. Restaurants complained that orders arrived late at peak times. The old order service was one Rails app, and it slowed down badly above about 300 orders per minute.

Then make your role clear:

> I was one of four backend engineers. I designed the new order pipeline and wrote most of the order and dispatch services. Another engineer owned the restaurant tablet app.

Say "I" for your work and "we" for team work. Be accurate. Interviewers will test any claim you make.

## Architecture

Draw a simple diagram that you can draw in about two minutes. Six to ten boxes are enough.

```mermaid
flowchart LR
  App["Customer app"] --> GW["API gateway"]
  GW --> O["Order service"]
  O --> DB[("Postgres")]
  O --> K["Kafka: order events"]
  K --> D["Dispatch service"]
  K --> N["Notification service"]
  D --> R[("Redis: courier locations")]
```

Then walk through **one request** from start to end:

1. The customer places an order through the gateway.
2. The order service saves it in Postgres and publishes an "order placed" event, using the outbox pattern.
3. The dispatch service reads the event and picks a nearby courier from Redis.
4. The notification service tells the restaurant and the customer.

Know the numbers for each part: requests per second, data size, latency and how many instances run.

## Key decisions

For each decision, give the options, what you chose, and why. Also say what you gave up.

```text
Decision: How should the order service tell other services about new orders?
Options:  (a) direct REST calls  (b) Kafka events
Choice:   Kafka events, with the outbox pattern
Why:      Dispatch and notifications can be slow or down without blocking checkout.
          New consumers, like analytics, can be added without changing the order service.
Cost:     More moving parts, and eventual consistency.
          We had to make every consumer idempotent and watch consumer lag.
```

Good decisions to discuss:

- A database or storage choice.
- Sync calls or events.
- How you split services, or why you did not.
- A build or buy decision.
- How you handled consistency, retries or failures.

## The hardest problem

Pick one problem and go deep. This is where you show real skill.

> At peak, two dispatch instances sometimes picked the same courier. I traced it to a read-then-write race in Redis. I replaced it with a Lua script that checks and reserves the courier in one atomic step. Double assignments dropped from about 40 a day to zero.

Be ready for three levels of "why". For example: why Redis, why a Lua script, and why not a database lock?

## Results

Give numbers, and say how you measured them:

- "Peak capacity went from about 300 to 2,000 orders per minute, measured in a load test and confirmed during a holiday peak."
- "p99 checkout latency dropped from 1.8 seconds to 350 ms."
- "Late-order complaints fell by about 40% in the first month."

If you do not know the exact number, give an honest estimate and say it is an estimate.

## What you would change

End with an honest look back:

> If I did it again, I would add contract tests between services earlier. Two of our incidents came from event format changes that broke a consumer.

This shows maturity. Nobody believes a project had no mistakes.

## Follow-up questions to expect

| Type       | Examples                                                         |
| ---------- | ---------------------------------------------------------------- |
| Why        | Why Kafka and not RabbitMQ? Why Postgres and not MongoDB?        |
| Scale      | What breaks first at 10 times the traffic? How would you fix it? |
| Failure    | What happens if Redis goes down? If a consumer falls behind?     |
| Data       | How do you keep the order and dispatch data consistent?          |
| Operations | How do you deploy? How do you know it is healthy?                |
| Testing    | How did you test the race condition? What tests run in CI?       |
| People     | Who disagreed with the design, and how did you decide?           |
| Hindsight  | What would you do differently?                                   |

Prepare short answers for each type before the interview.

### "What breaks at 10 times the load?"

This question is very common. Have an answer ready:

1. Name the first bottleneck, with a reason. For example, the single Postgres primary for writes.
2. Explain how you would know: which metric would show it.
3. Give the fix and its cost. For example, partition orders by city and accept cross-city queries being harder.

## Preparing

- Write the story on one page, using the structure above.
- Practise drawing the diagram from memory in two minutes.
- Prepare a 2-minute version and a 10-minute version.
- List the numbers you need: traffic, latency, data size, team size, results.
- Ask a colleague to ask you "why?" five times about each decision.

### Confidential details

- Do not share secrets: internal names, customer data, exact revenue or security details.
- Use general terms: "a large payments client", "a few million orders per month".
- If you cannot share something, say so politely and describe it in general terms.

## Common mistakes

- **Too much context.** Ten minutes on the business leaves no time for technical depth.
- **Unclear role.** "We built…" for everything hides what you did.
- **A diagram with 30 boxes.** Keep it to the parts that matter for the story.
- **Decisions with no alternatives.** "We used Kafka" is not a decision. Say what else you considered and why you chose it.
- **No numbers.** Results without numbers sound weak.
- **Claiming more than you did.** Follow-up questions quickly show the truth.
- **Saying the project had no problems.** It sounds unrealistic. Share what you would change.
- **Guessing when you do not know.** Say "I don't know that part, but here is how I would find out."

## How to answer in the interview

_Q: Walk me through a project you are proud of._
A: I start with the problem in one or two sentences, and then my exact role. Next I draw a simple architecture diagram and walk through one request from start to end. Then I explain two key decisions with their trade-offs, and the hardest problem I solved. I finish with measured results and one thing I would change.

_Q: Why did you choose this technology over the alternatives?_
A: I explain the options we considered and the criteria that mattered most for our case, like throughput, team skills or cost. Then I say why the chosen option fit those criteria best. I also say what we gave up, because every choice has a cost. If I would choose differently today, I say that too and explain why.

_Q: What would break first if traffic grew ten times?_
A: I name the first bottleneck and the reason, for example the single database primary that takes all writes. Then I say which metric would warn us, like write latency or CPU on the primary. Next I describe the fix, such as partitioning by city, and what it costs. I also mention cheaper steps we could take first, like batching writes or adding a cache.

_Q: What was your exact role in the project?_
A: I give the team size and then list what I personally owned, for example the design of the order pipeline and the dispatch service. I also say what others owned, so the picture is accurate. Then I give one concrete example of a decision I made myself. Being precise here makes the rest of my answers more believable.

_Q: What would you do differently?_
A: I give one or two honest, specific changes. For example, I would add contract tests between services earlier, because two incidents came from event format changes. I explain what we learned and what we changed afterwards. This shows that I review my own work, not just other people's.

_Q: How did you know the project was a success?_
A: We defined success measures before we started, for example peak orders per minute and p99 checkout latency. We checked them with load tests before the release and with production dashboards after it. I give the before and after numbers. I also mention the business result, like fewer late-order complaints.

## Words to know

| Term                 | Meaning                                                          |
| -------------------- | ---------------------------------------------------------------- |
| Project deep dive    | An interview round about one real project you worked on.         |
| Scope                | How large your area of responsibility was.                       |
| Architecture         | The main parts of a system and how they connect.                 |
| Request flow         | The path one request takes through the system.                   |
| Key decision         | A choice between real options that shaped the system.            |
| Trade-off            | What you give up to get something else.                          |
| Bottleneck           | The part that limits the speed of the whole system.              |
| Impact               | The measurable effect of the work.                               |
| Load test            | A test that sends heavy traffic to measure capacity.             |
| Contract test        | A test that checks two services still agree on a message format. |
| Hindsight            | What you understand now that you did not know then.              |
| Confidential         | Information you must not share outside the company.              |
| Eventual consistency | Data in different places becomes the same after a short delay.   |
