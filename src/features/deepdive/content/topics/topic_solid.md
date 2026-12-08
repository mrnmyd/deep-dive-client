# SOLID principles with Java examples

## In one line

SOLID is five design principles from Robert C. Martin. They make code cheaper to change, because each part has a clear job and depends on as little as possible.

## Why interviewers ask this

- SOLID is the shared language of code review and low-level design. Interviewers use it to see how you think about structure.
- They want real examples from your work, not textbook definitions.
- Seniors are expected to know when **not** to apply a principle, because too many layers also make code hard to change.

## The five principles

| Letter | Principle             | In plain words                                     |
| ------ | --------------------- | -------------------------------------------------- |
| S      | Single Responsibility | A class has one reason to change                   |
| O      | Open/Closed           | Add new behaviour without editing tested code      |
| L      | Liskov Substitution   | A subtype must work anywhere its parent type works |
| I      | Interface Segregation | Small, focused interfaces instead of one big one   |
| D      | Dependency Inversion  | Depend on interfaces, not on concrete classes      |

Two words help here:

- **Coupling** is how much one part depends on another. Low coupling is good.
- **Cohesion** is how well the code inside one part belongs together. High cohesion is good.

## S: Single Responsibility

A class should have **one reason to change**. A "reason" is a group of people or a concern, like billing rules or the database. It is not the number of methods.

```java
// Bad: four reasons to change in one class
class OrderService {
    Order create(OrderRequest request) { ... }   // business rules
    void save(Order order) { ... }               // database
    void sendConfirmation(Order order) { ... }   // email
    String formatInvoice(Order order) { ... }    // invoice layout
}

// Better: one reason each
class OrderService { ... }
class OrderRepository { ... }
class OrderNotifier { ... }
class InvoiceFormatter { ... }
```

A simple test: if the invoice layout changes, you should not need to read database code. If a column is renamed, you should not need to touch email templates.

## O: Open/Closed

Code should be **open for extension** and **closed for modification**. Adding a new case should mean adding new code, not editing code that already works.

```java
// Each payment method is a new class; PaymentService never changes
interface PaymentMethod {
    String type();
    Receipt pay(Money amount);
}

class CardPayment implements PaymentMethod { ... }
class UpiPayment implements PaymentMethod { ... }

class PaymentService {
    private final Map<String, PaymentMethod> methods;

    PaymentService(List<PaymentMethod> all) {
        this.methods = all.stream().collect(toMap(PaymentMethod::type, m -> m));
    }

    Receipt pay(String type, Money amount) {
        return methods.get(type).pay(amount);
    }
}
```

With Spring, each `PaymentMethod` is a bean. A new method is a new class, and Spring passes it into the list.

### Sealed types and switch

Java 21 has **sealed interfaces** and pattern matching in `switch`. A sealed interface lists all its subtypes, so the compiler checks that a `switch` covers every case.

- Use a sealed type when the set of cases is fixed, and many operations work on it.
- Use the strategy style above when new cases come often, maybe from other teams.

A `switch` over a sealed type does not break Open/Closed in practice. If you add a case, the compiler shows every place that must change.

## L: Liskov Substitution

If `B` is a subtype of `A`, code that works with `A` must also work with `B`, with no surprises.

```java
// Square changes the meaning of setWidth, so callers break
class Rectangle {
    protected int width, height;
    void setWidth(int w) { width = w; }
    void setHeight(int h) { height = h; }
    int area() { return width * height; }
}

class Square extends Rectangle {
    @Override void setWidth(int w) { width = w; height = w; }
    @Override void setHeight(int h) { width = h; height = h; }
}

void resize(Rectangle r) {
    r.setWidth(5);
    r.setHeight(10);
    assert r.area() == 50;   // fails for a Square: area is 100
}
```

A square is a rectangle in maths. But here the `Rectangle` contract says width and height change separately, and `Square` breaks that promise.

Signs of a Liskov problem:

- A subclass throws `UnsupportedOperationException` for a parent method.
- A subclass accepts fewer inputs than the parent ("only if x > 0").
- A subclass returns less than the parent promised, for example `null` where the parent never does.
- Callers check `instanceof` before they call a method.

Java's own `List.of(...)` returns a list that throws on `add`. The `List` interface allows this, but it surprises many people. When a subtype cannot keep the parent's promises, use composition instead of inheritance.

## I: Interface Segregation

A class should not be forced to depend on methods it does not use.

```java
// Bad: a robot must "implement" eat and sleep
interface Worker {
    void work();
    void eat();
    void sleep();
}

// Better: small interfaces by role
interface Workable { void work(); }
interface Eatable { void eat(); }

class Human implements Workable, Eatable { ... }
class Robot implements Workable { ... }
```

Small interfaces are easier to fake in tests. A change to one role also does not force a rebuild of classes that use another role.

## D: Dependency Inversion

High-level code, like business rules, should not depend on low-level code, like a database class. Both should depend on an **abstraction**, usually an interface.

```java
// OrderService depends on an interface; the real class is passed in
interface OrderRepository { void save(Order order); }

class JdbcOrderRepository implements OrderRepository { ... }
class InMemoryOrderRepository implements OrderRepository { ... }   // for tests

class OrderService {
    private final OrderRepository repository;

    OrderService(OrderRepository repository) { this.repository = repository; }
}
```

```mermaid
flowchart TD
  subgraph Before["Without inversion"]
    S1["OrderService"] --> J1["JdbcOrderRepository"]
  end
  subgraph After["With inversion"]
    S2["OrderService"] --> I["OrderRepository (interface)"]
    J2["JdbcOrderRepository"] --> I
    M["InMemoryOrderRepository"] --> I
  end
```

- **Dependency inversion** is the principle: depend on abstractions.
- **Dependency injection** is a technique: something outside the class passes in the dependencies, usually through the constructor.
- **Inversion of control** means a framework, like Spring, creates objects and wires them for you.

What you get: easy tests with fakes, and you can swap the database class without changing business code.

## When SOLID goes too far

- **One method per class.** Hundreds of tiny classes are hard to follow.
- **An interface for every class.** An interface with only one implementation, and no test fake, adds a layer with no benefit.
- **Deep inheritance trees for Open/Closed.** Composition is usually simpler and safer.
- **A strategy for a simple `if`.** Two stable cases do not need a pattern.

Apply SOLID where change is likely and costly. **YAGNI** ("you aren't gonna need it") reminds you not to build for changes that may never come.

## Common mistakes

- **Reciting definitions without examples.** Interviewers want a real case from your code.
- **Mixing up dependency inversion and dependency injection.** One is the principle, the other is a technique.
- **Using inheritance to reuse code.** Use it only for a real "is-a" relation that keeps the parent's contract.
- **Adding interfaces "just in case".** Add one when you have a second implementation or a test needs it.
- **Treating SOLID as strict rules.** They are guides to reduce the cost of change.

## How to answer in the interview

_Q: Give an example of a Single Responsibility problem you fixed._
A: We had a `UserService` that handled login, profile data, signup emails and some REST mapping. Almost every feature touched it, so we had many merge conflicts. We split it into an auth service, a repository, a notifier and the controller. After that, changes were smaller, and each class was easier to test.

_Q: How do you apply Open/Closed in a Spring app?_
A: I define an interface, for example `PaymentMethod`, and each method is its own bean. The service gets a list or map of all beans and picks one by type. A new payment method is a new class, so I do not edit tested code. If the set of cases is small and fixed, I use a sealed interface with a `switch` instead.

_Q: What is the Liskov Substitution Principle? Give an example._
A: A subtype must work anywhere its parent works, without surprises. The classic example is `Square` extending `Rectangle`. Setting the width also changes the height, so code that expects a rectangle breaks. A warning sign is a subclass that throws `UnsupportedOperationException`, and the usual fix is composition instead of inheritance.

_Q: What is the difference between dependency inversion and dependency injection?_
A: Dependency inversion is the principle: high-level code depends on an interface, not on a concrete class. Dependency injection is one way to do it: the dependency is passed in, usually through the constructor. Spring does the injection for us, which is inversion of control. The main benefit is that tests can pass a fake, like an in-memory repository.

_Q: Should every class have an interface?_
A: No. An interface with one implementation and no test need is just an extra layer. I add an interface when there is a second implementation, a test fake, or a module boundary. Otherwise a concrete class is clearer. I can still extract an interface later, when I really need it.

_Q: When can SOLID make code worse?_
A: When it is applied everywhere without a reason. You get many tiny classes, interfaces with one implementation, and patterns around simple `if` statements. Then reading one feature means jumping through ten files. I apply SOLID where change is likely, and keep simple code simple.

## Words to know

| Term                 | Meaning                                                            |
| -------------------- | ------------------------------------------------------------------ |
| Coupling             | How much one part depends on another.                              |
| Cohesion             | How well the code inside one part belongs together.                |
| Abstraction          | An interface or type that hides the details of the real class.     |
| Contract             | What a method promises about its inputs and outputs.               |
| Subtype              | A class or interface that extends or implements another one.       |
| Composition          | Building a class by using other objects, not by inheriting.        |
| Dependency injection | Passing a class its dependencies from outside.                     |
| Inversion of control | A framework creates and wires your objects.                        |
| Sealed interface     | An interface that lists all of its allowed subtypes.               |
| Strategy pattern     | Picking an algorithm at runtime through a shared interface.        |
| YAGNI                | "You aren't gonna need it": do not build for unknown future needs. |
| Trade-off            | What you give up to get something else.                            |
