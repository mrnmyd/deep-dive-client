# Unit, integration, and contract testing: scope, isolation, fakes vs mocks

## In one line

Unit tests check one class in isolation, and integration tests check that real parts work together. Contract tests check that two services agree on their API.

## Why interviewers ask this

- Teams want developers who ship code with tests, not developers who leave testing to QA.
- Interviewers ask "How do you test a service that calls a database and another API?" to see if you know which test fits where.
- At 4–6 years, they expect you to know Spring Boot test slices and Testcontainers, not only JUnit basics.

## The test pyramid

```mermaid
flowchart TB
  E2E["E2E tests: few, slow, test full user flows"]
  INT["Integration tests: some, check real DB / HTTP / messaging"]
  UNIT["Unit tests: many, fast, test logic"]
  E2E --- INT --- UNIT
```

- **Many unit tests**: fast (milliseconds), so you can run thousands on every change.
- **Some integration tests**: slower, but they catch problems mocks cannot, like wrong SQL or wrong JSON mapping.
- **Few E2E tests**: slowest and most fragile. Only for the most important user flows.
- Some teams prefer a "testing trophy" with more integration tests. The key idea is the same: put each check at the **cheapest level** that can catch the bug.

## What each test type catches

| Type        | Scope                              | Catches                                         | Speed   |
| ----------- | ---------------------------------- | ----------------------------------------------- | ------- |
| Unit        | One class, dependencies faked      | Logic bugs, edge cases                          | ms      |
| Slice       | One layer of Spring                | Mapping, validation, query bugs                 | seconds |
| Integration | Several real parts (DB, Kafka)     | SQL errors, config errors, transaction problems | seconds |
| Contract    | API between two services           | Breaking API changes                            | seconds |
| E2E         | Whole system through the UI or API | Broken user flows                               | minutes |

## Unit tests with JUnit and Mockito

```java
// A unit test with Mockito: no Spring context
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock PaymentClient paymentClient;
    @Mock OrderRepository repo;
    @InjectMocks OrderService service;

    @Test
    void marksOrderPaid_whenPaymentSucceeds() {
        // given
        var order = new Order(1L, new BigDecimal("500"));
        when(repo.findById(1L)).thenReturn(Optional.of(order));
        when(paymentClient.charge(any())).thenReturn(PaymentResult.success("tx-9"));

        // when
        service.pay(1L);

        // then
        assertThat(order.status()).isEqualTo(Status.PAID);
        verify(paymentClient).charge(argThat(r -> r.amount().equals(new BigDecimal("500"))));
    }
}
```

- Use the **Given / When / Then** structure, so every test is easy to read.
- Name tests by behaviour: `marksOrderPaid_whenPaymentSucceeds`, not `testPay1`.
- **AssertJ** (`assertThat`) gives clear, readable assertions and good failure messages.
- Use `@ParameterizedTest` to test many inputs with one test method.
- Modern Spring Boot uses the **JUnit Jupiter** API (JUnit 5; JUnit 6 keeps the same API).

### What to test in unit tests

- Business rules and calculations.
- Edge cases: empty lists, `null`, zero, negative numbers, limits.
- Error paths: what happens when a dependency throws.

### What not to unit test

- Getters, setters and trivial code.
- Framework behaviour, like "does Spring inject this bean".
- Private methods directly. Test them through the public method.

## Mocks, stubs and fakes

| Double | What it is                                                | Example                                   |
| ------ | --------------------------------------------------------- | ----------------------------------------- |
| Stub   | Returns fixed answers                                     | `when(repo.findById(1)).thenReturn(...)`  |
| Mock   | A stub that also **checks calls**                         | `verify(client).charge(...)`              |
| Fake   | A simple working implementation                           | An in-memory repository using a `HashMap` |
| Spy    | Wraps a real object; you can check or override some calls | `spy(realService)`                        |

- **Do not over-mock.** If you mock everything and `verify` every call, the test only repeats the code, and it breaks on every refactor.
- Prefer checking the **result** or **state** over checking internal calls. Use `verify` mainly for important side effects, like "the email was sent".
- Do not mock types you do not own, like `RestClient` internals. Wrap them in your own interface, or test with a fake HTTP server like **WireMock**.

## Spring Boot test slices

A **slice** starts only part of the Spring context, so it is much faster than the full app.

| Annotation        | Loads                                            | Use it to test                            |
| ----------------- | ------------------------------------------------ | ----------------------------------------- |
| `@WebMvcTest`     | Controllers, filters, JSON, validation           | URLs, status codes, request/response JSON |
| `@DataJpaTest`    | JPA, repositories, a test database               | Queries and entity mappings               |
| `@JsonTest`       | Jackson configuration                            | JSON serialization                        |
| `@RestClientTest` | `RestClient` / `RestTemplate` with a mock server | Your HTTP client code                     |
| `@SpringBootTest` | The **whole** application                        | Full integration tests                    |

```java
// A web slice test: only the MVC layer, with the service mocked
@WebMvcTest(OrderController.class)
class OrderControllerTest {

    @Autowired MockMvcTester mvc;
    @MockitoBean OrderService orderService;     // replaces the real bean in the context

    @Test
    void returns404_whenOrderMissing() {
        when(orderService.get(7L)).thenThrow(new OrderNotFoundException(7L));

        assertThat(mvc.get().uri("/orders/7"))
            .hasStatus(HttpStatus.NOT_FOUND);
    }
}
```

- `@MockitoBean` replaces a bean with a Mockito mock. It replaced the old `@MockBean`, which was removed in Spring Boot 4.
- `MockMvcTester` (Spring Boot 3.4+) gives AssertJ-style assertions for MockMvc.
- Each different set of mocked beans creates a **new Spring context**, which is slow. Reuse the same setup across tests when you can.

## Integration tests with Testcontainers

**Testcontainers** starts real services, like PostgreSQL, Kafka or Redis, in Docker for your tests.

```java
// An integration test against a real database in Docker
@SpringBootTest
@Testcontainers
class OrderRepositoryIT {

    @Container
    @ServiceConnection                     // Spring Boot reads the URL and login automatically
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17");

    @Autowired OrderRepository repo;

    @Test
    void findsPaidOrdersOfCustomer() { ... }
}
```

- You test against the **same database engine** as production, not H2. H2 has different SQL behaviour, so tests can pass on H2 and fail in production.
- `@ServiceConnection` (Spring Boot 3.1+) connects Spring to the container with no extra properties.
- Make the container `static` so it starts once per test class. With Testcontainers' reuse feature, it can start once for many runs locally.

## Contract testing

The problem: the Orders service calls the Payments service. Payments renames a field. Both services' own tests pass, but production breaks.

```mermaid
flowchart LR
  C["Consumer (Orders) tests"] -->|generate| P["Contract: expected requests and responses"]
  P -->|verified against| PR["Provider (Payments) build"]
  PR -->|fails if it breaks the contract| X["Block the deploy"]
```

- **Consumer-driven contracts**: the consumer writes down what it expects from the provider. The provider's build checks that it still meets these expectations.
- Tools: **Pact** (works across languages) and **Spring Cloud Contract**.
- They give fast feedback without starting both services together, which E2E tests need.

## Test data

- Each test creates its own data. Never depend on data from another test, or on test order.
- Use **builders** or factory methods, like `anOrder().withStatus(PAID).build()`, to keep tests short.
- Clean up after each test: roll back transactions (`@DataJpaTest` does this by default), or truncate tables.
- Never use production data with real personal information in tests.

## Flaky tests

A **flaky** test sometimes passes and sometimes fails with no code change. Common causes:

- Time: tests that use `LocalDateTime.now()`. Inject a `Clock` and use a fixed clock in tests.
- Async code: `Thread.sleep` waits. Use **Awaitility** to wait for a condition instead.
- Shared state between tests, or random order.
- Fix or remove flaky tests quickly. If the team stops trusting tests, they start ignoring real failures.

## Coverage

- Coverage (with **JaCoCo**) shows which lines ran during tests.
- High coverage does **not** mean good tests. A test with no assertions can still give coverage.
- Use it to find untested areas, not as a goal by itself. Many teams aim for around 70–80% on business code.

## Common mistakes

- **Testing implementation details** with too many `verify` calls. Tests break on every refactor.
- **Using H2 instead of the real database.** Tests pass, production fails.
- **`@SpringBootTest` for everything.** The test suite becomes very slow. Use unit tests and slices.
- **`Thread.sleep` in tests.** Slow and flaky. Use Awaitility.
- **Tests that depend on each other** or on the current time.
- **No tests for error paths.** Most production bugs are in the unhappy path.

## How to answer in the interview

_Q: What is the difference between unit and integration tests?_
A: A unit test checks one class alone, with its dependencies replaced by mocks or fakes, so it is very fast. An integration test checks that real parts work together, like my repository with a real PostgreSQL. Unit tests find logic bugs, and integration tests find problems like wrong SQL or configuration. I write many unit tests and fewer integration tests for the important paths.

_Q: How do you test a Spring Boot service that uses a database?_
A: For business logic, I write unit tests with Mockito and mock the repository. For the repository itself, I use `@DataJpaTest` or `@SpringBootTest` with Testcontainers, so I test against the real database engine. I avoid H2, because its SQL behaviour is different from production. For controllers, I use `@WebMvcTest` with `@MockitoBean` for the service.

_Q: Mocks vs fakes. Which do you prefer?_
A: A mock is set up per test and can verify calls, which is good for checking side effects, like an email being sent. A fake is a simple working implementation, like an in-memory repository. Fakes make tests less fragile, because they do not depend on exact calls. I use mocks for external side effects and prefer fakes or real objects where I can.

_Q: What is contract testing, and why use it?_
A: Contract testing checks that two services agree on their API. The consumer records what requests it sends and what responses it expects. Then the provider's build checks it still meets that contract. So if the provider makes a breaking change, its build fails before deployment, without slow end-to-end tests.

_Q: How do you deal with flaky tests?_
A: First I find the cause, which is usually time, async code, or shared state between tests. I inject a fixed `Clock` instead of using `now()`, and replace `Thread.sleep` with Awaitility. I make each test create its own data. I fix flaky tests quickly, because if the team stops trusting the tests, real failures get ignored.

_Q: What is a Spring Boot test slice?_
A: A slice starts only one part of the Spring context, like `@WebMvcTest` for the web layer or `@DataJpaTest` for repositories. It is much faster than `@SpringBootTest`, which starts the whole application. I use slices to test one layer with real Spring behaviour, like validation and JSON mapping. And I mock the layers below with `@MockitoBean`.

## Words to know

| Term               | Meaning                                                          |
| ------------------ | ---------------------------------------------------------------- |
| Test pyramid       | Many unit tests, fewer integration tests, very few E2E tests.    |
| Test double        | Any object that replaces a real dependency in a test.            |
| Mock / stub / fake | Checks calls / returns fixed answers / a simple working version. |
| Test slice         | A test that starts only one layer of Spring.                     |
| Testcontainers     | A library that runs real services in Docker for tests.           |
| Contract test      | Checks that a provider still meets what a consumer expects.      |
| Flaky test         | A test that passes or fails randomly.                            |
| Code coverage      | The share of code lines that tests run.                          |
| Regression         | A bug in something that used to work.                            |
