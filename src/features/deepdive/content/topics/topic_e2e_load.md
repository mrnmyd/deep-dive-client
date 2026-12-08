# E2E and load testing: Playwright, k6, JMeter, smoke vs soak vs stress

## In one line

End-to-end (E2E) tests check full user flows through the real system. Load tests check how the system behaves when many users use it at the same time.

## Why interviewers ask this

- Interviewers ask "How do you know your service can handle the traffic?" to see if you measure or just hope.
- Full-stack roles often ask how you test the UI and the API together.
- Knowing the different load test types, and how to read p95 and p99, shows real production experience.

## E2E testing

An E2E test acts like a real user: it opens the browser, clicks, types, and checks what appears on the screen.

### Playwright example

```ts
// Checkout flow: log in, add a product, pay, see the confirmation.
import { test, expect } from '@playwright/test'

test('user can check out', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('test.user@example.com')
  await page.getByLabel('Password').fill(process.env.TEST_PASSWORD!)
  await page.getByRole('button', { name: 'Log in' }).click()

  await page.goto('/products/42')
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await page.getByRole('link', { name: 'Checkout' }).click()
  await page.getByRole('button', { name: 'Pay' }).click()

  await expect(page.getByText('Order confirmed')).toBeVisible()
})
```

### Why Playwright is popular

- **Auto-waiting**: it waits for elements to be visible and ready before it clicks. This removes most `sleep` calls and flaky tests.
- **Role-based locators** like `getByRole` and `getByLabel` find elements the way users and screen readers do. They break less than CSS selectors.
- Runs in Chromium, Firefox and WebKit, and in parallel.
- Saves **traces**, screenshots and videos of failures, so you can see what went wrong in CI.
- Cypress and Selenium are other common tools.

### How many E2E tests is enough?

- Only the **critical user flows**: sign up, log in, search, checkout, payment.
- Usually tens of tests, not hundreds. Everything else is tested lower in the pyramid.
- Each test should set up its own data, usually through the API, not by clicking through the UI.
- Log in through an API call or a saved session, so every test does not repeat the login screens.

## Load testing

Load testing sends many requests to your system and measures how it behaves.

### k6 example

```js
// 100 virtual users for 5 minutes. Fail the test if p95 > 300 ms or errors > 1%.
import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  vus: 100,
  duration: '5m',
  thresholds: {
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
  },
}

export default function () {
  const res = http.get('https://staging.example.com/api/products?page=1')
  check(res, { 'status is 200': (r) => r.status === 200 })
  sleep(1) // think time between user actions
}
```

- A **virtual user (VU)** runs the script in a loop, like one real user.
- **Thresholds** turn the load test into a pass/fail check, so it can run in CI.
- **Think time** (`sleep`) makes the traffic more realistic.

### Tools

| Tool    | Script language       | Notes                                            |
| ------- | --------------------- | ------------------------------------------------ |
| k6      | JavaScript            | Simple, code-based, good for CI                  |
| JMeter  | GUI + XML             | Old and very common in enterprises               |
| Gatling | Java / Scala / Kotlin | Code-based, good reports, popular with JVM teams |
| Locust  | Python                | Easy to write user behaviour in Python           |

## Five kinds of load test

```mermaid
flowchart LR
  Smoke["Smoke: tiny load, does it work?"] --> Load["Load: normal peak traffic"]
  Load --> Stress["Stress: above peak, find the breaking point"]
  Load --> Spike["Spike: sudden jump in traffic"]
  Load --> Soak["Soak: normal load for many hours"]
```

| Test   | Load                       | Duration      | Question it answers                                                |
| ------ | -------------------------- | ------------- | ------------------------------------------------------------------ |
| Smoke  | 1–5 users                  | 1–2 minutes   | Does the script and system work at all?                            |
| Load   | Expected peak traffic      | 15–60 minutes | Do we meet our latency and error targets at normal peak?           |
| Stress | Increase until it breaks   | Until failure | Where is the breaking point, and how does it fail?                 |
| Spike  | Jump from low to very high | Short         | Can we survive a sudden burst, like a sale or a push notification? |
| Soak   | Normal load                | Many hours    | Are there slow problems, like memory leaks or connection leaks?    |

- **Stress** tests also show **how** the system fails. Good systems slow down or reject extra requests with `429` or `503`. Bad systems crash.
- **Soak** tests find problems that only appear over time: memory leaks, full disks from logs, connection pools that slowly run out.

## Reading load test results

### Percentiles, not averages

- **p50** (median): half the requests are faster than this.
- **p95**: 95% of requests are faster. 5% are slower.
- **p99**: the slowest 1%. This is called **tail latency**.
- Averages hide problems. An average of 100 ms can hide a p99 of 3 seconds, and those slow users are real.
- One page often makes many API calls, so many users will hit at least one p99 request.

### What to watch

| Metric             | What it tells you                                                 |
| ------------------ | ----------------------------------------------------------------- |
| Latency (p95, p99) | How fast users get responses                                      |
| Throughput (RPS)   | How many requests per second the system handles                   |
| Error rate         | How many requests fail                                            |
| Saturation         | How full resources are: CPU, memory, DB connections, thread pools |

- When load goes up, throughput rises until some resource is **saturated**. After that, latency climbs fast and errors start. That resource is your **bottleneck**.
- Always watch the **server side** too: CPU, GC pauses, DB pool usage, slow queries. The load tool only shows symptoms.

### Test environment rules

- Use a production-like environment, with similar data size. A query that is fast on 1,000 rows can be slow on 10 million.
- Run the load generator on a different machine, so it does not compete for CPU with the app.
- Never load test against third-party APIs like payment providers. Use their sandbox or a mock.

## Testing in production safely

- **Shadow traffic (dark launch)**: copy real production requests to the new version, but ignore its responses. You see how it behaves with real traffic and no user impact.
- **Canary release**: send a small share of real traffic (for example 5%) to the new version, and watch its errors and latency (see the CI/CD topic).
- **Feature flags**: turn a feature on for a few users first.

## Chaos testing

- **Chaos testing** means breaking things on purpose, to check that the system recovers.
- Examples: kill a pod, add network delay, make a dependency return errors.
- It tests your timeouts, retries, circuit breakers and alerts.
- Start in staging, with small experiments, and always have a way to stop the test fast.
- Tools: Chaos Monkey, Chaos Mesh, AWS Fault Injection Service.

## Common mistakes

- **Too many E2E tests.** The suite becomes slow and flaky, and people stop trusting it.
- **CSS or XPath selectors in E2E tests.** Small UI changes break them. Use role and label locators.
- **Looking only at average latency.** Check p95 and p99.
- **Load testing a tiny test database.** Results are far too optimistic.
- **Running the load tool on the same machine as the app.**
- **No pass/fail thresholds.** Then nobody acts on the results.
- **Skipping soak tests.** Memory and connection leaks only show up after hours.

## How to answer in the interview

_Q: What is the difference between a load test and a stress test?_
A: A load test runs the expected peak traffic and checks that we meet our latency and error targets. A stress test keeps increasing the load until the system breaks. It shows the breaking point and how the system fails. I want a system that slows down or rejects extra requests, not one that crashes.

_Q: Why are percentiles better than averages for latency?_
A: An average hides slow requests. For example, the average can be 100 ms while p99 is 3 seconds, so one in a hundred users waits a long time. Also, one page often makes many API calls, so many users hit at least one slow request. That is why I set targets on p95 and p99, not on the average.

_Q: What is a soak test, and what does it find?_
A: A soak test runs normal load for a long time, like 8 or 24 hours. It finds problems that grow slowly, like memory leaks, connection pool leaks, or disks filling up with logs. A short load test usually misses these. I watch heap usage and pool metrics over time to see if anything keeps growing.

_Q: How many E2E tests should a project have?_
A: Only enough to cover the critical user flows, like login, search and checkout. E2E tests are slow and more fragile, so most checks should be unit and integration tests. I keep E2E tests independent, with their own test data set up through the API. And I use a tool like Playwright that waits automatically, to avoid flaky tests.

_Q: Your load test shows latency going up sharply at 500 requests per second. How do you find the cause?_
A: The sharp rise means some resource is saturated, so I look at the server side during the test. I check CPU, GC pauses, thread pool and database connection pool usage, and slow query logs. Often the bottleneck is the DB connection pool or a slow query. When I find it, I fix that one thing and run the test again to confirm.

## Words to know

| Term             | Meaning                                                             |
| ---------------- | ------------------------------------------------------------------- |
| E2E test         | A test of a full user flow through the real system.                 |
| Locator          | How a test finds an element on the page.                            |
| Virtual user     | A simulated user in a load test.                                    |
| Throughput / RPS | Requests handled per second.                                        |
| Percentile (p95) | The value that 95% of requests are faster than.                     |
| Tail latency     | The latency of the slowest requests, like p99.                      |
| Saturation       | How close a resource is to its limit.                               |
| Threshold        | A pass/fail rule in a load test, like p95 < 300 ms.                 |
| Shadow traffic   | Copying real requests to a new version without using its responses. |
| Canary release   | Sending a small share of traffic to a new version first.            |
| Chaos testing    | Breaking parts on purpose to test recovery.                         |
