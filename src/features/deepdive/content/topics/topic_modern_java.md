# Modern Java: lambdas, streams, Optional, records, sealed classes, pattern matching

## In one line

Modern Java (Java 8 to Java 25) adds features that make code shorter and safer. Examples are lambdas and streams, records for data classes, and sealed types with pattern matching.

## Why interviewers ask this

- Java 8 streams and lambdas are asked in almost every Java interview, including service companies.
- Interviewers want to know if you write modern Java or still write Java 6 style code.
- Many companies moved to Java 17, 21 or 25, so they expect you to know records, sealed classes and pattern matching.

## Java versions you should know

| Version | Type | Key features                                                                           |
| ------- | ---- | -------------------------------------------------------------------------------------- |
| 8       | LTS  | Lambdas, streams, `Optional`, new date-time API                                        |
| 11      | LTS  | `var` in lambdas, new `HttpClient`, `String` helpers like `isBlank()`                  |
| 17      | LTS  | Records, sealed classes, text blocks, `instanceof` pattern matching                    |
| 21      | LTS  | Virtual threads, record patterns, pattern matching for `switch`, sequenced collections |
| 25      | LTS  | Scoped values, compact source files, module imports, flexible constructor bodies       |

**LTS** means Long-Term Support. Companies usually run LTS versions in production. A new LTS comes every two years.

## Lambdas and method references

A **lambda** is a short anonymous function. You can pass it to a method like a value.

```java
// Old style: anonymous class
list.sort(new Comparator<User>() {
    public int compare(User a, User b) { return a.name().compareTo(b.name()); }
});

// Lambda
list.sort((a, b) -> a.name().compareTo(b.name()));

// Method reference + Comparator helper
list.sort(Comparator.comparing(User::name));
```

- A lambda can use local variables from outside, but only if they are **effectively final** (never changed after assignment).
- A **method reference** (`User::name`) is a shorter way to write a lambda that only calls one method.

## Functional interfaces

A **functional interface** has exactly one abstract method. Lambdas implement these interfaces.

| Interface           | Method              | Example use                     |
| ------------------- | ------------------- | ------------------------------- |
| `Function<T, R>`    | `R apply(T t)`      | Convert a user to a DTO         |
| `Predicate<T>`      | `boolean test(T t)` | Filter active users             |
| `Consumer<T>`       | `void accept(T t)`  | Print or save each item         |
| `Supplier<T>`       | `T get()`           | Create a default value lazily   |
| `BiFunction<T,U,R>` | `R apply(T t, U u)` | Combine two values              |
| `UnaryOperator<T>`  | `T apply(T t)`      | Change a value of the same type |

Mark your own functional interfaces with `@FunctionalInterface`. The compiler then checks that there is only one abstract method.

## Streams

A **stream** is a pipeline that processes data from a source, like a list.

```mermaid
flowchart LR
  Src["Source: list.stream()"] --> F["filter"] --> M["map"] --> S["sorted"] --> T["Terminal: toList / collect / count"]
```

```java
// Names of active users, sorted, as a list.
List<String> names = users.stream()
    .filter(User::active)
    .map(User::name)
    .sorted()
    .toList();
```

### Key rules

- **Intermediate operations** (`filter`, `map`, `sorted`, `distinct`, `limit`) return a new stream. They are **lazy**: nothing runs until a terminal operation.
- **Terminal operations** (`toList`, `collect`, `forEach`, `count`, `reduce`, `findFirst`) start the work and end the stream.
- A stream can be used **only once**.
- Streams do not change the source collection.
- `findFirst` and `limit` are **short-circuit**: the stream stops as soon as it has the answer.

### `map` vs `flatMap`

- `map` turns each item into one new item.
- `flatMap` turns each item into a stream, then joins all streams into one.

```java
// Each order has many items. Get all items of all orders.
List<Item> items = orders.stream()
    .flatMap(o -> o.items().stream())
    .toList();
```

### Collectors

```java
// Group users by city.
Map<String, List<User>> byCity = users.stream()
    .collect(Collectors.groupingBy(User::city));

// Count users per city.
Map<String, Long> countByCity = users.stream()
    .collect(Collectors.groupingBy(User::city, Collectors.counting()));

// Map from id to user. Fails if two users have the same id.
Map<Long, User> byId = users.stream()
    .collect(Collectors.toMap(User::id, u -> u));
```

- `toMap` throws `IllegalStateException` on duplicate keys. Pass a merge function as the third argument to handle them.
- `partitioningBy` splits into exactly two groups: `true` and `false`.
- `joining(", ")` joins strings.
- `Stream.toList()` (Java 16+) returns an **unmodifiable** list. `Collectors.toList()` returns a normal list.

### Stream gatherers (Java 24)

- `Stream.gather(...)` lets you write your own intermediate operation.
- Built-in examples: `Gatherers.windowFixed(3)` groups items into batches of 3, and `Gatherers.windowSliding(3)` gives sliding windows.

### Parallel streams

- `parallelStream()` splits the work across the common `ForkJoinPool`.
- It helps only for **large, CPU-heavy** work with no shared state.
- Do **not** use it for IO calls or small lists. The overhead is bigger than the gain, and blocking calls slow down the shared pool.

## Optional

`Optional<T>` is a container that may or may not hold a value. It makes "no result" clear in a method's return type.

```java
// Return the user's city, or "Unknown".
String city = userRepo.findById(id)
    .map(User::city)
    .orElse("Unknown");

// Throw a clear exception if missing.
User user = userRepo.findById(id)
    .orElseThrow(() -> new UserNotFoundException(id));
```

### Good and bad uses

- **Good**: as a **return type** when a result may be missing.
- **Bad**: as a field, a method parameter, or inside a collection. Use `null` checks or an empty collection there.
- **Bad**: calling `get()` without checking. Use `orElse`, `orElseGet`, `orElseThrow`, `map` or `ifPresent`.
- `orElse(x)` always computes `x`. `orElseGet(() -> x)` computes it only when the value is missing. Use `orElseGet` when `x` is expensive.

## Records

A **record** is a short way to write an immutable data class (Java 16+).

```java
// A record: an immutable data class with validation in the constructor
public record Money(BigDecimal amount, String currency) {
    public Money {                      // compact constructor for validation
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
    }
}
```

The compiler generates: private final fields, a constructor, accessors (`amount()`, not `getAmount()`), `equals`, `hashCode` and `toString`.

- Records are **shallowly immutable**. If a field is a mutable `List`, copy it with `List.copyOf` in the constructor.
- Records cannot extend another class, but they can implement interfaces.
- Great for DTOs, API responses, events and map keys.
- **Not good for JPA entities**, because JPA needs a no-arg constructor and mutable fields.

## Sealed classes

A **sealed** class or interface lists exactly which classes can extend it (Java 17+).

```java
// A sealed interface: the compiler knows every allowed type
public sealed interface Payment permits Card, Upi, Wallet {}
public record Card(String last4) implements Payment {}
public record Upi(String vpa) implements Payment {}
public record Wallet(String provider) implements Payment {}
```

- The compiler knows **all** possible types.
- So a `switch` over a sealed type can be **exhaustive**: if you add a new type, every `switch` that misses it fails to compile.
- This is great for business rules, because you cannot forget a case.

## Pattern matching

### `instanceof` patterns (Java 16+)

```java
// No manual cast needed.
if (obj instanceof String s && !s.isBlank()) {
    System.out.println(s.length());
}
```

### Pattern matching for `switch` (Java 21)

```java
// Exhaustive switch over a sealed interface. No default needed.
BigDecimal fee(Payment p) {
    return switch (p) {
        case Card c   -> new BigDecimal("2.0");
        case Upi u    -> BigDecimal.ZERO;
        case Wallet w when w.provider().equals("X") -> new BigDecimal("1.5");
        case Wallet w -> BigDecimal.ONE;
    };
}
```

- `when` adds an extra condition to a case. This is called a **guard**.
- **Record patterns** (Java 21) can take a record apart in the case: `case Upi(String vpa) -> ...`.
- **Unnamed variables** (Java 22): use `_` for parts you do not need, like `case Card _ -> ...`.

## Switch expressions

- `switch` can return a value (Java 14+).
- The arrow form `case X ->` has **no fall-through**, so you do not need `break`.
- `yield` returns a value from a block inside a case.

## Text blocks

```java
// Multi-line string, no escaping (Java 15+).
String query = """
    SELECT id, name
    FROM users
    WHERE active = true
    """;
```

## `var`

- `var` lets the compiler infer the type of a **local variable** (Java 10+).
- The variable is still strongly typed. `var` is not dynamic typing.
- Use it when the type is clear from the right side, like `var users = new ArrayList<User>()`.
- Avoid it when it hides the type, like `var result = service.process()`.

## Java 25 features worth knowing

- **Scoped values (final)**: a safer replacement for many `ThreadLocal` uses. Covered in the Multithreading topic.
- **Flexible constructor bodies (final)**: you can run code, like validation, **before** calling `super(...)`.
- **Compact source files and instance `main` (final)**: a small program can be just `void main() { ... }` without a class. Mostly useful for scripts and learning.
- **Module import declarations (final)**: `import module java.base;` imports all packages of a module at once.

## Common mistakes

- **Using `Optional.get()` without checking.** It throws if empty. Use `orElseThrow()` or `map`.
- **Side effects inside streams.** For example, adding to an outside list inside `map`. Use collectors instead.
- **Reusing a stream.** A stream works only once. Create a new one.
- **`Collectors.toMap` with duplicate keys.** It throws. Add a merge function.
- **Parallel streams for IO or small data.** They are slower and block the common pool.
- **Records with mutable fields.** Copy collections in the compact constructor.
- **Records as JPA entities.** Use records for DTOs and normal classes for entities.

## How to answer in the interview

_Q: What is the difference between intermediate and terminal stream operations?_
A: Intermediate operations like `filter` and `map` return a new stream, and they are lazy. Nothing happens until a terminal operation like `toList` or `count` runs. Then the stream processes items one by one through the whole pipeline. This lets short-circuit operations like `findFirst` stop early without processing everything.

_Q: What is the difference between `map` and `flatMap`?_
A: `map` turns each item into exactly one new item. `flatMap` turns each item into a stream, and then joins all those streams into one flat stream. For example, if each order has a list of items, `flatMap` gives me one stream of all items. I use it whenever I have a list inside a list.

_Q: Where should you use `Optional`, and where not?_
A: I use `Optional` as a return type when a result may be missing, like `findById`. It makes the caller handle the empty case. I do not use it for fields, parameters or inside collections, because it adds overhead and makes the code harder to read. And I avoid `get()`, and use `orElseThrow` or `map` instead.

_Q: What is a record, and when would you use one?_
A: A record is an immutable data class. The compiler generates the constructor, accessors, `equals`, `hashCode` and `toString`. I use records for DTOs, API responses, events and map keys. I do not use them for JPA entities, because JPA needs a no-arg constructor and mutable fields.

_Q: Why use sealed classes?_
A: A sealed class or interface lists all the types that can extend it. So the compiler knows every possible case. When I use it with a `switch`, the switch is exhaustive, and if someone adds a new type, the code fails to compile until every switch handles it. This is very useful for domain models like payment types or order states.

_Q: When should you use parallel streams?_
A: Only for large amounts of CPU-heavy work with no shared state. Parallel streams use the common `ForkJoinPool`, so there is overhead for splitting and joining. For small lists, the overhead is bigger than the gain. For IO calls, they block shared threads, so I use an executor or virtual threads instead.

## Words to know

| Term                 | Meaning                                                            |
| -------------------- | ------------------------------------------------------------------ |
| LTS                  | Long-Term Support: a Java version with years of updates.           |
| Lambda               | A short anonymous function you can pass as a value.                |
| Functional interface | An interface with exactly one abstract method.                     |
| Effectively final    | A variable that is never changed after it is set.                  |
| Lazy evaluation      | Work runs only when the result is needed.                          |
| Short-circuit        | Stops as soon as the answer is known.                              |
| Immutable            | Cannot change after it is created.                                 |
| Exhaustive           | Covers every possible case.                                        |
| Guard                | An extra `when` condition on a `switch` case.                      |
| DTO                  | Data Transfer Object: a simple object to move data between layers. |
