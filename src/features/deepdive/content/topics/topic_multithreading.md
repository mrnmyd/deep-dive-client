# Multithreading: JMM, locks, synchronizers, ThreadLocal, ForkJoinPool, virtual threads

## In one line

Multithreading means running several tasks at the same time in one Java process. The hard part is sharing data between threads safely, without slowing everything down.

## Why interviewers ask this

- Almost every backend service handles many requests at once, so concurrency bugs are common in production.
- These bugs are hard to reproduce, so interviewers want to see that you understand the rules, not just the APIs.
- Virtual threads (Java 21+) changed how we build blocking services. Interviewers now ask when to use them.

## The Java Memory Model

- Each CPU core has its own cache. A thread may read an old value from its cache instead of the latest value.
- The compiler and CPU can also **reorder** instructions to run faster.
- So without rules, a change made by one thread may be invisible to another thread, or seen in a strange order.

The **Java Memory Model (JMM)** fixes this with **happens-before** rules. If A happens-before B, then B sees everything A did.

| Rule          | What it guarantees                                                       |
| ------------- | ------------------------------------------------------------------------ |
| Program order | Inside one thread, each line happens-before the next line.               |
| Lock          | Releasing a lock happens-before the next time the same lock is taken.    |
| `volatile`    | A write to a `volatile` field happens-before every later read of it.     |
| Thread start  | `Thread.start()` happens-before all actions in the new thread.           |
| Thread join   | All actions in a thread happen-before another thread's `join()` returns. |

### Two different problems

- **Visibility**: does the other thread see my change? Fixed by `volatile`, locks or atomics.
- **Atomicity**: does my multi-step action run as one step? `count++` is three steps (read, add, write). Two threads can both read 5 and both write 6. Fixed by locks or atomics, **not** by `volatile`.

## Visibility and atomicity tools

| Tool                          | Visibility | Atomicity                    | Use it for                                  |
| ----------------------------- | ---------- | ---------------------------- | ------------------------------------------- |
| `volatile`                    | Yes        | Only single reads and writes | Flags like `running = false`                |
| `synchronized`                | Yes        | Yes, for the block           | Simple critical sections                    |
| `ReentrantLock`               | Yes        | Yes                          | When you need timeout, try-lock or fairness |
| `AtomicInteger`, `AtomicLong` | Yes        | Yes, one variable            | Counters and simple shared values           |
| `LongAdder`                   | Yes        | Yes, for sums                | Counters with very many writers             |

```java
// count++ is not atomic. This fixes it without a lock.
private final AtomicInteger count = new AtomicInteger();

public void onRequest() {
    count.incrementAndGet();
}
```

### `synchronized` vs `ReentrantLock`

- `synchronized` is simpler. The lock is always released, even if an exception happens.
- `ReentrantLock` adds `tryLock()` with a timeout, interruptible waiting, fairness, and several `Condition` objects.
- Use `synchronized` by default. Use `ReentrantLock` only when you need one of its extra features.
- Both are **reentrant**: a thread that holds the lock can take it again without blocking itself.

### `ReadWriteLock`

- Many threads can read at the same time, but only one thread can write.
- Good when reads are much more common than writes, for example a config cache.

## Compare-and-swap (CAS)

- CAS is a CPU instruction: "set the value to X, but only if it is still Y".
- If another thread changed the value first, CAS fails, and the code tries again in a loop.
- `AtomicInteger` and `ConcurrentHashMap` use CAS, so they do not need a lock for many operations.
- The trade-off: under very high contention, threads retry many times and waste CPU. `LongAdder` solves this for counters by spreading writes over several cells.

## Double-checked locking

This is a classic interview example for a lazy singleton.

```java
// Correct only because 'instance' is volatile.
private static volatile Config instance;

public static Config get() {
    if (instance == null) {                 // first check, no lock
        synchronized (Config.class) {
            if (instance == null) {         // second check, with lock
                instance = new Config();
            }
        }
    }
    return instance;
}
```

- Without `volatile`, another thread can see a reference to an object that is **not fully built yet**, because of reordering.
- A simpler and safe option is the **holder class idiom**: a private static nested class that holds the instance. The JVM loads it only on first use.

## Synchronizers

| Synchronizer     | What it does                                                          | Example use                                |
| ---------------- | --------------------------------------------------------------------- | ------------------------------------------ |
| `CountDownLatch` | Threads wait until a counter reaches zero. Cannot be reset.           | Wait until 5 services are ready at startup |
| `CyclicBarrier`  | A group of threads waits for each other, then all continue. Reusable. | Steps in a parallel simulation             |
| `Semaphore`      | Limits how many threads can use a resource at once.                   | Max 10 calls at a time to a slow API       |
| `Phaser`         | Like a barrier, but threads can join and leave.                       | Multi-phase work with a changing group     |

## Thread pools

Creating a platform thread is expensive, so we reuse threads with an `ExecutorService`.

```mermaid
flowchart LR
  Tasks["submit(task)"] --> Q["Work queue"]
  Q --> T1["Worker 1"]
  Q --> T2["Worker 2"]
  Q --> T3["Worker 3"]
```

### `ThreadPoolExecutor` settings

- **Core pool size**: threads kept alive even when idle.
- **Max pool size**: the upper limit of threads.
- **Queue**: where tasks wait. A bounded queue protects memory.
- **Rejection policy**: what happens when the queue is full. For example, `CallerRunsPolicy` makes the caller run the task, which slows down the producer.

### How to size a pool

- **CPU-bound work**: about the number of CPU cores.
- **IO-bound work** (waiting for DB or HTTP): more threads, because most of them are waiting. Or use virtual threads.

### Avoid `Executors.newFixedThreadPool` and `newCachedThreadPool` in production

- `newFixedThreadPool` uses an **unbounded** `LinkedBlockingQueue`. Under load, the queue can grow until you get an `OutOfMemoryError`.
- `newCachedThreadPool` has no thread limit. Under load, it can create thousands of threads.
- Build a `ThreadPoolExecutor` with a bounded queue and a clear rejection policy instead.

### `CompletableFuture`

- Runs async steps and combines their results without blocking.
- Main methods: `supplyAsync`, `thenApply`, `thenCompose`, `thenCombine`, `allOf`, `exceptionally`.
- Always pass your own executor. Otherwise it uses the shared common `ForkJoinPool`, and slow blocking calls can starve other work.

```java
// Call two services in parallel and combine the results.
var user = CompletableFuture.supplyAsync(() -> userClient.get(id), ioPool);
var orders = CompletableFuture.supplyAsync(() -> orderClient.list(id), ioPool);
var page = user.thenCombine(orders, ProfilePage::new).join();
```

## ThreadLocal

- `ThreadLocal` gives each thread its own copy of a value.
- Common uses: request ID for logging (MDC), security context, a non-thread-safe `SimpleDateFormat`.
- In a thread pool, threads are reused. So always clear the value in a `finally` block, or the next request may see the old value.

```java
// Set a ThreadLocal for one request, and always clear it
try {
    RequestContext.set(requestId);
    handle(request);
} finally {
    RequestContext.remove();   // always clean up in a pool
}
```

### Scoped values (Java 25)

- `ScopedValue` is the modern replacement for many `ThreadLocal` uses. It became final in Java 25.
- The value is immutable and only exists inside a defined scope, so you cannot forget to clean it up.
- It works well with virtual threads, because it is cheap even with millions of threads.

## ForkJoinPool

- Built for **divide and conquer**: split a big task into small tasks, run them in parallel, then join the results.
- It uses **work stealing**: an idle thread takes tasks from the queue of a busy thread. This keeps all cores busy.
- Parallel streams use the common `ForkJoinPool`. Do not do blocking IO inside a parallel stream, because it blocks those shared threads.

## Virtual threads

Virtual threads (final in Java 21) are very light threads managed by the JVM, not by the OS.

```mermaid
flowchart TB
  V1["Virtual thread 1"] --> C1["Carrier thread A"]
  V2["Virtual thread 2"] --> C1
  V3["Virtual thread 3"] --> C2["Carrier thread B"]
  V4["Virtual thread 4 (waiting for DB)"] -.unmounted.-> Heap["Saved on the heap"]
```

- A virtual thread runs on a **carrier thread** (a normal platform thread).
- When it blocks on IO, the JVM **unmounts** it and the carrier runs another virtual thread.
- So you can have hundreds of thousands of virtual threads and still write simple blocking code.

```java
// One virtual thread per task. Good for many blocking IO calls.
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    ids.forEach(id -> executor.submit(() -> client.fetch(id)));
}
```

### When to use them

- **Use**: IO-bound work with high concurrency, like REST handlers that call a DB and other services. In Spring Boot, set `spring.threads.virtual.enabled=true`.
- **Do not use**: CPU-heavy work. More threads do not give more CPU. Use a small platform thread pool.
- **Do not pool them**: they are cheap, so create one per task.
- **Still limit access to resources**: a DB pool with 20 connections is still the bottleneck. Use a `Semaphore` if needed.

### Pinning

- **Pinning** means a virtual thread cannot unmount, so it blocks its carrier thread.
- Before Java 24, blocking inside a `synchronized` block caused pinning. **Java 24 fixed this**, so `synchronized` is fine again.
- Pinning can still happen during native calls (JNI).

### Structured concurrency

- `StructuredTaskScope` treats a group of subtasks as one unit. If one fails, the others are cancelled.
- It is still a **preview** feature in Java 25, so many teams do not use it in production yet.

## Concurrent collections

| Collection              | Use it for                                                                     |
| ----------------------- | ------------------------------------------------------------------------------ |
| `ConcurrentHashMap`     | Shared map with many readers and writers                                       |
| `CopyOnWriteArrayList`  | Lists that are read very often and rarely changed                              |
| `ArrayBlockingQueue`    | Bounded producer-consumer queue                                                |
| `LinkedBlockingQueue`   | Producer-consumer queue. **Unbounded by default**; pass a capacity to bound it |
| `ConcurrentLinkedQueue` | Non-blocking queue                                                             |
| `ConcurrentSkipListMap` | Sorted concurrent map                                                          |

The Collections topic explains how these work inside.

## Deadlock

A **deadlock** happens when two threads each hold a lock and wait for the other's lock forever.

```mermaid
flowchart LR
  T1["Thread 1 holds A"] -->|waits for| B["Lock B"]
  T2["Thread 2 holds B"] -->|waits for| A["Lock A"]
```

How to prevent it:

- Always take locks in the **same order** in every thread.
- Use `tryLock()` with a timeout, and back off if it fails.
- Keep critical sections small and never call unknown code while holding a lock.

How to find it: take a **thread dump** with `jstack <pid>` or `jcmd <pid> Thread.print`. The JVM reports "Found one Java-level deadlock".

## Common mistakes

- **Using `volatile` for `count++`.** `volatile` gives visibility, not atomicity. Use `AtomicInteger` or a lock.
- **Unbounded queues in thread pools.** Under load they grow until the app runs out of memory.
- **Swallowing `InterruptedException`.** At least restore the flag with `Thread.currentThread().interrupt()`.
- **Not clearing `ThreadLocal` in pools.** Data leaks between requests, and memory can leak too.
- **Blocking IO in parallel streams or the common pool.** It starves other work that shares those threads.
- **Using virtual threads for CPU-heavy work.** They help with waiting, not with computing.
- **Sharing `HashMap` between threads.** Use `ConcurrentHashMap`.

## How to answer in the interview

_Q: What is the difference between `volatile` and `synchronized`?_
A: `volatile` only gives visibility. A write is seen by other threads right away, but a step like `count++` is still not atomic. `synchronized` gives both visibility and atomicity, because only one thread can run the block at a time. I use `volatile` for simple flags and `synchronized` or atomics when a value is read and changed together.

_Q: When would you use `ReentrantLock` instead of `synchronized`?_
A: I use `synchronized` by default because it is simple and the lock is always released. I switch to `ReentrantLock` when I need something extra. For example, `tryLock()` with a timeout to avoid waiting forever, or fair ordering of waiting threads. The trade-off is that I must call `unlock()` in a `finally` block myself.

_Q: How do you size a thread pool?_
A: It depends on the type of work. For CPU-bound work, I use about the number of cores, because more threads only add context switching. For IO-bound work, threads spend most time waiting, so I need more threads, or I use virtual threads. I always use a bounded queue and a clear rejection policy, and I check the pool metrics under load.

_Q: When should you use virtual threads?_
A: I use them for IO-bound work with many concurrent tasks, like REST handlers that call a database and other services. When a virtual thread waits for IO, the JVM unmounts it, so a few carrier threads can serve thousands of requests. They do not help CPU-heavy work. Also, the database pool is still a bottleneck, so I still limit access to it.

_Q: What is a deadlock, and how do you prevent it?_
A: A deadlock is when two threads each hold a lock and wait for the other's lock, so both wait forever. The main prevention is to always take locks in the same order. I also keep lock scopes small and can use `tryLock()` with a timeout. To find one in production, I take a thread dump with `jstack`, and the JVM shows the deadlocked threads.

_Q: Why is double-checked locking broken without `volatile`?_
A: Creating an object is several steps: allocate memory, run the constructor, and assign the reference. The CPU can reorder these, so another thread may see the reference before the constructor finishes. `volatile` prevents this reordering. In practice, I prefer the holder class idiom or an enum singleton, which are simpler and safe.

_Q: What is the risk of `ThreadLocal` in a web application?_
A: Web servers use thread pools, so threads are reused for many requests. If you do not remove the value, the next request on the same thread can see old data, like another user's context. It can also leak memory. So I always call `remove()` in a `finally` block, or use `ScopedValue` in Java 25.

## Words to know

| Term           | Meaning                                                           |
| -------------- | ----------------------------------------------------------------- |
| Race condition | A bug where the result depends on the timing of threads.          |
| Visibility     | Whether one thread sees another thread's change.                  |
| Atomicity      | A multi-step action runs as one step, with no thread in between.  |
| Happens-before | A JMM rule that guarantees one action is seen by another.         |
| Contention     | Many threads trying to use the same lock or value at once.        |
| CAS            | Compare-and-swap. Update a value only if it has not changed.      |
| Context switch | The CPU stops one thread and starts another. It has a cost.       |
| Carrier thread | The platform thread that runs a virtual thread.                   |
| Pinning        | A virtual thread cannot unmount, so it blocks its carrier thread. |
| Deadlock       | Threads wait for each other's locks forever.                      |
| Thread dump    | A snapshot of what every thread is doing right now.               |
| Back-pressure  | Slowing down producers when consumers cannot keep up.             |
