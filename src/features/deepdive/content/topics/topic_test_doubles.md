# Test doubles, property-based testing, mutation testing

## In one line

Test doubles replace real dependencies so a test is fast and focused. Property-based testing checks rules over many generated inputs, and mutation testing checks whether your tests would actually catch a bug.

## Why interviewers ask this

- Senior engineers are expected to write tests that catch bugs without breaking on every refactor.
- "Mock or fake?" and "is high coverage enough?" show how you think about test quality.
- Time, randomness and IDs are common sources of flaky tests, and the fix is a design choice.

## The five kinds of test double

A **test double** is anything that stands in for a real dependency in a test. "Mock" is often used for all of them, but they are different tools.

```mermaid
flowchart TD
  Q{"What does the test need from the dependency?"}
  Q -->|"Nothing; it must just exist"| D["Dummy"]
  Q -->|"Fixed answers"| S["Stub"]
  Q -->|"A working, simple version"| F["Fake"]
  Q -->|"A record of calls on a real object"| Sp["Spy"]
  Q -->|"Checks that certain calls happened"| M["Mock"]
```

| Double | What it does                              | Example                                          |
| ------ | ----------------------------------------- | ------------------------------------------------ |
| Dummy  | Fills a parameter; never used             | `null` or an empty object for an unused argument |
| Stub   | Returns fixed answers                     | A price service that always returns 10.00        |
| Fake   | A real but simple working implementation  | An in-memory repository; a fixed clock           |
| Spy    | Wraps a real object and records the calls | Mockito `spy(realList)`                          |
| Mock   | Is checked afterwards for expected calls  | `verify(email).send(...)`                        |

```java
// Stub: a fixed answer. Mock: verify a call happened.
when(userRepo.findById(1L)).thenReturn(Optional.of(user));      // stub

service.resetPassword(1L);

verify(emailClient).send(eq(user.email()), contains("reset"));   // mock check
verify(emailClient, never()).send(eq("admin@example.com"), any());
```

```java
// Fake: a small in-memory version of the real interface
class InMemoryUserRepo implements UserRepo {
    private final Map<Long, User> users = new HashMap<>();

    @Override public Optional<User> findById(long id) { return Optional.ofNullable(users.get(id)); }
    @Override public void save(User u) { users.put(u.id(), u); }
}
```

## Prefer checking results over checking calls

Tests that check **what** the code produced survive refactoring. Tests that check **how** it got there break when the code is reorganised, even if the behaviour is the same.

```java
// Brittle: this test only describes the current implementation
@Test
void processesOrder() {
    service.process(order);
    InOrder steps = inOrder(validator, payments, shipping);
    steps.verify(validator).validate(order);
    steps.verify(payments).charge(order);
    steps.verify(shipping).schedule(order);
}
```

Signs that a test uses too many mocks:

- The setup is longer than the code under test.
- A refactor with no change in behaviour breaks many tests.
- Mocks return other mocks, several levels deep.

Better options:

- Use a **fake** for things you own, like repositories. Then assert on the saved state.
- Use **mock checks** only for real outgoing side effects, like "an email was sent" or "an event was published".
- For a database, an integration test with **Testcontainers** and the real database often beats a mock.

## Control time, randomness and IDs

Code that calls `Instant.now()`, `UUID.randomUUID()` or `new Random()` directly gives different results on every run. Pass these in as dependencies instead.

```java
// Inject a Clock and an ID supplier instead of calling now() and randomUUID()
class OrderService {
    private final Clock clock;
    private final Supplier<UUID> ids;

    OrderService(Clock clock, Supplier<UUID> ids) { this.clock = clock; this.ids = ids; }

    Order place(Cart cart) { return new Order(ids.get(), cart, Instant.now(clock)); }
}

// Production: new OrderService(Clock.systemUTC(), UUID::randomUUID)
// Test:
Clock fixed = Clock.fixed(Instant.parse("2026-12-08T10:00:00Z"), ZoneOffset.UTC);
var service = new OrderService(fixed, () -> UUID.fromString("00000000-0000-0000-0000-000000000001"));
```

To test "expires after 30 days", use a mutable test clock that you can move forward. Do not use `Thread.sleep` in tests.

## Test doubles in Spring Boot

- Since Spring Framework 6.2, use `@MockitoBean` and `@MockitoSpyBean` to replace a bean in a Spring test. The old `@MockBean` was deprecated in Spring Boot 3.4 and removed in Boot 4.
- Spring caches the application context between tests. Each different set of replaced beans creates a new context, which makes the suite slower.
- For plain business logic, a unit test with constructor injection needs no Spring at all. It is much faster.

## Property-based testing

An example-based test checks one input you chose. A **property-based test** states a rule, a **property**, that must hold for every input. The framework then generates hundreds of inputs to try to break it.

When it finds a failing input, it **shrinks** it. It tries smaller, simpler versions until it finds the smallest one that still fails.

```mermaid
flowchart LR
  G["Generate random inputs"] --> R["Run the property"]
  R --> P{"Passed?"}
  P -->|"Yes, for all tries"| OK["Property holds"]
  P -->|No| S["Shrink the failing input"]
  S --> Rep["Report the smallest failing case"]
```

```java
// Property-based tests with jqwik (runs on the JUnit Platform)
@Property
void encodeThenDecodeGivesTheOriginal(@ForAll String s) {
    assertThat(decode(encode(s))).isEqualTo(s);
}

@Property
void sortingKeepsSizeAndOrder(@ForAll List<Integer> xs) {
    List<Integer> sorted = mySort(xs);
    assertThat(sorted).hasSameSizeAs(xs).isSorted();
}
```

### Properties worth looking for

| Property type | Example                                                     |
| ------------- | ----------------------------------------------------------- |
| Round trip    | `decode(encode(x))` equals `x`                              |
| Idempotent    | `normalise(normalise(x))` equals `normalise(x)`             |
| Invariant     | Sorting does not change the size or the items               |
| Oracle        | A fast version gives the same answer as a slow, simple one  |
| Commutative   | Applying two discounts in either order gives the same price |

Property tests find edge cases people forget: empty lists, negative numbers, overflow, very long strings and unusual Unicode.

## Mutation testing

**Coverage** tells you which lines ran during tests. It does not tell you if any test would fail when those lines are wrong.

**Mutation testing** checks that.

The tool makes many small changes to your code, called **mutants**. For example, it changes `>` to `>=`, `+` to `-`, or removes a method call. Then it runs your tests against each mutant.

- If a test fails, the mutant is **killed**. Good: your tests noticed the change.
- If all tests pass, the mutant **survived**. Your tests do not really check that code.

```text
PIT mutation report (excerpt)
Mutations: 140   Killed: 121 (86%)   Survived: 19
SURVIVED  OrderService.java:42  changed conditional boundary  count > 0  ->  count >= 0
SURVIVED  PriceCalc.java:18     replaced multiply with divide
```

Each survivor points to a missing assertion or a missing test case.

| Line coverage | Mutation score | What it means                                         |
| ------------- | -------------- | ----------------------------------------------------- |
| High          | High           | Tests run the code and check its results              |
| High          | Low            | Tests run the code but check little: false confidence |
| Low           | —              | Many paths are not tested at all                      |

Tools: **PIT** (Pitest) for Java, **Stryker** for JavaScript and TypeScript. Mutation testing is slow, because it runs tests once per mutant. Run it on core logic, or only on changed code in pull requests.

## Common mistakes

- **Mocking everything.** Tests break on refactors and still miss real bugs.
- **Mocking types you do not own,** like a third-party HTTP client. Wrap it in your own small interface and fake that, or use an integration test.
- **Calling `Instant.now()` or `randomUUID()` directly.** Tests become flaky. Inject a `Clock` and an ID supplier.
- **Chasing a coverage number.** 90% coverage with weak assertions catches little. Check with mutation testing.
- **Property tests with narrow generators.** If the generator only makes small positive numbers, it never finds overflow or negative cases.
- **Many different `@MockitoBean` setups in Spring tests.** Each one starts a new context and slows the suite.

## How to answer in the interview

_Q: What is the difference between a stub, a mock and a fake?_
A: A stub returns fixed answers so the code under test can run. A mock is checked afterwards to confirm that certain calls happened. A fake is a real, simplified implementation, like an in-memory repository. I prefer fakes and stubs with assertions on results, and I use mock checks for real side effects like sending an email.

_Q: Why can heavy use of mocks be a problem?_
A: Mock checks describe how the code works, not what it produces. When I refactor, for example by merging two calls, the tests fail even though the behaviour is the same. They can also pass while the real system is broken, because the mocks do not behave like the real dependency. So I mock only at the edges and test real behaviour where I can.

_Q: How do you test code that depends on the current time?_
A: I pass a `java.time.Clock` into the class instead of calling `Instant.now()` directly. Production code passes `Clock.systemUTC()`, and tests pass `Clock.fixed(...)` or a clock they can move forward. This makes time-based logic, like expiry, easy to test without sleeping. I do the same for IDs and random numbers.

_Q: What is property-based testing, and when is it useful?_
A: I describe a rule that must hold for every input, and the framework generates many inputs to try to break it. If one fails, it shrinks it to the smallest failing example, which makes debugging easy. It is great for parsers, encoders, sorting and money calculations. It finds edge cases I would not think to write by hand.

_Q: Why is high code coverage not enough?_
A: Coverage only shows that lines ran, not that any test checks their results. A test that calls a method and asserts nothing still adds coverage. Mutation testing makes small changes to the code and checks if a test fails. Surviving mutants show where assertions are missing.

_Q: How would you speed up a slow Spring Boot test suite?_
A: First, I move plain business logic into unit tests without Spring, using constructor injection. Then I use test slices like `@WebMvcTest` or `@DataJpaTest` instead of full `@SpringBootTest` where possible. I keep the set of replaced beans consistent, so Spring can reuse cached contexts. For databases, I reuse one Testcontainers container across tests.

## Words to know

| Term           | Meaning                                                        |
| -------------- | -------------------------------------------------------------- |
| Test double    | Any object that stands in for a real dependency in a test.     |
| Stub           | A double that returns fixed answers.                           |
| Mock           | A double that is checked for expected calls.                   |
| Fake           | A simple, working implementation used in tests.                |
| Spy            | A real object that also records the calls made to it.          |
| `Clock`        | Java's interface for "now", which tests can replace.           |
| Property       | A rule that must hold for all inputs.                          |
| Shrinking      | Reducing a failing input to the smallest one that still fails. |
| Mutant         | A copy of the code with one small, deliberate change.          |
| Mutation score | The share of mutants that the tests detect.                    |
| Testcontainers | A library that runs real services in Docker for tests.         |
