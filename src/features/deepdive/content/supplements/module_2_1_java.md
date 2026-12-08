# Advanced Java — supplement

## Common mistakes across this module

- **Swallowing `InterruptedException`.** At least restore the flag with `Thread.currentThread().interrupt()`.
- **Comparing boxed numbers with `==`.** `Integer` values from -128 to 127 are cached, so `==` seems to work, then fails for larger values. Use `equals`.
- **Not closing resources.** Use try-with-resources for anything `AutoCloseable`.
- **Sharing a `HashMap` between threads.** Use `ConcurrentHashMap`, or do not share it.
- **Using virtual threads for CPU-heavy work.** They help with waiting, not with computing.

## Interview questions across this module

_Q: What is the difference between `synchronized` and `ReentrantLock`?_
A: `synchronized` is simpler, and the lock is always released when the block ends, even on an exception. `ReentrantLock` adds `tryLock` with a timeout, interruptible waiting, an optional fair mode and several `Condition` objects. It must be unlocked in a `finally` block. I use `synchronized` by default and switch to `ReentrantLock` when I need one of those features.

_Q: How does `ConcurrentHashMap` avoid a global lock?_
A: An insert into an empty bucket uses a compare-and-swap (CAS) instead of a lock. A write to a non-empty bucket locks only that bucket's first node. Reads take no lock at all. When the table grows, several threads can help move the entries to the new table.

_Q: When should you use virtual threads?_
A: For many concurrent tasks that mostly wait, like REST handlers that call a database and other services. A blocked virtual thread does not hold an OS thread, so tens of thousands can run at once. Since Java 24, `synchronized` blocks no longer pin them to their carrier thread. For CPU-heavy work, I still use a small pool of platform threads.

_Q: How would you find a `ThreadLocal` leak?_
A: I take a heap dump under load and look for large objects kept alive by thread-pool threads. Pool threads live for a long time, so a value set during one request stays until someone removes it. The fix is to call `remove()` in a `finally` block. With Java 25, scoped values are a safer option for passing request data down a call chain.
