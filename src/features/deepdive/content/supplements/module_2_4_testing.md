# Testing Strategies — supplement

## Common mistakes across this module

- **Testing everything end to end.** E2E tests are slow and flaky. Keep them for the few flows that must never break.
- **Mocking everything.** Tests break on refactors and still miss real bugs.
- **Retrying flaky tests instead of fixing them.** Retries hide real problems.
- **Chasing a coverage number.** Coverage shows what ran, not what was checked.

## Interview questions across this module

_Q: How do you decide which kind of test to write?_
A: I put branching logic and edge cases in fast unit tests. I add integration tests where wiring, SQL or serialisation matters, often with Testcontainers and a real database. I keep end-to-end tests for a few critical flows, like login and checkout. This follows the testing pyramid: many unit tests, fewer integration tests and very few E2E tests.

_Q: When do you use mocks, and when fakes?_
A: I use a mock check for real outgoing side effects, like "a payment was charged" or "an event was published". I use fakes, like an in-memory repository, for stateful dependencies used in many ways. Fakes let me assert on results, so tests survive refactors. Mocks are quicker to set up but tie tests to the current implementation.

_Q: How do you handle a flaky test?_
A: First I quarantine it so it does not block others, then I reproduce it. The cause is almost always shared state, time, randomness or async timing. I fix the cause, for example by injecting a `Clock` or waiting on a condition instead of sleeping. I avoid automatic retries, because they hide real regressions.

_Q: How do you check a contract between two services without running both?_
A: I use consumer-driven contract tests with Pact or Spring Cloud Contract. The consumer writes down what it expects from the provider. The provider's CI checks itself against those expectations before each release. The contract is versioned with the code, so a breaking change fails the build.
