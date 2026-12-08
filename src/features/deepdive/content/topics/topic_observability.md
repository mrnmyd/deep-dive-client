# Observability: logs, metrics, traces, RED + USE methods, SLI/SLO/SLA

## In one line

Observability means you can understand what your system is doing from the data it sends out: logs, metrics and traces. With it, you can find the root cause of a problem you have never seen before.

## Why interviewers ask this

- Seniors are on call. Interviewers want to hear how you find the cause of a slow or failing service, step by step.
- Every design answer should say how you will know it works in production.
- SLOs and error budgets show that you can treat reliability as a measured trade-off, not a feeling.

## Logs, metrics and traces

| Signal  | What it tells you                          | Good for                      | Cost                                |
| ------- | ------------------------------------------ | ----------------------------- | ----------------------------------- |
| Logs    | What happened in one request, with details | Debugging, audit trails       | High: one or more lines per request |
| Metrics | Numbers over time, added up                | Dashboards, alerts, SLOs      | Low: a few numbers per time step    |
| Traces  | The path of one request across services    | Finding which service is slow | Medium: usually sampled             |

```mermaid
flowchart LR
  A["Alert from a metric"] --> T["Trace of a slow request"]
  T --> S["Slowest span"]
  S --> L["Logs with the same trace id"]
  L --> R["Root cause"]
```

The three work best together.

A metric tells you **that** something is wrong. A trace tells you **where**. Logs tell you **why**.

### OpenTelemetry

**OpenTelemetry (OTel)** is the open standard for producing logs, metrics and traces. You add its SDK or agent once. Then you can send the data to any backend, like Grafana, Datadog or Jaeger.

- It puts the same `trace_id` in every signal, so you can jump from a trace to its logs.
- Spring Boot uses **Micrometer** for metrics and Micrometer Tracing for traces. It can export both in the OpenTelemetry format (OTLP).
- An **OTel Collector** receives the data, filters or samples it, and sends it on to the backends.

## Logs

Use **structured logs**: each line is JSON with fixed field names. Then you can search and filter by field, not just by text.

```json
// A structured error log line, linked to its trace
{
  "timestamp": "2026-12-08T14:23:45.123Z",
  "level": "ERROR",
  "service": "order-service",
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
  "user_id": "u-42",
  "message": "Payment authorization failed",
  "error": "card_declined"
}
```

### Log levels

- `ERROR`: something failed and needs attention.
- `WARN`: something unusual happened, but the request still worked.
- `INFO`: normal important events, like "order placed".
- `DEBUG`: detailed steps. Usually off in production.

### Good habits

- Always log the `trace_id`, so a log line links to its trace.
- Never log passwords, tokens or full card numbers.
- Do not log every successful request at `INFO` on a busy service. Use metrics for counts, and keep logs for events and errors.

## Metrics

A **metric** is a number measured over time, like requests per second. Metrics are stored in a **time-series database**, like Prometheus.

| Type      | How it behaves                  | Example                       |
| --------- | ------------------------------- | ----------------------------- |
| Counter   | Only goes up                    | `http_server_requests_total`  |
| Gauge     | Goes up and down                | Memory in use, queue size     |
| Histogram | Counts values in buckets        | Request duration              |
| Summary   | Percentiles computed in the app | p99 duration for one instance |

Prefer histograms for latency. You can combine histograms from many instances. You cannot correctly combine percentiles from summaries.

```promql
# Request rate, error rate and p99 latency per route
sum by (route) (rate(http_server_requests_total[5m]))

sum(rate(http_server_requests_total{status=~"5.."}[5m]))
  / sum(rate(http_server_requests_total[5m]))

histogram_quantile(0.99,
  sum by (le, route) (rate(http_server_requests_seconds_bucket[5m])))
```

### Percentiles

- **p50** (the median): half the requests are faster than this.
- **p99**: 99% of requests are faster. It shows the slow tail that real users feel.
- Averages hide slow requests. Always look at p95 or p99 for latency.

### Cardinality

**Cardinality** is the number of different values a label can have. Each label combination is a separate time series.

| Good labels (few values)           | Bad labels (many values) |
| ---------------------------------- | ------------------------ |
| HTTP method, status code           | User id                  |
| Route pattern, like `/orders/{id}` | Full URL with ids        |
| Service, region                    | Request id, email        |

A `user_id` label with 10 million users creates 10 million series. Prometheus then runs out of memory. Put values like that in logs or traces.

## Traces

A **trace** follows one request across all the services it touches. Each step is a **span**, with a start time, a duration and a parent span.

```mermaid
gantt
  title Trace of GET /checkout (ms)
  dateFormat x
  axisFormat %L
  section gateway
  whole request    :0, 600
  section auth
  verify token     :10, 40
  section orders
  load cart        :40, 100
  section payments
  charge card      :200, 450
  section shipping
  book courier     :460, 540
```

Here the payment span takes 250 ms of the 600 ms. Without the trace, you would only know that checkout is slow.

### Context propagation

- When service A calls service B, A sends the trace id in the `traceparent` header (the W3C standard).
- B continues the same trace with its own spans.
- For messages, put the trace context in the message headers. Otherwise the trace stops at the queue.

### Sampling

Keeping every trace is expensive on a busy system.

- **Head sampling:** decide at the start, for example keep 5% of requests. It is cheap and predictable.
- **Tail sampling:** decide after the request ends. Keep all errors and slow requests, and a small share of the rest. It needs a collector that holds traces for a short time.

## What to watch: RED and USE

### RED, for services

| Letter | Metric       | Example alert                    |
| ------ | ------------ | -------------------------------- |
| R      | **Rate**     | Requests per second drop sharply |
| E      | **Errors**   | More than 1% of requests fail    |
| D      | **Duration** | p99 latency above 500 ms         |

RED shows what users feel.

### USE, for resources

| Letter | Metric          | Example                              |
| ------ | --------------- | ------------------------------------ |
| U      | **Utilisation** | CPU is 85% busy                      |
| S      | **Saturation**  | Requests waiting for a DB connection |
| E      | **Errors**      | Disk errors, dropped packets         |

USE shows why it is happening. For example, CPU can be low while the database connection pool is full. RED shows slow requests, and USE points to the pool.

## SLI, SLO and SLA

| Term | Meaning                                               | Example                                        |
| ---- | ----------------------------------------------------- | ---------------------------------------------- |
| SLI  | **Indicator**: what you measure                       | Share of requests that succeed in under 300 ms |
| SLO  | **Objective**: your internal target                   | 99.9% of requests meet the SLI over 30 days    |
| SLA  | **Agreement**: a promise to customers, with penalties | 99.5% per month, or the customer gets a credit |

The SLA is usually looser than the SLO. That gives the team room to fix problems before the contract is broken.

### Error budget

The **error budget** is `1 - SLO`. With a 99.9% SLO over 30 days, you may fail for about 43 minutes.

- If the budget is used up, the team pauses risky releases and works on reliability.
- If the budget is never used, you may be too careful and could release faster.

This turns "is it reliable enough?" into a number that product and engineering can agree on.

## Alerting

Alert on what users feel, not on every internal number.

| Weak alert            | Better alert                                      |
| --------------------- | ------------------------------------------------- |
| CPU above 80%         | p99 latency above the SLO for 5 minutes           |
| One error in the logs | Error rate above 1% for 5 minutes                 |
| A single spike        | Error budget burning too fast in two time windows |

- A **burn-rate alert** fires when the error budget is being used much faster than planned.
- Checking a short and a long window together avoids pages for short spikes.
- Every page needs an action and a runbook. If on-call cannot act on it, it is a ticket, not a page.

## Common mistakes

- **Logging everything.** Storage costs rise, and searching becomes slow.
- **User ids or full URLs as metric labels.** Cardinality explodes and Prometheus runs out of memory.
- **Plain-text logs with no trace id.** You cannot link logs to a request.
- **Traces that stop at the queue.** Put the trace context in message headers.
- **Watching averages.** The average hides the slow requests that users complain about.
- **Alerts on causes, not symptoms.** On-call gets paged for high CPU while users are fine.

## How to answer in the interview

_Q: An API endpoint is slow. How do you find the cause?_
A: I start with metrics to see when it started, which routes are slow, and if errors went up too. Then I open traces of slow requests and look for the longest span. If it is a database call or another service, I go there next. Finally, I read the logs with the same trace id to see the details, like the query or the input.

_Q: What is the difference between logs, metrics and traces?_
A: Metrics are cheap numbers over time, so I use them for dashboards and alerts. Traces show the path of one request across services, so I use them to find where time goes. Logs hold the details of single events, so I use them to find why something failed. OpenTelemetry links all three with the same trace id.

_Q: What are RED and USE?_
A: RED is for services: rate, errors and duration. It shows what users feel. USE is for resources: utilisation, saturation and errors. It shows why, for example a full connection pool while CPU is low.

_Q: What is an error budget, and how do you use it?_
A: It is the failure the SLO allows, so 99.9% over 30 days gives about 43 minutes. If we use it up, we slow down risky releases and spend time on reliability. If we never use it, we can probably release faster. It makes reliability a shared, measured decision between product and engineering.

_Q: Why is high cardinality a problem in Prometheus?_
A: Every unique set of label values is a separate time series in memory. A label like `user_id` can create millions of series. Memory use grows until Prometheus slows down or crashes. I keep metric labels to small sets, like route and status, and put ids in logs or traces.

_Q: What makes a good alert?_
A: A good alert is about something users feel, like the SLO being at risk. It needs an action, and ideally a runbook. I use burn-rate alerts over a short and a long window, so short spikes do not wake people. If an alert fires and nobody needs to act, I turn it into a ticket or remove it.

_Q: How do you trace a request through a message queue?_
A: The producer adds the trace context to the message headers, using the W3C `traceparent` format. The consumer reads it and starts its span as part of the same trace. OpenTelemetry instrumentation for Kafka can do this for you. Without it, the trace stops at the queue and you lose the full picture.

## Words to know

| Term             | Meaning                                                      |
| ---------------- | ------------------------------------------------------------ |
| Observability    | Understanding what a system does from the data it sends out. |
| Structured log   | A log line with named fields, usually JSON.                  |
| Metric           | A number measured over time.                                 |
| Trace / span     | One request's path / one step in that path.                  |
| Trace id         | The id shared by every span and log line of one request.     |
| Percentile (p99) | The value that 99% of measurements are below.                |
| Cardinality      | How many different values a label can have.                  |
| Sampling         | Keeping only some of the traces or logs.                     |
| Saturation       | Work waiting because a resource is full.                     |
| SLI / SLO / SLA  | What you measure / your target / your promise to customers.  |
| Error budget     | How much failure the SLO allows in a period.                 |
| Burn rate        | How fast the error budget is being used.                     |
| Runbook          | Written steps for handling a specific alert.                 |
| Root cause       | The real reason for a problem, not just the symptom.         |
| In production    | In the live system that real users use.                      |
