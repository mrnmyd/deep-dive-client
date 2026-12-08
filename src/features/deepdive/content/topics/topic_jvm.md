# JVM: class loaders, memory, JIT, GC algorithms

## In one line

The JVM (Java Virtual Machine) runs your Java code. It loads your classes, manages memory with a garbage collector, and turns hot code into fast machine code.

## Why interviewers ask this

- Many production problems in Java come from the JVM: slow responses, long GC pauses, or `OutOfMemoryError`.
- Interviewers want to see that you can find the **root cause**, not just restart the server.
- With 4–6 years of experience, you are expected to read a GC log and a heap dump.

## How the JVM runs your code

```mermaid
flowchart LR
  Src[".java file"] --> Javac["javac"] --> Bytecode[".class file (bytecode)"]
  Bytecode --> CL["Class loader"] --> Verifier["Verifier"]
  Verifier --> Interp["Interpreter"]
  Interp --> Profile["Find hot methods"]
  Profile --> JIT["JIT compiler (C1, then C2)"]
  JIT --> Native["Fast machine code"]
```

1. `javac` turns your `.java` file into **bytecode**. Bytecode is not machine code, so any JVM on any OS can run it.
2. A **class loader** loads the `.class` file into memory.
3. The **verifier** checks that the bytecode is valid and safe.
4. The **interpreter** starts running the code. This works, but it is slow.
5. The JVM counts how often each method runs. A method that runs very often is called **hot**.
6. The **JIT compiler** turns hot methods into fast machine code.

This is why a Java service is slow just after startup and gets faster after a few minutes. This is called **warm-up**.

## Class loaders

A class loader finds the bytecode for a class and loads it into memory as a `Class` object.

| Class loader | What it loads                                |
| ------------ | -------------------------------------------- |
| Bootstrap    | Core classes, like `java.lang.String`        |
| Platform     | Other JDK modules, like `java.sql`           |
| Application  | Your code and your libraries (the classpath) |
| Custom       | Whatever a server or framework needs         |

### Parent delegation

```mermaid
flowchart BT
  App["Application"] -->|asks parent first| Plat["Platform"]
  Plat -->|asks parent first| Boot["Bootstrap"]
```

- Before a class loader loads a class, it first asks its **parent**.
- It loads the class itself only if the parent cannot find it.
- So core classes like `String` always come from Bootstrap. Your code cannot replace them by mistake.

### Where custom class loaders are used

- **Tomcat** gives each web app its own class loader. So two apps can use different versions of the same library.
- **Spring DevTools** reloads your changed classes without a full restart.
- **Plugin systems**, like IntelliJ plugins, load each plugin separately.

## Memory areas

Each memory area has its own error when it is full. If you know the error, you know where to start.

| Area                   | What it stores                   | Error when it is full                    |
| ---------------------- | -------------------------------- | ---------------------------------------- |
| Stack (one per thread) | Method calls and local variables | `StackOverflowError`                     |
| Heap                   | All objects                      | `OutOfMemoryError: Java heap space`      |
| Metaspace              | Class information                | `OutOfMemoryError: Metaspace`            |
| Code cache             | Machine code made by the JIT     | Warning: "CodeCache is full"             |
| Direct memory          | NIO buffers outside the heap     | `OutOfMemoryError: Direct buffer memory` |

```mermaid
flowchart TB
  subgraph "JVM process memory"
    H["Heap: young + old generation"]
    M["Metaspace"]
    C["Code cache"]
    S["Thread stacks"]
    N["Direct (native) memory"]
  end
```

### Heap out of memory

There are two usual causes:

- A **memory leak**: objects are still referenced, so the GC cannot free them. Common examples are a cache with no size limit, listeners that are never removed, and a `ThreadLocal` that is never cleared.
- The heap is too small for the real load.

### Metaspace out of memory

- This usually means a **class loader leak**. Old classes stay in memory because something still points to their class loader.
- It often happens when an app is redeployed many times on the same server.

### Stack overflow

- This is almost always very deep or endless **recursion**. Each call adds a frame to the stack until there is no space left.

## Garbage collection

The **garbage collector (GC)** finds objects that nobody uses anymore and frees their memory. You never free memory yourself.

### The main trade-off

- **Throughput**: how much of the time the app spends on real work instead of GC.
- **Latency (pause time)**: how long the app stops while GC runs.
- You cannot get the best of both. Shorter pauses usually cost more CPU.

### Generations

- Most objects die young, for example temporary objects inside one request.
- So the heap is split into a **young generation** and an **old generation**.
- New objects go to the young generation. Cleaning it is cheap, because GC only copies the few live objects.
- Objects that survive several young GCs are **promoted** to the old generation. The old generation is cleaned less often.

### Garbage collectors

| Collector  | Main goal          | Typical pause        | Good fit for                          |
| ---------- | ------------------ | -------------------- | ------------------------------------- |
| Serial     | Simple             | Long                 | Very small apps and small containers  |
| Parallel   | Highest throughput | Long                 | Batch jobs where pauses do not matter |
| **G1**     | Balanced (default) | Usually under 200 ms | Most services                         |
| ZGC        | Very low latency   | Under 1 ms           | Low-latency APIs, very large heaps    |
| Shenandoah | Very low latency   | A few ms             | Same as ZGC (made by Red Hat)         |
| Epsilon    | No GC at all       | None                 | Performance tests and very short jobs |

G1 is the default on normal servers. On very small machines (1 CPU or less than about 2 GB of memory), the JVM picks Serial.

### How G1 works

- G1 splits the heap into many small **regions**, each 1 to 32 MB. A region can be young, old or free.
- It cleans the regions with the most garbage first, so pauses stay short and predictable. That is where the name comes from: **Garbage First**.
- You set a pause goal with `-XX:MaxGCPauseMillis` (default 200 ms). G1 tries to stay under it.
- An object bigger than half a region is **humongous**. Many humongous objects make G1 slower.

### ZGC and Shenandoah

- Both do most of their work **while the app is running**.
- ZGC pauses stay under 1 ms, even with a very large heap.
- The trade-off is more CPU usage and a bit less throughput than G1.
- Since Java 23, ZGC is generational by default. Java 25 added a generational mode for Shenandoah too.

### How to tune GC

1. Turn on GC logs first: `-Xlog:gc*:file=gc.log`.
2. Check how long the pauses are and how often they happen.
3. Change one setting at a time. Then measure again.

- **Long pauses:** look for humongous objects, or reduce the number of objects that stay alive.
- **Very frequent young GCs:** give the young generation more space.
- **Too many short-lived objects:** find the hot code that creates them and reduce them.

## JIT compilation

The JIT (Just-In-Time) compiler turns hot methods into machine code while the app is running.

### Tiered compilation

- **C1** compiles quickly but does basic optimisations. It is used first.
- **C2** compiles slowly but makes the fastest code. It is used for the hottest methods.

### Key C2 optimisations

- **Inlining:** copies a small method's code into the caller. This removes the cost of the method call.
- **Escape analysis:** if an object never leaves the method, the JVM may not create it on the heap. This means less work for GC.
- **Loop unrolling:** repeats the loop body to do fewer loop checks. The JVM can also use CPU instructions that work on many values at once.

### Why simple benchmarks are wrong

- The first runs use the interpreter, then C1, then C2. So early timings are too slow.
- Always warm up before you measure. Use **JMH**, the standard Java benchmark tool.

### Faster startup in new Java versions

- **AOT cache (Java 24 and 25):** you run the app once as a training run. The JVM saves loaded classes and method profiles to a file. The next start uses this file and warms up faster.
- **GraalVM Native Image:** compiles the whole app to machine code before it runs. Startup is very fast and memory use is low, and Spring Boot supports it. The trade-off is long build times and extra setup for reflection.

## The Java Memory Model

- When one thread changes a variable, another thread may **not** see the change right away. CPU caches and reordering can hide it.
- The **Java Memory Model (JMM)** has rules called **happens-before**. If A happens-before B, then B always sees what A did.

The main happens-before rules:

- Inside one thread, each line happens-before the next line.
- Releasing a lock happens-before the next time someone takes the same lock.
- Writing a `volatile` variable happens-before every later read of it.
- `Thread.start()` happens-before everything in the new thread.

Without these rules, sharing data between threads is not safe. The Multithreading topic covers this in more detail.

## Common mistakes

- **Adding more heap when GC is the bottleneck.** A bigger heap can make each pause longer. First reduce how many objects you create or keep.
- **Tuning GC without GC logs.** Without data, every change is a guess.
- **Treating a Metaspace OOM like a heap OOM.** They have different root causes and different fixes.
- **Not clearing `ThreadLocal` in thread pools.** Pool threads live a long time, so the values stay. This can leak memory, and even a whole class loader.
- **Calling `System.gc()` in production code.** It asks for a full GC. It is almost never the right fix.

## How to answer in the interview

_Q: What happens between `javac` and your code running as machine code?_
A: `javac` turns the source code into bytecode. At runtime, a class loader loads it and the verifier checks it. The interpreter runs it first, while the JVM counts which methods are hot. Then the JIT compiles hot methods, first with C1 and later with C2 for the fastest code.

_Q: Why does a Java service get faster after a few minutes?_
A: This is JIT warm-up. At startup, the code runs in the interpreter, which is slow. When methods become hot, the JIT turns them into fast machine code. In production, we can warm up an instance before it gets full traffic, and new Java versions can use an AOT cache to make this shorter.

_Q: How does generational GC keep GC cheap?_
A: Most objects die young, so new objects go into a small young generation. GC cleans it often and only copies the few live objects. So the cost depends on the live objects, not on the garbage. Objects that survive move to the old generation, which is cleaned less often.

_Q: When would you choose ZGC over G1?_
A: I choose ZGC when the service needs very short pauses, for example a low-latency API. ZGC pauses stay under 1 ms because it does most of its work while the app is running. The trade-off is more CPU usage and a bit less throughput. For a normal service I keep G1, and I only switch if the GC logs show the pauses are too long.

_Q: Your service crashes with `OutOfMemoryError: Java heap space`. How do you find the cause?_
A: First I make sure we get a heap dump, with `-XX:+HeapDumpOnOutOfMemoryError`. Then I open it in a tool like Eclipse MAT and check which objects keep the most memory. Most of the time it is a leak, like a cache with no limit or a list that only grows. If there is no leak, the heap is too small for the load, so I size it based on the real usage.

_Q: How would you debug a Metaspace OOM?_
A: Metaspace stores class information, so this usually means a class loader leak. I check if the number of loaded classes keeps growing, using class loading logs or a heap dump. A common cause is redeploying an app on the same server many times. Something still holds the old class loader, so its classes never get removed.

_Q: What is escape analysis, and why does it matter?_
A: Escape analysis is a JIT optimisation. It checks if an object can leave the method where it is created. If it cannot, the JVM may not create it on the heap at all. This means less GC work, so small temporary objects in hot code become almost free.

## Words to know

| Term           | Meaning                                                           |
| -------------- | ----------------------------------------------------------------- |
| Bytecode       | The code in a `.class` file. The JVM runs it.                     |
| Class loader   | Loads a class's bytecode into memory.                             |
| Heap           | The memory where all objects live.                                |
| Stack          | Memory for method calls and local variables. One per thread.      |
| Metaspace      | Memory for class information.                                     |
| Throughput     | How much of the time goes to real work instead of GC.             |
| Latency        | How long one operation, or one GC pause, takes.                   |
| Bottleneck     | The part that limits the speed of the whole system.               |
| Root cause     | The real reason for a problem, not just the symptom.              |
| Overhead       | The extra cost (CPU, memory, time) that something adds.           |
| Promotion      | Moving an object from the young to the old generation.            |
| JIT            | The compiler that turns hot methods into machine code at runtime. |
| Warm-up        | The time after startup, before hot code becomes machine code.     |
| Happens-before | A JMM rule that makes one thread's change visible to another.     |
