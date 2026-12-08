# Design patterns: singleton, factory, observer, strategy, decorator, adapter, facade, proxy

## In one line

A design pattern is a named, proven shape of code for a common problem. Patterns give the team shared words, like "make this a strategy".

## Why interviewers ask this

- Patterns are the vocabulary of low-level design and code review. Interviewers check that you can use them in a real design.
- Spring is built on patterns. Knowing that `@Transactional` is a proxy explains many real bugs.
- Seniors must also know the cost. A pattern used without a reason makes code harder to read.

## The eight to know

| Pattern   | Type        | Problem it solves                                   |
| --------- | ----------- | --------------------------------------------------- |
| Singleton | Creational  | Exactly one instance of a class                     |
| Factory   | Creational  | Hide which class gets created                       |
| Strategy  | Behavioural | Choose an algorithm at runtime                      |
| Observer  | Behavioural | Tell many listeners about an event                  |
| Decorator | Structural  | Add behaviour by wrapping an object                 |
| Adapter   | Structural  | Make one interface look like another                |
| Facade    | Structural  | One simple entry point to a complex subsystem       |
| Proxy     | Structural  | Stand in front of an object to control access to it |

- **Creational** patterns are about creating objects.
- **Structural** patterns are about how objects fit together.
- **Behavioural** patterns are about how objects share work and talk to each other.

Modern Java and frameworks hide many patterns. A lambda can replace a small strategy, and Spring replaces most hand-written factories and singletons.

## Singleton

A **singleton** has exactly one instance for the whole app.

```java
// The simplest thread-safe singleton in Java is an enum
public enum IdGenerator {
    INSTANCE;
    private final AtomicLong next = new AtomicLong();
    public long nextId() { return next.incrementAndGet(); }
}
```

Problems with hand-written singletons:

- They are **global state**. Any code can reach them, so the dependencies are hidden.
- Tests cannot easily swap them for a fake.
- Mutable shared state needs care with threads.

In Spring, every bean is a singleton by default. Inject the bean through the constructor instead of calling a static `getInstance()`.

## Factory

A **factory** creates objects for the caller. The caller does not need to know the concrete class.

```java
// A simple factory that picks the class from input
interface PaymentGateway { Receipt charge(Money amount); }

class PaymentGatewayFactory {
    static PaymentGateway forProvider(String provider) {
        return switch (provider) {
            case "stripe" -> new StripeGateway();
            case "adyen" -> new AdyenGateway();
            default -> throw new IllegalArgumentException("Unknown provider: " + provider);
        };
    }
}
```

| Kind             | What it does                                                         |
| ---------------- | -------------------------------------------------------------------- |
| Simple factory   | One method picks the class from the input                            |
| Factory method   | A subclass decides which class to create                             |
| Abstract factory | Creates a family of related objects, like all UI parts for one theme |

In Spring, a `@Bean` method inside a `@Configuration` class is a factory.

## Builder

A **builder** creates an object step by step. It helps when a class has many optional fields.

```java
// A builder keeps long constructors readable
var request = HttpRequest.newBuilder()
    .uri(URI.create("https://api.example.com/orders"))
    .timeout(Duration.ofSeconds(5))
    .header("Content-Type", "application/json")
    .POST(HttpRequest.BodyPublishers.ofString(json))
    .build();
```

For small data classes with all fields required, a Java **record** is simpler than a builder.

## Strategy

A **strategy** puts each version of an algorithm behind one interface. The caller picks one at runtime.

```mermaid
flowchart LR
  C["CheckoutService"] --> I["ShippingCost (interface)"]
  I --> F["FlatRate"]
  I --> W["ByWeight"]
  I --> Free["FreeShipping"]
```

```java
// The checkout does not know how shipping is priced
interface ShippingCost { Money calculate(Order order); }

class ByWeight implements ShippingCost {
    public Money calculate(Order order) { return Money.of(order.weightKg() * 40); }
}

class CheckoutService {
    private final ShippingCost shipping;
    CheckoutService(ShippingCost shipping) { this.shipping = shipping; }

    Money total(Order order) { return order.subtotal().plus(shipping.calculate(order)); }
}
```

For one small method, a `Function<Order, Money>` can be the strategy. Use an interface when the strategy has several methods, its own state or its own dependencies.

## Observer

An **observer** registers to hear about events from a publisher. The publisher does not know who listens.

```java
// Spring's built-in observer: publish an event, listeners react
@Service
class OrderService {
    private final ApplicationEventPublisher events;
    OrderService(ApplicationEventPublisher events) { this.events = events; }

    void place(Order order) {
        // ... save the order
        events.publishEvent(new OrderPlaced(order.id()));
    }
}

@Component
class LoyaltyPoints {
    @EventListener
    void on(OrderPlaced event) { /* add points */ }
}
```

- Adding a new listener does not change the publisher.
- The trade-off is that the flow is harder to follow, because the call is not visible in the code.
- `@TransactionalEventListener` runs the listener only after the transaction commits. This avoids reacting to an order that was rolled back.

Across services, the same idea becomes **event-driven architecture**, with a broker like Kafka.

## Decorator

A **decorator** wraps an object and adds behaviour. It has the same interface as the object it wraps, so you can stack decorators.

```java
// Java IO: each wrapper adds one feature to the stream
InputStream file = new FileInputStream("data.gz");
InputStream buffered = new BufferedInputStream(file);
InputStream unzipped = new GZIPInputStream(buffered);
var lines = new BufferedReader(new InputStreamReader(unzipped, UTF_8));
```

```mermaid
flowchart LR
  F["FileInputStream"] --> B["BufferedInputStream"] --> G["GZIPInputStream"] --> R["BufferedReader"]
```

With inheritance you would need a class for every mix of features. With decorators, you build the mix at runtime.

## Adapter

An **adapter** makes a class with the wrong interface fit the interface your code expects. It is common with old code and third-party SDKs.

```java
// Our code wants UserRepository; the old DAO returns maps
class LegacyUserAdapter implements UserRepository {
    private final LegacyUserDao dao;
    LegacyUserAdapter(LegacyUserDao dao) { this.dao = dao; }

    public User findById(String id) {
        Map<String, Object> raw = dao.getUser(Integer.parseInt(id));
        return new User((String) raw.get("name"), (String) raw.get("email"));
    }
}
```

When the old system is replaced, only the adapter changes. The rest of your code never sees the old shape.

## Facade

A **facade** gives one simple method over several services or classes.

```java
// One call hides four services and their order
class CheckoutFacade {
    // inventory, payments, shipping, notifier are injected

    OrderResult placeOrder(Order order) {
        inventory.reserve(order);
        Receipt receipt = payments.charge(order);
        Tracking tracking = shipping.schedule(order);
        notifier.confirm(order, receipt, tracking);
        return new OrderResult(receipt, tracking);
    }
}
```

An adapter changes the **shape** of one thing. A facade **simplifies** many things.

## Proxy

A **proxy** has the same interface as the real object and stands in front of it. It can add work before and after the real call: transactions, caching, security checks, retries or lazy loading.

```mermaid
flowchart LR
  Caller --> P["Proxy (same interface)"]
  P -->|before: start transaction| R["Real bean"]
  R -->|after: commit or roll back| P
```

- Spring's `@Transactional`, `@Cacheable`, `@Async` and `@PreAuthorize` all work through proxies.
- Spring Boot uses **CGLIB** proxies by default. CGLIB creates a subclass of your bean at runtime.
- The JDK also has dynamic proxies (`java.lang.reflect.Proxy`), which work only with interfaces.

### The self-call trap

A proxy only sees calls that come **through** it. If a method calls another method on `this`, the call skips the proxy.

```java
// The @Transactional on save() is ignored here
@Service
class ReportService {
    public void runAll() {
        for (var r : reports()) save(r);   // this.save(): no proxy, no transaction
    }

    @Transactional
    public void save(Report r) { ... }
}
```

Fix it by moving `save` to another bean, or by putting the annotation on the outer method.

## When patterns hurt

- **Patterns for their own sake.** Three classes for a 10-line function make the code worse.
- **Singletons everywhere.** Hidden global state that tests cannot replace.
- **Layers of factories.** Each layer must earn its place.
- **Long event chains.** When events trigger events across many files, nobody can follow the flow.

Start with simple code. Add a pattern when you see real repetition, or a real need to swap behaviour.

## Common mistakes

- **Naming patterns without a use case.** Say which problem the pattern solves in your design.
- **Hand-written singletons in a Spring app.** Use a singleton bean and inject it.
- **Forgetting the proxy self-call trap.** `@Transactional` on a method called from the same class does nothing.
- **Mixing up adapter, facade and decorator.** Adapter changes the shape, facade simplifies, decorator adds behaviour.
- **Observers that run before the commit.** Use `@TransactionalEventListener` for side effects that depend on saved data.

## How to answer in the interview

_Q: When does a strategy beat a `switch` statement?_
A: A strategy is better when new cases come often, or when each case has its own state and dependencies. Adding a case is then a new class, and tested code stays untouched. For two simple cases that will not grow, a `switch` is clearer. In Java 21, a `switch` over a sealed interface is also fine, because the compiler checks every case.

_Q: How does Spring's `@Transactional` use the proxy pattern?_
A: At startup, Spring wraps the bean in a proxy, usually a CGLIB subclass. Each call goes through the proxy first. The proxy starts a transaction, calls the real method, then commits or rolls back. Because of this, a call from inside the same class skips the proxy, and the annotation has no effect.

_Q: Why is a decorator better than inheritance for adding features?_
A: With inheritance, every mix of features needs its own subclass. With decorators, each wrapper adds one feature, and you stack them at runtime in any order. Java IO is the classic example: buffering, unzipping and reading lines are separate wrappers. The trade-off is many small objects, which is usually fine.

_Q: Is the singleton pattern still useful?_
A: The idea is useful, but I rarely write it by hand. Spring beans are singletons by default, and I inject them through the constructor. That keeps dependencies visible and lets tests pass a fake. Outside a framework, an `enum` with one value is the simplest thread-safe singleton.

_Q: What is the difference between adapter and facade?_
A: An adapter wraps one object and changes its interface to the one my code expects. I use it for old code or a third-party SDK. A facade sits in front of several services and gives one simple method for a common task. Both hide complexity, but an adapter changes shape and a facade reduces the number of calls.

_Q: How does the observer pattern relate to event-driven systems?_
A: Observer is the in-process version: listeners register, and the publisher does not know them. In Spring, that is `ApplicationEventPublisher` with `@EventListener`. Across services, the same idea becomes events on a broker like Kafka. In both cases, adding listeners is easy, but following the flow and handling failures is harder.

_Q: How do you avoid over-engineering with patterns?_
A: I start with the simplest code that solves today's problem. I add a pattern when I see a real need, for example a third case or a test that needs a fake. In code review, I ask what change each layer makes cheaper. If nobody can answer, the layer should go.

## Words to know

| Term                | Meaning                                                                   |
| ------------------- | ------------------------------------------------------------------------- |
| Design pattern      | A named, proven shape of code for a common problem.                       |
| Creational pattern  | A pattern about how objects are created.                                  |
| Structural pattern  | A pattern about how objects fit together.                                 |
| Behavioural pattern | A pattern about how objects share work.                                   |
| Global state        | Data that any part of the program can read and change.                    |
| Wrapper             | An object that holds another object and adds to it.                       |
| Proxy               | An object that stands in front of another with the same interface.        |
| CGLIB               | A library that creates subclasses at runtime; Spring uses it for proxies. |
| Self-invocation     | A method calling another method on the same object, skipping the proxy.   |
| Event-driven        | Parts react to events instead of calling each other directly.             |
| Over-engineering    | Building more structure than the problem needs.                           |
| Overhead            | The extra cost (CPU, memory, time) that something adds.                   |
