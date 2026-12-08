# Data & Transactions: JPA, JPQL, isolation, propagation, N+1 problem

## In one line

JPA maps Java objects to database tables, and Hibernate is the usual implementation. Transactions make a group of database changes succeed or fail together.

## Why interviewers ask this

- Almost every Spring Boot service uses JPA, and most performance problems come from bad queries.
- The **N+1 problem** and `@Transactional` behaviour are asked in nearly every backend interview.
- Data bugs, like lost updates or wrong rollbacks, cost real money, so interviewers check that you understand isolation and locking.

## JPA, Hibernate and Spring Data JPA

| Layer           | What it is                                                             |
| --------------- | ---------------------------------------------------------------------- |
| JPA             | The standard API (`jakarta.persistence`): annotations, `EntityManager` |
| Hibernate       | The most used JPA implementation. Spring Boot 4 uses Hibernate 7       |
| Spring Data JPA | Repositories on top of JPA, like `JpaRepository`, with less code       |

## The persistence context

- The **persistence context** is a cache of entities inside one transaction (or one `EntityManager`).
- Inside it, each database row is **one** Java object. Loading the same ID twice returns the same object.
- **Dirty checking**: when the transaction ends, Hibernate compares managed entities with their original state and writes the changes. You do not need to call `save()` on a managed entity.
- **Flush** means sending the pending SQL to the database. It happens before commit, and before some queries.

## Entity lifecycle states

```mermaid
stateDiagram-v2
  [*] --> Transient: new Order()
  Transient --> Managed: persist()
  Managed --> Detached: transaction ends / detach()
  Detached --> Managed: merge()
  Managed --> Removed: remove()
  Removed --> [*]: commit
```

| State     | Meaning                                                              |
| --------- | -------------------------------------------------------------------- |
| Transient | A new object. JPA does not know about it.                            |
| Managed   | Tracked by the persistence context. Changes are saved automatically. |
| Detached  | Was managed, but the context is closed. Changes are not tracked.     |
| Removed   | Marked for delete. It is deleted on flush.                           |

## Queries

| Option                            | Example                                          | Use it for                            |
| --------------------------------- | ------------------------------------------------ | ------------------------------------- |
| Derived query                     | `findByEmailAndActiveTrue(String email)`         | Simple filters                        |
| JPQL (`@Query`)                   | `select o from Order o where o.status = :status` | Queries on entities, portable         |
| Native SQL                        | `@Query(value = "...", nativeQuery = true)`      | DB-specific features, complex reports |
| Projections (interface or record) | `List<OrderSummary> findByCustomerId(...)`       | Read only the columns you need        |
| Criteria API / Specifications     | Built in code                                    | Dynamic filters from a search form    |

- **JPQL** works on entity and field names, not table and column names.
- **DTO projections** are faster for read-only screens, because Hibernate does not track the results.

## Fetching and the N+1 problem

### Default fetch types

| Relationship                | Default |
| --------------------------- | ------- |
| `@ManyToOne`, `@OneToOne`   | `EAGER` |
| `@OneToMany`, `@ManyToMany` | `LAZY`  |

**Best practice**: make every relationship `LAZY`, and load what you need per query.

### What N+1 is

```java
// The N+1 problem: one query for orders, then one per customer
List<Order> orders = orderRepo.findAll();          // 1 query
for (Order o : orders) {
    o.getCustomer().getName();                      // 1 query per order
}
```

- 1 query loads N orders, then N more queries load each customer.
- With 1,000 orders, that is 1,001 queries. Each one is fast, but together they are very slow.
- You find it by turning on SQL logs, or by counting queries in tests.

### How to fix N+1

```java
// Fix 1: JOIN FETCH loads orders and customers in one query.
@Query("select o from Order o join fetch o.customer where o.status = :status")
List<Order> findWithCustomer(Status status);

// Fix 2: EntityGraph, same idea with an annotation.
@EntityGraph(attributePaths = "customer")
List<Order> findByStatus(Status status);
```

- **Batch fetching**: `hibernate.default_batch_fetch_size=50` loads lazy items in groups with `IN (...)`. This turns N queries into about N/50.
- **DTO projection**: select only the fields you need in one query.
- Be careful: `JOIN FETCH` on a collection plus pagination makes Hibernate paginate **in memory**. For paging, load the IDs first, then fetch the details.

### `LazyInitializationException`

- It happens when you access a lazy field **after** the persistence context is closed.
- Fix it by fetching the data inside the transaction (`JOIN FETCH`, `EntityGraph`, or a DTO).
- Spring Boot's `spring.jpa.open-in-view` is `true` by default. It keeps the context open during the whole web request, so lazy loading works in the controller. But it hides N+1 problems and holds a DB connection longer. Many teams set it to `false`.

## Transactions

A **transaction** groups several operations so they all succeed or all fail. Its guarantees are called **ACID**:

- **Atomicity**: all or nothing.
- **Consistency**: rules and constraints stay valid.
- **Isolation**: concurrent transactions do not see each other's partial work.
- **Durability**: once committed, data is saved, even after a crash.

### `@Transactional` in Spring

```java
// One transaction: both updates commit together or not at all
@Service
class TransferService {
    @Transactional
    public void transfer(long fromId, long toId, BigDecimal amount) {
        Account from = repo.findById(fromId).orElseThrow();
        Account to = repo.findById(toId).orElseThrow();
        from.withdraw(amount);
        to.deposit(amount);          // dirty checking saves both on commit
    }
}
```

- It works through a **proxy**, so self-invocation and `private` methods do not work (see Core Spring).
- Put it on the **service layer**, not on controllers or repositories.
- Use `@Transactional(readOnly = true)` for read methods. Hibernate skips dirty checking, and some setups send reads to a replica.
- Keep transactions **short**. Never call a slow external API inside a transaction, because it holds a DB connection and locks.

### Isolation levels

| Read problem        | What it means                                             |
| ------------------- | --------------------------------------------------------- |
| Dirty read          | You read data another transaction has not committed yet.  |
| Non-repeatable read | You read the same row twice and get different values.     |
| Phantom read        | You run the same query twice and get new or missing rows. |

| Isolation level  | Dirty read | Non-repeatable read | Phantom read                                                       |
| ---------------- | ---------- | ------------------- | ------------------------------------------------------------------ |
| READ UNCOMMITTED | Possible   | Possible            | Possible                                                           |
| READ COMMITTED   | No         | Possible            | Possible                                                           |
| REPEATABLE READ  | No         | No                  | Possible (the standard says so; MySQL and PostgreSQL prevent most) |
| SERIALIZABLE     | No         | No                  | No                                                                 |

- **PostgreSQL** and **Oracle** default to READ COMMITTED. **MySQL (InnoDB)** defaults to REPEATABLE READ.
- Higher isolation is safer but slower, because of more locking or more failed transactions.
- Most apps stay on READ COMMITTED and use **locking** for the few places that need it.

### Propagation

Propagation decides what happens when a `@Transactional` method calls another one.

| Propagation          | Behaviour                                                                             |
| -------------------- | ------------------------------------------------------------------------------------- |
| `REQUIRED` (default) | Join the current transaction, or start a new one if none exists.                      |
| `REQUIRES_NEW`       | Pause the current transaction and start a separate one.                               |
| `NESTED`             | Run inside the current transaction with a savepoint. Can roll back only its own part. |
| `SUPPORTS`           | Join a transaction if there is one; otherwise run without one.                        |
| `MANDATORY`          | Must run inside an existing transaction, or it throws.                                |
| `NOT_SUPPORTED`      | Pause any transaction and run without one.                                            |
| `NEVER`              | Throws if a transaction exists.                                                       |

- Typical `REQUIRES_NEW` use: write an **audit log** that must be saved even if the main transaction rolls back.
- The trade-off: `REQUIRES_NEW` uses a **second DB connection**. Under load, this can empty the connection pool.

### Rollback rules

- By default, Spring rolls back on **unchecked exceptions** (`RuntimeException`) and `Error`.
- It does **not** roll back on **checked exceptions**. Use `@Transactional(rollbackFor = Exception.class)` if you need that.
- If you catch an exception inside the method and do not rethrow it, the transaction **commits**.
- If an inner `REQUIRED` method throws and the outer method catches it, the commit fails with `UnexpectedRollbackException`, because the shared transaction was already marked rollback-only.

## Locking

### Optimistic locking

```java
// Optimistic locking: a version column detects lost updates
@Entity
class Product {
    @Id Long id;
    int stock;
    @Version long version;   // Hibernate checks and increments this
}
```

- Each update runs `... WHERE id = ? AND version = ?`.
- If another transaction changed the row first, no row matches, and Hibernate throws `OptimisticLockException`.
- You then retry or show "data changed, please reload".
- **Use it** when conflicts are rare. No database locks are held.

### Pessimistic locking

```java
// Pessimistic locking: lock the row until the transaction ends
@Lock(LockModeType.PESSIMISTIC_WRITE)       // SELECT ... FOR UPDATE
@Query("select a from Account a where a.id = :id")
Optional<Account> findForUpdate(long id);
```

- The row is **locked** until the transaction ends. Other writers wait.
- **Use it** when conflicts are common and retries are expensive, like account balances.
- The trade-off: less concurrency and a risk of deadlocks. Always lock rows in the same order.

### The lost update problem

Two users read stock = 10, both sell 1, and both write 9. The correct value is 8. Fix it with optimistic locking, pessimistic locking, or an atomic SQL update: `UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0`.

## Caching layers

- **First-level cache**: the persistence context. Always on, per transaction.
- **Second-level cache**: shared across transactions (with a provider like Ehcache). Good for reference data that rarely changes. It must be invalidated carefully.
- For most app caching, teams use **Spring Cache with Redis** instead (see the Caching topic).

## Performance tips

- Turn on SQL logs in development, and check the number of queries per request.
- For bulk inserts, set `hibernate.jdbc.batch_size`. Note: `GenerationType.IDENTITY` IDs disable insert batching. A `SEQUENCE` keeps it working.
- For large bulk updates, use a JPQL or SQL `UPDATE` instead of loading every entity.
- Use pagination (`Pageable`) for lists. Never load a whole table.

## Common mistakes

- **N+1 queries** from lazy relationships inside a loop.
- **`EAGER` fetching everywhere.** It loads too much data on every query.
- **External API calls inside a transaction.** They hold a DB connection and locks for a long time.
- **Expecting rollback on a checked exception.** Add `rollbackFor`.
- **Catching an exception and continuing.** The transaction commits, or fails later with `UnexpectedRollbackException`.
- **`JOIN FETCH` a collection with pagination.** Hibernate paginates in memory.
- **No locking on counters and balances.** You get lost updates.

## How to answer in the interview

_Q: What is the N+1 problem, and how do you fix it?_
A: It happens when one query loads a list of N entities, and then a lazy relationship triggers one more query for each item. So instead of one or two queries, we run N+1, which is slow under load. I fix it with `JOIN FETCH` or an `@EntityGraph` to load the data in one query. For large lists, batch fetching or a DTO projection also works, and I check SQL logs to confirm the query count.

_Q: How does `@Transactional` decide when to roll back?_
A: By default, it rolls back on unchecked exceptions and errors, but not on checked exceptions. If I need rollback on a checked exception, I set `rollbackFor`. Also, if I catch the exception inside the method and do not rethrow it, Spring commits. And because it works through a proxy, calls from inside the same class do not start a transaction.

_Q: Explain isolation levels and which one you would use._
A: Isolation levels control what one transaction can see from other concurrent transactions. Read Committed stops dirty reads, Repeatable Read also stops non-repeatable reads, and Serializable stops all anomalies but is the slowest. I usually keep the database default, which is Read Committed in PostgreSQL. For the few critical places, like balances, I add optimistic or pessimistic locking.

_Q: What is the difference between `REQUIRED` and `REQUIRES_NEW`?_
A: `REQUIRED` joins the existing transaction, so everything commits or rolls back together. `REQUIRES_NEW` pauses the outer transaction and starts a new, independent one. I use `REQUIRES_NEW` for things like audit logs that must be saved even if the main work fails. The trade-off is that it needs a second database connection, so overusing it can empty the pool.

_Q: Optimistic vs pessimistic locking. When do you use each?_
A: Optimistic locking uses a `@Version` column, and the update fails if someone else changed the row first. It holds no locks, so it is good when conflicts are rare. Pessimistic locking uses `SELECT ... FOR UPDATE` and blocks other writers until commit. I use it when conflicts are frequent and a retry is expensive, like updating an account balance.

_Q: What is `LazyInitializationException`?_
A: It happens when code reads a lazy relationship after the persistence context is closed. A common case is the controller, after the service method has returned. The fix is to load the needed data inside the transaction, with `JOIN FETCH`, an entity graph, or a DTO. I avoid relying on open-in-view, because it hides N+1 problems and keeps a database connection open longer.

## Words to know

| Term                | Meaning                                                        |
| ------------------- | -------------------------------------------------------------- |
| Entity              | A Java class mapped to a database table.                       |
| Persistence context | The set of managed entities in one transaction.                |
| Dirty checking      | Hibernate finds changed entities and updates them on flush.    |
| Flush               | Sending pending SQL to the database before commit.             |
| N+1 problem         | One query for a list, then one extra query per item.           |
| ACID                | Atomicity, Consistency, Isolation, Durability.                 |
| Isolation level     | How much one transaction can see of others' changes.           |
| Propagation         | How a transactional method behaves when called inside another. |
| Optimistic locking  | Detect conflicts with a version column at update time.         |
| Pessimistic locking | Lock the row so others must wait.                              |
| Lost update         | Two writes overwrite each other, and one change disappears.    |
| Connection pool     | A set of reusable DB connections (HikariCP in Spring Boot).    |
