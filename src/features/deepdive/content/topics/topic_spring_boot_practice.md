# Spring Boot in practice: configuration, exception handling, AOP, Actuator, REST clients

## In one line

This topic covers the Spring Boot features you use every day in a real service. These are configuration, error handling, aspects, health and metrics, and safe calls to other services.

## Why interviewers ask this

- Interviewers often ask scenario questions: "How do you handle errors globally?", "How does Kubernetes know your app is healthy?", "How do you call another service?"
- These features separate someone who has run Spring Boot in production from someone who only did tutorials.
- Many service companies and GCCs ask these in the first technical round.

## Configuration and profiles

### Where configuration comes from

Spring Boot reads properties from many places. A higher source **overrides** a lower one:

1. Command-line arguments (`--server.port=9090`)
2. Environment variables (`SERVER_PORT=9090`)
3. Profile-specific files (`application-prod.yml`)
4. The main file (`application.yml`)
5. Defaults in code

- Environment variables use **relaxed binding**: `SPRING_DATASOURCE_URL` maps to `spring.datasource.url`.
- This is how one Docker image runs in every environment: only the environment variables change.

### Profiles

- A **profile** is a named set of configuration, like `dev`, `test` or `prod`.
- Activate it with `spring.profiles.active=prod`, usually as an environment variable.
- `@Profile("dev")` on a bean creates it only in that profile. Example: a fake payment client for local development.

### Type-safe configuration

```java
// application.yml:
// payment:
//   base-url: https://pay.example.com
//   timeout: 3s
@ConfigurationProperties(prefix = "payment")
@Validated
public record PaymentProperties(@NotBlank String baseUrl, Duration timeout) {}
```

- Prefer `@ConfigurationProperties` over many `@Value` fields. It groups related settings, supports validation, and is easy to test.
- Enable it with `@ConfigurationPropertiesScan` on the main class.

### Secrets

- Never put passwords or API keys in `application.yml` in Git.
- Use environment variables, Kubernetes Secrets, or a secret store like Vault or AWS Secrets Manager.

## Global exception handling

Without a global handler, each controller handles errors differently, and clients get inconsistent responses.

```java
// One global handler that maps exceptions to error responses
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception ex) {
        log.error("Unexpected error", ex);          // full details only in the log
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR,
                "Something went wrong. Please try again.");
    }
}
```

- `@RestControllerAdvice` applies to **all** controllers.
- `@ExceptionHandler` maps an exception type to a response. The most specific handler wins.
- `ProblemDetail` gives the standard error format (RFC 9457). Set `spring.mvc.problemdetails.enabled=true` so Spring's own errors use it too.
- Extending `ResponseEntityExceptionHandler` lets you customise Spring's built-in errors, like validation failures.

### Validation errors

```java
// @Valid checks the request body before the method runs
@PostMapping("/orders")
ResponseEntity<OrderResponse> create(@Valid @RequestBody CreateOrderRequest request) { ... }
```

- With `@Valid`, Spring checks annotations like `@NotNull`, `@Email` and `@Size` before your method runs.
- If they fail, Spring throws `MethodArgumentNotValidException`. Your handler should return **all** field errors in one `400` response.

## AOP aspects

An **aspect** adds the same behaviour to many methods, without copying code. Spring uses proxies for this (see Core Spring).

```java
// An aspect that times every method in the service layer
@Aspect
@Component
public class TimingAspect {

    // Runs around every public method in classes annotated with @Service.
    @Around("within(@org.springframework.stereotype.Service *)")
    public Object time(ProceedingJoinPoint pjp) throws Throwable {
        long start = System.nanoTime();
        try {
            return pjp.proceed();                     // call the real method
        } finally {
            long ms = (System.nanoTime() - start) / 1_000_000;
            log.info("{} took {} ms", pjp.getSignature().toShortString(), ms);
        }
    }
}
```

| Term       | Meaning                                                                           |
| ---------- | --------------------------------------------------------------------------------- |
| Aspect     | The class that holds the extra behaviour                                          |
| Advice     | When it runs: `@Before`, `@After`, `@AfterReturning`, `@AfterThrowing`, `@Around` |
| Pointcut   | Which methods it applies to, like `execution(...)` or `@annotation(...)`          |
| Join point | One method call where the advice runs                                             |

- Good uses: logging, timing, auditing, checking a custom annotation like `@Audited`.
- Bad uses: core business logic. It becomes hidden and hard to follow.
- The same proxy limits apply: no self-invocation, no `private` or `final` methods.

## Actuator: health and metrics

**Spring Boot Actuator** adds production endpoints under `/actuator`.

| Endpoint                     | What it shows                                         |
| ---------------------------- | ----------------------------------------------------- |
| `/actuator/health`           | Is the app healthy? Includes DB, disk, Redis          |
| `/actuator/health/liveness`  | Is the process alive? If not, restart it              |
| `/actuator/health/readiness` | Can it take traffic now? If not, stop sending traffic |
| `/actuator/metrics`          | JVM, HTTP, DB pool and custom metrics                 |
| `/actuator/prometheus`       | Metrics in Prometheus format                          |
| `/actuator/info`             | App version, Git commit                               |
| `/actuator/loggers`          | View and change log levels at runtime                 |

### Liveness vs readiness

- **Liveness** failing means "this process is broken". Kubernetes **restarts** the container.
- **Readiness** failing means "do not send me traffic now", for example during startup or while a dependency is down. Kubernetes **removes** the pod from the load balancer, but does not restart it.
- Do not include external dependencies in liveness. If the database is down, restarting every app pod does not help.

### Metrics

- Actuator uses **Micrometer**, which works with Prometheus, Datadog, New Relic and others.
- Add custom business metrics, like `orders.created`, with a `MeterRegistry`.

### Security

- By default, only `health` is exposed over HTTP. Expose others with `management.endpoints.web.exposure.include`.
- Never expose `env`, `heapdump` or `loggers` publicly. Run Actuator on a separate management port, or protect it with Spring Security.

## Calling other services

| Client                           | Style                  | Status                                                                        |
| -------------------------------- | ---------------------- | ----------------------------------------------------------------------------- |
| `RestTemplate`                   | Blocking               | Old. In maintenance mode. Fine in existing code                               |
| `RestClient`                     | Blocking, fluent API   | **Recommended** for new blocking code (Spring 6.1+)                           |
| `WebClient`                      | Non-blocking, reactive | For reactive (WebFlux) apps or many parallel calls                            |
| HTTP interface (`@HttpExchange`) | Declarative interface  | Spring creates the client from an interface                                   |
| OpenFeign                        | Declarative interface  | Popular with Spring Cloud. Spring now recommends HTTP interfaces for new code |

```java
// Declarative client: Spring creates the implementation.
@HttpExchange("/customers")
public interface CustomerClient {
    @GetExchange("/{id}")
    CustomerDto get(@PathVariable long id);
}
```

### Make remote calls safe

- **Always set timeouts**: a connect timeout and a read timeout. With no timeout, one slow service can block all your threads.
- **Retry only safe calls**: `GET`, or `POST` with an idempotency key. Use backoff with jitter, and a small number of attempts.
- **Circuit breaker**: after many failures, stop calling the service for a while and return a fallback. Resilience4j is the usual library.
- **Spring Framework 7** has `@Retryable` and `@ConcurrencyLimit` built in, for simple cases without an extra library.

```mermaid
flowchart LR
  C["Your service"] --> CB{"Circuit breaker open?"}
  CB -->|Yes| F["Return a fallback at once"]
  CB -->|No| R["Call with connect and read timeouts"]
  R -->|Success| OK["Use the response"]
  R -->|"Timeout or 5xx"| Rt{"Safe to retry?"}
  Rt -->|"Yes, attempts left"| B["Wait with backoff and jitter"] --> R
  Rt -->|No| F
```

## Logging

- Spring Boot uses **SLF4J** with **Logback** by default.
- Use placeholders: `log.info("Order {} created", id)`, not string concatenation.
- Put a **request ID** in the **MDC**, so every log line of one request can be found together.
- Since Spring Boot 3.4, **structured JSON logs** are built in, for example `logging.structured.format.console=ecs`. Log tools like ELK and Loki can then search fields directly.
- Never log passwords, tokens or full card numbers.

## Other everyday features

- **`@Scheduled`**: runs a method on a timer or cron. With several app instances, every instance runs it. Use a lock like **ShedLock** so only one instance runs the job.
- **`@Async`**: runs a method in another thread. Configure your own executor; the default is not right for production.
- **`@Cacheable`**: caches method results, usually in Redis (see the Caching topic).
- **Graceful shutdown**: `server.shutdown=graceful` lets running requests finish before the app stops. Important for zero-downtime deploys.
- **Virtual threads**: `spring.threads.virtual.enabled=true` runs request handling on virtual threads.

## Common mistakes

- **Secrets in `application.yml`** committed to Git.
- **No global exception handler**, so clients see different error formats and sometimes stack traces.
- **No timeouts on HTTP clients.** One slow dependency can take down the whole service.
- **Retrying non-idempotent calls**, like a payment without an idempotency key.
- **Exposing all Actuator endpoints publicly.** `heapdump` and `env` can leak secrets.
- **Database checks in the liveness probe.** A DB outage then restarts every pod for no reason.
- **`@Scheduled` jobs running on every instance** when they should run once.

## How to answer in the interview

_Q: How do you handle exceptions globally in Spring Boot?_
A: I create a class with `@RestControllerAdvice` and add `@ExceptionHandler` methods for each exception type. Each handler returns a consistent error format; I use `ProblemDetail`, which follows the RFC 9457 standard. Known errors map to clear 4xx responses. For unexpected errors, I log the full exception with a request ID and return a generic 500 message, with no stack trace.

_Q: How do you manage configuration for different environments?_
A: I keep common settings in `application.yml` and environment-specific ones in profile files, like `application-prod.yml`. Real values, especially secrets, come from environment variables or a secret store like Vault, never from Git. I group related settings in a `@ConfigurationProperties` record with validation. This way the same Docker image runs in every environment.

_Q: What is the difference between liveness and readiness probes?_
A: Liveness tells Kubernetes if the process is broken; if it fails, Kubernetes restarts the container. Readiness tells it if the app can take traffic right now; if it fails, the pod is removed from the load balancer but not restarted. Spring Boot Actuator provides both. I keep external checks like the database out of liveness, because restarting pods does not fix a database problem.

_Q: Which HTTP client would you use in a new Spring Boot app?_
A: For normal blocking code, I use `RestClient`, or an HTTP interface with `@HttpExchange`, so Spring generates the client. `WebClient` makes sense for reactive apps or many parallel calls. Whatever client I use, I always set connect and read timeouts. I add retries only for idempotent calls, and a circuit breaker for dependencies that often fail.

_Q: What is an aspect, and when would you use one?_
A: An aspect adds the same behaviour around many methods, like logging, timing or auditing, without copying code into each method. I define a pointcut that selects the methods, and an advice like `@Around` that runs the extra code. Spring applies it through proxies, so it has the same self-invocation limits as `@Transactional`. I do not use aspects for core business logic, because it hides important behaviour.

_Q: How do you run a scheduled job when you have several instances?_
A: `@Scheduled` runs on every instance, so with three pods the job runs three times. I use a distributed lock, like ShedLock with a database table, so only one instance runs the job at a time. For heavy or critical jobs, a separate scheduler service or a Kubernetes CronJob is another option. The job should also be idempotent, in case it runs twice.

## Words to know

| Term                       | Meaning                                                                         |
| -------------------------- | ------------------------------------------------------------------------------- |
| Profile                    | A named set of configuration, like `dev` or `prod`.                             |
| Relaxed binding            | Spring maps `SPRING_DATASOURCE_URL` to `spring.datasource.url`.                 |
| `@RestControllerAdvice`    | A class that handles exceptions for all controllers.                            |
| Aspect / advice / pointcut | The class, the extra code, and the methods it applies to.                       |
| Actuator                   | Spring Boot module with health, metrics and management endpoints.               |
| Liveness probe             | Checks if the process should be restarted.                                      |
| Readiness probe            | Checks if the app can receive traffic.                                          |
| Micrometer                 | The metrics library behind Actuator.                                            |
| Circuit breaker            | Stops calls to a failing service for a while.                                   |
| Jitter                     | Random extra delay between retries, so clients do not retry at the same moment. |
| MDC                        | Per-request context for logs, like a request ID.                                |
| Graceful shutdown          | Finishing running requests before the app stops.                                |
