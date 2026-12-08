# Architecture: microservices, API gateway, circuit breaker, saga pattern

## In one line

Architecture is how you split a system into parts, and how those parts talk and fail. The big choice is between one deployable app and many small services.

## Why interviewers ask this

- A wrong split costs years. Interviewers want to see that you choose a style for a reason, not because it is popular.
- Microservices bring network failures and data spread across services. They check that you know the patterns that handle this: timeouts, circuit breakers and sagas.
- Seniors often lead migrations, so they ask how you would split a monolith safely.

## Monolith, modular monolith, microservices

```mermaid
flowchart LR
  subgraph M["Monolith"]
    M1["One app, one database, one deploy"]
  end
  subgraph MM["Modular monolith"]
    MM1["One app with strict modules, one deploy"]
  end
  subgraph MS["Microservices"]
    A["Orders + DB"] -.->|network| B["Payments + DB"]
    B -.->|network| C["Shipping + DB"]
  end
```

| Style            | Strengths                                                  | Weaknesses                                            |
| ---------------- | ---------------------------------------------------------- | ----------------------------------------------------- |
| Monolith         | Simple to build, test and deploy. One transaction.         | One bug can take down everything. Scales as one unit. |
| Modular monolith | Clear module borders, still one deploy and one transaction | Needs discipline to keep the borders                  |
| Microservices    | Teams deploy on their own. Scale parts separately.         | Network calls, data in many places, more to operate   |

- A **monolith** is one app that you build and deploy as one unit.
- A **modular monolith** is one app with strict internal modules. Modules talk through clear interfaces, not each other's tables.
- **Microservices** are small apps, each with its own data, deployed on their own.

### When microservices make sense

Microservices mainly solve a **people** problem. When many teams work in one codebase, they block each other on releases and conflicts.

| Signal                                          | Suggests            |
| ----------------------------------------------- | ------------------- |
| Many teams block each other on one release      | Microservices       |
| One part needs very different scale or uptime   | Split out that part |
| One small team, one product                     | Modular monolith    |
| Business rules need one transaction across data | Keep it together    |

**Conway's Law** says a system's structure copies the structure of the teams that build it. So draw service borders along team borders.

### Splitting a monolith: the strangler fig

1. Put a proxy or gateway in front of the monolith.
2. Build one feature as a new service, and route its traffic there.
3. Repeat, feature by feature, until the old code can be removed.

This avoids a big rewrite. You can stop at any step, and each step can be rolled back.

## Bounded contexts

**Domain-driven design (DDD)** groups code by business meaning. A **bounded context** is an area where each word has one clear meaning.

- In the Auth context, a "user" is an email and a password hash.
- In the Billing context, a "user" is addresses, tax data and payment methods.
- Each context owns its own model and its own data.

Bounded contexts are good candidates for services or modules. If you cannot find clear contexts, a split will leak data between services.

## API gateway

An **API gateway** is the single front door for outside clients. It handles shared edge work, so each service does not repeat it.

```mermaid
flowchart LR
  Client["Web or mobile app"] --> GW["API gateway"]
  GW --> U["User service"]
  GW --> O["Order service"]
  GW --> I["Inventory service"]
```

What it does:

- **Routing:** sends each request to the right service.
- **Authentication:** checks the token once and passes the user id on.
- **Rate limiting:** protects services from too many requests.
- **Aggregation:** combines several service calls into one response.
- **Cross-cutting headers:** adds a correlation id for tracing.

Keep business logic out of the gateway. Otherwise it becomes a new monolith that every team must change.

Common choices are Spring Cloud Gateway, Kong, Envoy and cloud gateways like AWS API Gateway.

### Backend for frontend

A **BFF (backend for frontend)** is a small gateway for one client type. The mobile BFF returns smaller responses than the web BFF. The team that owns the app usually owns its BFF.

### Gateway or service mesh

- The **gateway** handles traffic from outside into the system (north-south traffic).
- A **service mesh**, like Istio, handles traffic between services (east-west traffic).
- A mesh adds mTLS, retries and metrics through a proxy next to each service.

## Service discovery

Service instances start, stop and move all the time. **Service discovery** lets callers find a healthy instance.

- In **Kubernetes**, each Service gets a DNS name, like `orders.default.svc`. Kubernetes keeps the list of healthy pods behind it.
- Outside Kubernetes, a registry like Consul keeps the list, and clients or load balancers read it.

## Timeouts, retries and circuit breakers

In a distributed system, a call can be slow, fail, or succeed with the response lost. You must plan for all three.

### Timeouts

- Set a **timeout** on every outgoing call. Without one, a slow service holds your threads until you run out.
- The caller's timeout must be longer than the callee's. Otherwise the caller gives up while work is still running.

### Retries

- Retry only errors that may go away, like timeouts and `503`. Do not retry a `400`.
- Use **exponential backoff with jitter**: wait 100 ms, then 200 ms, then 400 ms, each with a random part.
- Retry only **idempotent** calls, or calls with an idempotency key. The first try may have worked, with the response lost.
- Limit retries across the call chain. Three retries at each of three layers means up to 27 calls.

### Circuit breaker

A **circuit breaker** stops calling a service that keeps failing. Your service fails fast, and the sick service gets time to recover.

```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Open: failure rate too high
  Open --> HalfOpen: wait time is over
  HalfOpen --> Closed: test calls succeed
  HalfOpen --> Open: test calls fail
```

| State     | What happens                                      |
| --------- | ------------------------------------------------- |
| Closed    | Calls go through. The breaker counts failures.    |
| Open      | Calls fail at once, without reaching the service. |
| Half-open | A few test calls go through to check recovery.    |

```java
// Resilience4j with Spring Boot: circuit breaker plus a fallback
@CircuitBreaker(name = "payments", fallbackMethod = "paymentPending")
@Retry(name = "payments")
public PaymentResult charge(Order order) {
    return paymentClient.charge(order.id(), order.total());
}

PaymentResult paymentPending(Order order, Throwable error) {
    return PaymentResult.pending(order.id());   // finish later, from a queue
}
```

The thresholds go in `application.yml`, for example `failure-rate-threshold: 50` and `wait-duration-in-open-state: 30s`. Spring Framework 7 also has simple built-in `@Retryable` and `@ConcurrencyLimit` annotations. Resilience4j is still the usual choice for circuit breakers.

### Bulkheads

A **bulkhead** gives each dependency its own limited pool of threads or permits. If one dependency is slow, it can only block its own pool. The rest of the service keeps working.

## Sagas

Each microservice owns its database. So one business action across services cannot use one database transaction. **Two-phase commit (2PC)** across services is slow and fragile, so most systems avoid it.

A **saga** is a chain of local transactions. Each step has a **compensating action** that undoes it in business terms.

| Step              | Compensating action |
| ----------------- | ------------------- |
| Reserve stock     | Release stock       |
| Charge payment    | Refund payment      |
| Schedule shipment | Cancel shipment     |

If step 3 fails, run the compensations for steps 2 and 1, in reverse order. A compensation is not a real rollback, because other people may have seen the change. For example, the customer may have already seen the charge.

### Choreography and orchestration

```mermaid
flowchart LR
  subgraph CH["Choreography"]
    O1["Orders"] -->|OrderPlaced| P1["Payments"]
    P1 -->|PaymentDone| S1["Shipping"]
  end
  subgraph OR["Orchestration"]
    X["Order saga"] --> O2["Orders"]
    X --> P2["Payments"]
    X --> S2["Shipping"]
  end
```

| Style         | How it works                                  | Good                                    | Bad                              |
| ------------- | --------------------------------------------- | --------------------------------------- | -------------------------------- |
| Choreography  | Each service reacts to events from the others | No central part; easy to add a listener | Hard to see the whole flow       |
| Orchestration | One coordinator tells each service what to do | Easy to follow, retry and monitor       | The coordinator holds much logic |

For long flows with many steps, orchestration is usually easier to run. Tools like Temporal store the saga state and retry steps for you.

Saga steps must be idempotent, because messages can arrive twice. Use the **outbox pattern** so each local change and its event are saved together.

## Common mistakes

- **Microservices for a small team.** You get network failures and complex operations, with no team benefit.
- **A shared database between services.** A schema change breaks other services. This is a distributed monolith.
- **Long chains of sync calls.** Each call adds latency and a new way to fail.
- **No timeouts.** One slow dependency uses up all threads, and the whole service stops.
- **Retries without idempotency.** A retry can charge a customer twice.
- **Business logic in shared libraries.** Every change forces all services to redeploy together.
- **No tracing.** Without distributed tracing, nobody can find which service is slow.

## How to answer in the interview

_Q: When would you split a monolith into microservices?_
A: I split when teams block each other, for example on a shared release train or constant merge conflicts. I may also split out one part that needs very different scale. Before that, a modular monolith with clear boundaries is cheaper to build and run. When I do split, I use the strangler fig pattern and move one feature at a time.

_Q: How does a saga handle a failure in the middle?_
A: Each completed step has a compensating action, like a refund or releasing stock. When a step fails, the saga runs the compensations for the earlier steps in reverse order. Compensations undo the business effect, not the exact data, because others may have seen the change. Every step and compensation must be idempotent, because messages can be repeated.

_Q: Choreography or orchestration: which do you prefer?_
A: For two or three steps, choreography with events is simple and keeps services independent. For longer flows, I prefer orchestration, because one place shows the whole state of each saga. That makes retries, timeouts and support questions much easier. Tools like Temporal can store the saga state for me.

_Q: How does a circuit breaker work?_
A: It counts failures for calls to one dependency. When the failure rate passes a limit, it opens and fails calls at once, without calling the service. After a wait, it lets a few test calls through. If they succeed it closes again, and if they fail it stays open.

_Q: When are retries dangerous?_
A: Retries are dangerous when the call is not idempotent. The first try may have worked, with only the response lost, so a retry can charge twice. They are also dangerous when every layer retries, because the load multiplies during an outage. I retry only safe calls, with backoff, jitter and a small limit.

_Q: Why is a shared database between services a problem?_
A: The services are then coupled through the tables. A schema change in one service can break another, so teams must deploy together again. A slow query from one service also slows the others. Each service should own its data and share it through an API or events.

_Q: What does an API gateway do, and what should it not do?_
A: It is the front door for outside clients. It routes requests, checks tokens, limits rates and adds tracing headers. It should not hold business rules, or every team will need to change it. Calls between internal services usually go directly, or through a service mesh.

## Words to know

| Term                 | Meaning                                                              |
| -------------------- | -------------------------------------------------------------------- |
| Monolith             | One app that is built and deployed as one unit.                      |
| Modular monolith     | One deployable app with strict internal modules.                     |
| Microservice         | A small service with its own data, deployed on its own.              |
| Bounded context      | A business area where each word has one meaning.                     |
| Strangler fig        | Replacing an old system one feature at a time.                       |
| API gateway          | The single entry point for outside clients.                          |
| BFF                  | A backend for frontend: a gateway for one type of client.            |
| Service mesh         | Proxies next to each service that handle service-to-service traffic. |
| Circuit breaker      | Stops calls to a failing service for a while.                        |
| Bulkhead             | A separate pool per dependency, so one cannot block the others.      |
| Exponential backoff  | Waiting longer after each failed try.                                |
| Jitter               | A random part added to a wait time.                                  |
| Saga                 | A chain of local transactions with compensating actions.             |
| Compensating action  | A step that undoes an earlier step in business terms.                |
| Distributed monolith | Services that must still change and deploy together.                 |
| Conway's Law         | A system's structure copies the structure of its teams.              |
