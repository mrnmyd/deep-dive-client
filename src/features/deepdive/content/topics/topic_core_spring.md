# Core Spring: DI, scopes, lifecycle, CGLIB vs JDK proxying

## In one line

Spring creates your objects (beans) and connects them together (dependency injection). It also wraps them in proxies to add features like transactions and security.

## Why interviewers ask this

- Almost every Java backend job uses Spring Boot, so these questions come in every round.
- Many real bugs come from not knowing how Spring works inside. The famous one: "Why does my `@Transactional` not work?"
- At 4–6 years, interviewers expect you to explain proxies, bean lifecycle and auto-configuration, not just list annotations.

## Dependency injection

**Inversion of Control (IoC)** means you do not create your dependencies with `new`. The Spring **container** creates them and gives them to you. This is called **dependency injection (DI)**.

```java
// Constructor injection: Spring passes in the dependencies
@Service
public class OrderService {
    private final PaymentClient paymentClient;
    private final OrderRepository repo;

    // Constructor injection. @Autowired is optional with one constructor.
    public OrderService(PaymentClient paymentClient, OrderRepository repo) {
        this.paymentClient = paymentClient;
        this.repo = repo;
    }
}
```

### Why DI helps

- Classes depend on interfaces, not on concrete classes, so the code is **loosely coupled**.
- In tests, you can pass a mock or a fake into the constructor.
- Spring manages the object's life, so you get features like transactions for free.

### Three types of injection

| Type        | Example                         | Recommendation                                    |
| ----------- | ------------------------------- | ------------------------------------------------- |
| Constructor | Dependencies in the constructor | **Use this.** Fields can be `final`, easy to test |
| Setter      | `@Autowired` on a setter        | Only for optional dependencies                    |
| Field       | `@Autowired` on a private field | Avoid. Hard to test, hides dependencies           |

### When there are two beans of the same type

- `@Primary` marks the default bean.
- `@Qualifier("name")` picks a specific bean at the injection point.
- You can also inject `List<PaymentClient>` to get all of them.

### Circular dependencies

- A circular dependency is when bean A needs B and B needs A.
- Since Spring Boot 2.6, they are **not allowed by default**, and startup fails.
- The fix is a better design: move the shared logic to a third bean, or use events.

## The ApplicationContext

- The `ApplicationContext` is the Spring container. It holds all bean definitions and created beans.
- At startup, Spring scans packages (`@ComponentScan`) and reads `@Configuration` classes.
- It builds **bean definitions** (recipes), then creates singleton beans in the right order.

### Stereotype annotations

| Annotation        | Layer           | Extra behaviour                                            |
| ----------------- | --------------- | ---------------------------------------------------------- |
| `@Component`      | General         | None                                                       |
| `@Service`        | Business logic  | None (only shows intent)                                   |
| `@Repository`     | Data access     | Translates DB exceptions to Spring's `DataAccessException` |
| `@Controller`     | Web (views)     | Handles requests                                           |
| `@RestController` | Web (JSON APIs) | `@Controller` + `@ResponseBody`                            |

## Bean scopes

| Scope         | One instance per           | Typical use                      |
| ------------- | -------------------------- | -------------------------------- |
| `singleton`   | Container (**default**)    | Services, repositories, clients  |
| `prototype`   | Every time it is requested | Stateful helper objects          |
| `request`     | HTTP request               | Request-specific data (web apps) |
| `session`     | HTTP session               | User session data (web apps)     |
| `application` | `ServletContext`           | Rarely used                      |

### Singleton beans must be thread-safe

- One singleton instance serves **all** requests at the same time.
- So never keep request data in a field of a singleton bean. Keep it in local variables.

### Prototype inside a singleton

- If a singleton gets a prototype bean through its constructor, it gets **only one** instance, created once.
- To get a new instance each time, inject `ObjectProvider<MyBean>` and call `getObject()`.

## Bean lifecycle

```mermaid
flowchart TB
  A["1. Create instance (constructor)"] --> B["2. Inject dependencies"]
  B --> C["3. Aware callbacks (BeanNameAware, ...)"]
  C --> D["4. BeanPostProcessor: before init"]
  D --> E["5. @PostConstruct, then afterPropertiesSet()"]
  E --> F["6. BeanPostProcessor: after init (proxies created here)"]
  F --> G["7. Bean is ready to use"]
  G --> H["8. On shutdown: @PreDestroy, destroy()"]
```

- `@PostConstruct`: run setup after all dependencies are injected. Example: load a cache.
- `@PreDestroy`: clean up before shutdown. Example: close a connection.
- A **`BeanPostProcessor`** can change or wrap any bean. Spring uses this step to create **proxies** for `@Transactional`, `@Async`, `@Cacheable` and security.
- Prototype beans do **not** get `@PreDestroy` calls. Spring does not track them after creation.

## How `@Configuration` and `@Bean` work

```java
// @Bean methods in a @Configuration class return shared singletons
@Configuration
public class AppConfig {
    @Bean
    public Clock clock() { return Clock.systemUTC(); }

    @Bean
    public InvoiceService invoiceService() {
        return new InvoiceService(clock());   // returns the same Clock bean
    }
}
```

- Spring creates a **CGLIB subclass** of a `@Configuration` class.
- When one `@Bean` method calls another, the subclass returns the existing singleton bean instead of creating a new object.
- With `@Configuration(proxyBeanMethods = false)`, there is no subclass. Startup is a bit faster, but calling `clock()` creates a new object. Spring Boot's own auto-configurations use this mode.

## AOP and proxies

**AOP (Aspect-Oriented Programming)** adds behaviour around your methods without changing their code. Examples: transactions, caching, security checks, logging.

Spring does this with a **proxy**: an object that wraps your bean. Other beans call the proxy, and the proxy calls your method.

```mermaid
sequenceDiagram
  participant C as Controller
  participant P as Proxy
  participant S as OrderService (real)
  C->>P: placeOrder()
  P->>P: start transaction
  P->>S: placeOrder()
  S-->>P: return
  P->>P: commit (or rollback on exception)
  P-->>C: return
```

### JDK proxy vs CGLIB proxy

| Type              | How it works                                    | Limits                                                      |
| ----------------- | ----------------------------------------------- | ----------------------------------------------------------- |
| JDK dynamic proxy | Implements the same **interface**               | Works only through interfaces                               |
| CGLIB proxy       | Creates a **subclass** of your class at runtime | Cannot proxy `final` classes or `final` / `private` methods |

- Spring Boot uses **CGLIB by default**, even when the bean has an interface.

### The self-invocation trap

```java
// Self-invocation: this call skips the proxy, so no transaction starts
@Service
public class OrderService {
    public void placeOrders(List<Order> orders) {
        orders.forEach(this::saveOne);   // calls this, not the proxy
    }

    @Transactional
    public void saveOne(Order order) { ... }   // no transaction here!
}
```

- `this.saveOne()` calls the method directly on the real object. It **skips the proxy**, so there is no transaction.
- The same problem affects `@Async`, `@Cacheable` and `@Retryable`.
- **Fixes**: move the method to another bean (best), or put `@Transactional` on the outer method.
- Annotations on `private` methods also do nothing, because the proxy cannot override them.

## Spring Boot

Spring Boot is Spring with **sensible defaults**. It sets up most things for you.

### `@SpringBootApplication`

It combines three annotations:

- `@Configuration`: this class can define beans.
- `@EnableAutoConfiguration`: turn on auto-configuration.
- `@ComponentScan`: scan this package and its sub-packages for components.

### How auto-configuration works

```mermaid
flowchart LR
  Start["App starts"] --> Read["Read the list of auto-configurations from the classpath"]
  Read --> Cond["Check conditions on each one"]
  Cond -->|conditions true| Create["Create the beans"]
  Cond -->|conditions false| Skip["Skip"]
```

- Each starter lists its auto-configuration classes in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`.
- Each auto-configuration has **conditions**, for example:
  - `@ConditionalOnClass(DataSource.class)`: only if the class is on the classpath.
  - `@ConditionalOnMissingBean`: only if you did not define your own bean.
  - `@ConditionalOnProperty("feature.enabled")`: only if a property is set.
- So when you define your own bean, Boot's default **backs off**.
- To see what was applied and why, start with `--debug`, or check the `/actuator/conditions` endpoint.

### Starters

- A **starter** is one dependency that brings a set of libraries and their auto-configuration.
- Examples: `spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `spring-boot-starter-security`.

## Spring Boot 4 and Spring Framework 7

Spring Boot 4 (released November 2025) runs on Spring Framework 7.

- **Java 17 is the minimum**, and Java 25 is fully supported.
- **Jakarta EE 11**: packages are `jakarta.*`, not `javax.*` (this started in Boot 3).
- **Null-safety with JSpecify** annotations, which helps IDEs and Kotlin find null bugs.
- **Built-in API versioning** for REST endpoints (covered in the REST API Design topic).
- **HTTP service clients**: you write a Java interface with `@HttpExchange`, and Spring creates the client.
- **Resilience in core Spring**: `@Retryable` and `@ConcurrencyLimit` without extra libraries.
- **Smaller, modular auto-configuration jars**, so apps load less unused code.

## Common mistakes

- **Field injection.** It hides dependencies and makes testing hard. Use constructor injection.
- **Calling a `@Transactional` method from the same class.** The call skips the proxy, so there is no transaction.
- **Putting `@Transactional` on `private` or `final` methods.** The proxy cannot intercept them.
- **Keeping request data in fields of singleton beans.** All requests share the same instance, so data mixes between users.
- **Injecting a prototype into a singleton and expecting new instances.** Use `ObjectProvider`.
- **Fixing circular dependencies with `@Lazy` everywhere.** It hides a design problem.

## How to answer in the interview

_Q: What is dependency injection, and why use constructor injection?_
A: Dependency injection means the Spring container creates the objects my class needs and passes them in, instead of my class creating them with `new`. This keeps classes loosely coupled and easy to test. I use constructor injection because the dependencies can be `final` and are clearly visible. In a unit test, I can pass fakes or mocks directly, without starting Spring.

_Q: Explain the Spring bean lifecycle._
A: Spring first creates the instance and injects its dependencies. Then it runs `BeanPostProcessor` hooks and init methods like `@PostConstruct`. In the last post-processor step, Spring may wrap the bean in a proxy, for example for `@Transactional`. Then the bean is ready, and on shutdown Spring calls `@PreDestroy`.

_Q: Why does `@Transactional` sometimes not work?_
A: `@Transactional` works through a proxy, so only calls that go through the proxy get a transaction. If a method in the same class calls another `@Transactional` method with `this`, the call skips the proxy. It also does not work on `private` or `final` methods. The clean fix is to move the transactional method into a separate bean.

_Q: What is the difference between a JDK proxy and a CGLIB proxy?_
A: A JDK dynamic proxy implements the same interface as the bean, so it only works through interfaces. A CGLIB proxy creates a subclass of the class at runtime, so it also works without an interface. The trade-off is that CGLIB cannot proxy `final` classes or `final` methods. Spring Boot uses CGLIB by default.

_Q: How does Spring Boot auto-configuration work?_
A: Each starter lists auto-configuration classes in a file on the classpath. At startup, Spring Boot checks the conditions on each class, like `@ConditionalOnClass` or `@ConditionalOnMissingBean`. If the conditions are true, it creates the default beans. If I define my own bean, the default backs off, and I can see all decisions in the conditions report.

_Q: Are singleton beans thread-safe?_
A: Not automatically. A singleton bean is one instance shared by all requests at the same time. So it is safe only if it has no mutable state, which is the normal case for services. If I need request data, I keep it in local variables or method parameters, not in fields.

## Words to know

| Term               | Meaning                                                                    |
| ------------------ | -------------------------------------------------------------------------- |
| IoC                | Inversion of Control: the framework creates and connects objects.          |
| Bean               | An object created and managed by the Spring container.                     |
| ApplicationContext | The Spring container that holds all beans.                                 |
| Loose coupling     | Classes depend on interfaces, so parts can change independently.           |
| Proxy              | A wrapper object that adds behaviour before and after a method call.       |
| AOP                | Adding behaviour (like transactions) around methods without changing them. |
| CGLIB              | A library that creates subclasses at runtime for proxies.                  |
| BeanPostProcessor  | A hook that can change or wrap beans during startup.                       |
| Auto-configuration | Spring Boot's default beans, created based on conditions.                  |
| Starter            | One dependency that brings libraries plus their auto-configuration.        |
