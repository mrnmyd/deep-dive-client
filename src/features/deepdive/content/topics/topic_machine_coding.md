# Machine coding round: a working, extensible solution in 60-90 minutes

## In one line

In a machine coding round, you build a small working app in 60–90 minutes on your own laptop. Typical problems are Splitwise or a parking lot. It must run, be cleanly structured, and take new requirements easily.

## Why interviewers ask this

- Many product companies use this round to see how you write real code under time pressure, not just talk about design.
- Interviewers check if the code runs, is readable and is split into sensible classes. A clever design that does not run usually fails.
- At the end they ask for a change. They want to see if your structure takes it in a few minutes.

## How the round works

1. You get a problem statement, often with sample input and expected output.
2. You have 60–90 minutes to code in your own IDE, in the language you choose.
3. Data stays **in memory**. No database, no web framework, unless they ask.
4. You demo it: run the sample input and show the output.
5. The interviewer reviews the code and asks for one or two changes.

### What they check

| Area          | What a good answer shows                             |
| ------------- | ---------------------------------------------------- |
| Working code  | The main flows run end to end with the sample input  |
| Structure     | Clear layers: models, services, strategies, a driver |
| Readability   | Good names, small methods, no copy-paste             |
| Extensibility | A new rule is a new class, not edits everywhere      |
| Edge cases    | Wrong input gives a clear error, not a crash         |
| Tests         | At least a few tests or a demo of the main cases     |

## A time plan

For a 90-minute round:

| Minutes | What to do                                                           |
| ------- | -------------------------------------------------------------------- |
| 0–10    | Read the problem, ask questions, list the features in priority order |
| 10–20   | Entities, interfaces, package layout                                 |
| 20–65   | Code the must-have features, one at a time, running each one         |
| 65–80   | Edge cases, error handling, a few tests                              |
| 80–90   | Demo, clean up names, explain what you would do next                 |

For 60 minutes, shrink each step but keep the order. Never spend more than 20 minutes before your first code runs.

### Priority order

1. **Must have:** the core flow from the sample input.
2. **Should have:** validation and clear errors.
3. **Nice to have:** bonus features listed at the end of the statement.

A working core with clean structure beats every feature half done.

## Project structure

```text
splitwise/
  model/        User, Expense, Split, SplitType
  strategy/     SplitStrategy, EqualSplit, ExactSplit, PercentSplit
  service/      ExpenseService, BalanceService
  repository/   InMemoryUserRepository, InMemoryExpenseRepository
  exception/    InvalidSplitException, UserNotFoundException
  Main.java     reads commands and prints results
```

```mermaid
flowchart TD
  M["Main (driver)"] --> S["Services"]
  S --> St["Strategies"]
  S --> R["Repositories (in memory)"]
  S --> Mo["Models"]
  St --> Mo
  R --> Mo
```

- **Models** hold data and simple rules. Use records where data does not change.
- **Strategies** hold the rules that vary.
- **Services** run the use cases and call repositories.
- **Repositories** store data in memory, behind an interface. A database can replace them later.
- **The driver** (`Main`) parses input and calls services. No business logic lives there.

## Worked example: Splitwise-lite

**Problem:** users add shared expenses, split equally, by exact amounts or by percent. Anyone can see who owes whom.

### Models

```java
// Domain types: enums for fixed choices, records for data
public enum SplitType { EQUAL, EXACT, PERCENT }

public record User(String id, String name) {}

public record Split(String userId, long amountInCents) {}

public record Expense(String id, String paidBy, long totalInCents,
                      SplitType type, List<Split> splits) {}
```

Money is stored in **cents** as a `long`. Floating point would give rounding errors.

### The rule that varies: split strategies

```java
// Each split type is a separate class behind one interface
public interface SplitStrategy {
    List<Split> split(long totalInCents, List<String> userIds, List<Long> values);
}

public class EqualSplit implements SplitStrategy {
    public List<Split> split(long total, List<String> users, List<Long> ignored) {
        long share = total / users.size();
        long remainder = total % users.size();   // give leftover cents to the first users
        var result = new ArrayList<Split>();
        for (int i = 0; i < users.size(); i++) {
            result.add(new Split(users.get(i), share + (i < remainder ? 1 : 0)));
        }
        return result;
    }
}
```

`ExactSplit` checks that the amounts add up to the total. `PercentSplit` checks that the percentages add up to 100. Each throws `InvalidSplitException` if not.

### Choosing the strategy

```java
// A map from type to strategy: a new type is one new entry
private final Map<SplitType, SplitStrategy> strategies = Map.of(
    SplitType.EQUAL, new EqualSplit(),
    SplitType.EXACT, new ExactSplit(),
    SplitType.PERCENT, new PercentSplit());

public Expense addExpense(String paidBy, long total, SplitType type,
                          List<String> users, List<Long> values) {
    userRepository.require(paidBy);           // throws UserNotFoundException
    users.forEach(userRepository::require);
    List<Split> splits = strategies.get(type).split(total, users, values);
    var expense = new Expense(UUID.randomUUID().toString(), paidBy, total, type, splits);
    expenseRepository.save(expense);
    balances.apply(expense);
    return expense;
}
```

### Balances

```java
// balance[a][b] > 0 means b owes a that many cents
public class BalanceService {
    private final Map<String, Map<String, Long>> balance = new ConcurrentHashMap<>();

    public void apply(Expense e) {
        for (Split s : e.splits()) {
            if (s.userId().equals(e.paidBy())) continue;
            add(e.paidBy(), s.userId(), s.amountInCents());
            add(s.userId(), e.paidBy(), -s.amountInCents());
        }
    }

    private void add(String a, String b, long cents) {
        balance.computeIfAbsent(a, k -> new ConcurrentHashMap<>()).merge(b, cents, Long::sum);
    }
}
```

### The driver

```java
// Main only parses commands and prints; no business rules here
while (scanner.hasNextLine()) {
    String[] parts = scanner.nextLine().trim().split("\\s+");
    try {
        switch (parts[0]) {
            case "EXPENSE" -> commands.expense(parts);
            case "SHOW" -> commands.show(parts);
            default -> System.out.println("Unknown command: " + parts[0]);
        }
    } catch (DomainException e) {
        System.out.println("Error: " + e.getMessage());
    }
}
```

One bad line prints a clear error and the program keeps running.

## Testing in the round

You rarely have time for full test coverage. Test the rules that are easy to get wrong.

```java
// Equal split must not lose or invent a cent
@Test
void equalSplitGivesLeftoverCentsToFirstUsers() {
    var splits = new EqualSplit().split(1000, List.of("u1", "u2", "u3"), List.of());
    assertThat(splits).extracting(Split::amountInCents).containsExactly(334L, 333L, 333L);
}
```

If there is no time for tests, run the sample input as a demo and show each case.

## Handling the follow-up change

Typical follow-ups and where they go:

| Follow-up                   | Change                                           |
| --------------------------- | ------------------------------------------------ |
| "Add a SHARES split type"   | New enum value and a new `ShareSplit` class      |
| "Simplify debts in a group" | A new `DebtSimplifier` service                   |
| "Make it thread-safe"       | Concurrent maps, atomic updates in one place     |
| "Store data in a database"  | A new repository class behind the same interface |

If the change is one new class, say so and write it. That is the strongest signal you can give.

## Habits that score well

- **Run early, run often.** Get one command working end to end in the first 30 minutes.
- **Name things after the domain.** `ExpenseService.addExpense`, not `Manager.process`.
- **Keep methods short.** If a method needs a comment for each part, split it.
- **Fail clearly.** Use custom exceptions with useful messages.
- **Talk while you work.** Say what you are building next and why. Silence makes the interviewer guess.
- **Leave a short note** at the end: what is done, what is not, and what you would do next.

## Common mistakes

- **Designing for 30 minutes before writing code.** Time runs out with nothing that runs.
- **All logic in `Main`.** It works, but it shows no structure, and changes are hard.
- **Using `double` for money.** Splits do not add up because of rounding.
- **Building bonus features before the core works.** A half-working app scores badly.
- **No input validation.** One wrong line crashes the whole demo.
- **Adding a framework.** Spring, a database or a REST layer waste time unless the problem asks for them.

## How to answer in the interview

_Q: How do you plan your time in a 90-minute machine coding round?_
A: I spend the first 10 minutes on questions and a priority list of features. The next 10 go to entities, interfaces and packages. Then I code the must-have flow and run it early, adding features one by one. I keep the last 15 to 20 minutes for edge cases, a few tests and the demo.

_Q: How do you structure the code?_
A: I use models for data, strategies for rules that vary, services for use cases and in-memory repositories behind interfaces. The `Main` class only parses input and prints results. This keeps each class small and easy to read. It also means a follow-up change usually touches only one place.

_Q: How do you make the solution extensible?_
A: I look for the part of the problem that has variations, like split types or pricing rules. I put it behind an interface and pick the implementation from a map. A new variation is then one new class and one map entry. I do not add interfaces for parts that will not vary, because that only adds noise.

_Q: What do you do if you are running out of time?_
A: I make sure the core flow works end to end, even if some features are missing. I stop adding features and spend the time on a clean demo. Then I explain what is left and exactly where it would go in the code. A working, clean core scores better than many broken features.

_Q: How do you handle invalid input?_
A: I validate at the edge, when a command is parsed, and in the domain, when rules are checked. Broken rules throw custom exceptions with clear messages. The driver catches them, prints the message and keeps running. So one wrong line never crashes the whole demo.

_Q: How would you make your solution thread-safe?_
A: First I find the shared state, like balances or a stock counter. I use concurrent maps and make each update atomic, for example with `merge` on a `ConcurrentHashMap`. If one operation changes several values together, I protect it with a lock on that one object. I keep the locking in one class, so the rest of the code stays simple.

## Words to know

| Term                 | Meaning                                                      |
| -------------------- | ------------------------------------------------------------ |
| Machine coding       | An interview round where you build a small working app.      |
| Driver               | The class that reads input and calls the services.           |
| In-memory repository | Stores data in maps or lists, behind a repository interface. |
| Domain exception     | A custom exception for a broken business rule.               |
| Strategy             | An interface for a rule that can be swapped.                 |
| Minor units          | The smallest unit of money, like cents.                      |
| Edge case            | Unusual input that can break simple code.                    |
| Extensible           | Easy to change for new requirements.                         |
| Thread-safe          | Works correctly when many threads use it at once.            |
| Must have            | A feature you need before you can call the solution working. |
| Demo                 | Running the app to show that it works.                       |
| Trade-off            | What you give up to get something else.                      |
