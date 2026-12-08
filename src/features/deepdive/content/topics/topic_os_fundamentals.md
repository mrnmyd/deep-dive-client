# OS fundamentals: processes vs threads, virtual memory, paging, scheduling, context switches, IPC

## In one line

The operating system (OS) shares the hardware between programs. It runs processes and threads, and gives each process its own memory. It also decides who uses the CPU, and lets processes talk to each other.

## Why interviewers ask this

- OS ideas explain many production problems: too many threads, memory limits in containers, slow disks and "too many open files".
- They are the base for JVM topics like threads, virtual threads, the heap and garbage collection.
- Interviewers use short questions, like "process or thread?", to check how deep your fundamentals go.

## What the OS does

```mermaid
flowchart TB
  A["Applications (user space)"] --> SC["System calls"]
  SC --> K["Kernel"]
  K --> CPU["CPU scheduling"]
  K --> MEM["Memory management"]
  K --> FS["File systems"]
  K --> NET["Networking"]
  K --> HW["Hardware: CPU, RAM, disk, network card"]
```

- The **kernel** is the core of the OS. It runs with full access to the hardware.
- Normal programs run in **user space** with limited rights.
- To open a file, send data or start a process, a program makes a **system call**. The CPU then switches into the kernel and back. This switch has a small cost.

## Processes and threads

- A **process** is a running program with its own memory, open files and settings.
- A **thread** is one path of execution inside a process. It has its own stack and registers, but shares the process's memory.

```mermaid
flowchart LR
  subgraph PA["Process A"]
    MA["Memory: heap, code, globals"]
    T1["Thread 1: stack"]
    T2["Thread 2: stack"]
  end
  subgraph PB["Process B"]
    MB["Separate memory"]
    T3["Thread 1: stack"]
  end
```

| Point             | Process                                  | Thread                                   |
| ----------------- | ---------------------------------------- | ---------------------------------------- |
| Memory            | Its own; isolated                        | Shared with other threads in the process |
| Cost to create    | Higher                                   | Lower                                    |
| Switching cost    | Higher (memory map changes)              | Lower (same memory map)                  |
| Talking to others | Needs IPC: pipes, sockets, shared memory | Reads and writes shared memory directly  |
| If it crashes     | Other processes keep running             | Often the whole process dies             |
| Safety            | The OS protects memory                   | You must synchronise access yourself     |

- Use **processes** for isolation. Chrome runs tabs in separate processes. Postgres runs one process per connection.
- Use **threads** to share data cheaply. A Spring Boot app is one JVM process with many threads.

### Creating a process on Linux

```c
// fork() copies the process; exec replaces the copy with a new program
pid_t pid = fork();
if (pid == 0) {
    execvp("ls", args);          // child: become "ls"
} else {
    waitpid(pid, &status, 0);    // parent: wait for the child
}
```

`fork()` is fast because of **copy-on-write**. Parent and child share the same memory pages until one of them writes. Only then does the kernel copy that page.

## Kernel threads and virtual threads

| Model | How it works                                   | Examples                            |
| ----- | ---------------------------------------------- | ----------------------------------- |
| 1:1   | Each language thread is one kernel thread      | Java platform threads               |
| M:N   | Many light threads run on a few kernel threads | Java virtual threads, Go goroutines |

- A platform thread has a large stack, often about 1 MB reserved, and the kernel schedules it. Thousands are fine; a million is not.
- A **virtual thread** (Java 21+) is managed by the JVM. When it blocks on I/O, the JVM parks it and uses the kernel thread for other work.
- Since Java 24, a virtual thread inside a `synchronized` block no longer **pins** its carrier thread while it waits. This removed the most common virtual-thread problem.

Virtual threads help with many waiting tasks, like I/O-heavy web requests. They do not make CPU-heavy work faster.

## Virtual memory

Each process sees its own large, continuous range of addresses, called its **virtual address space**. The OS maps these addresses to real memory in fixed-size blocks called **pages**, usually 4 KB.

```mermaid
flowchart LR
  V["Virtual addresses of a process"] --> PT["Page table"]
  PT --> R["Physical RAM pages"]
  PT -.->|page fault| D["Disk: swap or file"]
```

Why virtual memory exists:

- **Isolation:** a process cannot read or write another process's memory.
- **Lazy allocation:** the OS gives real memory only when a page is first used.
- **Sharing:** shared libraries are loaded once and mapped into many processes.
- **Files as memory:** `mmap` maps a file into the address space and loads pages on demand.

### The TLB

- Every memory access needs a translation from a virtual to a physical address.
- Walking the page table each time would be slow. So the CPU caches recent translations in the **TLB (translation lookaside buffer)**.
- A TLB hit is almost free. A miss needs a page table walk, which costs much more.
- **Huge pages** (2 MB instead of 4 KB) cover more memory per TLB entry. Large JVM heaps and databases can benefit from them.

### Page faults

A **page fault** happens when a process touches a page that is not mapped right now.

| Type    | What happened                                           | Cost                                           |
| ------- | ------------------------------------------------------- | ---------------------------------------------- |
| Minor   | The page is in RAM, but not mapped for this process yet | Small                                          |
| Major   | The page must be read from disk                         | Large: disk speed                              |
| Invalid | The address is not allowed                              | The process gets `SIGSEGV` and usually crashes |

Many major faults mean memory pressure. The system is **swapping**: moving pages between RAM and disk, and latency becomes very bad.

Most servers run with little or no swap and rely on memory limits.

### Memory layout of a process

```mermaid
flowchart TB
  S["Stack: one per thread, grows down"] --> F["Free space, shared libraries, mmap"]
  F --> H["Heap: grows up; the JVM heap lives here"]
  H --> D["Data: global variables"]
  D --> C["Code"]
```

For a Java app, the process uses more memory than `-Xmx`. It also needs metaspace, thread stacks, the JIT code cache and direct buffers. Leave room for these under a container's memory limit.

## CPU scheduling

The **scheduler** decides which thread runs on which CPU core, and for how long.

- Linux used the **CFS** (Completely Fair Scheduler) for many years. Since kernel 6.6 (2023), the default is **EEVDF**. It is still "fair", but gives better latency to tasks that need short bursts of CPU.
- **Nice values** (-20 to 19) give a thread a bigger or smaller share.
- **Real-time policies** (`SCHED_FIFO`, `SCHED_RR`) always run before normal threads. Use them only for special cases.
- **CPU affinity** (`taskset`) pins a thread to certain cores.

### CPU limits in containers

Containers use **cgroups** to limit CPU:

- A **CPU request** (weight) sets the share a container gets when the CPU is busy.
- A **CPU limit** (quota) is a hard cap per time period. When the container uses its quota, it is **throttled** until the next period, even if the node has idle CPU.

Throttling shows up as sudden latency spikes. Check the `nr_throttled` counter in the container's cgroup stats.

## Context switches

A **context switch** is when a CPU core stops running one thread and starts another.

```mermaid
flowchart LR
  S["Save registers of thread A"] --> M["Switch memory map (if new process)"]
  M --> L["Load registers of thread B"]
  L --> R["Run thread B"]
```

- **Direct cost:** saving and loading CPU state, usually a few microseconds or less.
- **Indirect cost:** thread B's data is not in the CPU caches yet, so it runs slower for a while. This is often the bigger cost.
- Switching between processes costs more than between threads, because the memory map changes.

What this means for you:

- Thousands of busy threads spend much CPU on switching, not on work.
- For CPU-heavy work, use about one thread per core.
- For I/O-heavy work, use more threads, or virtual threads, which block without holding a kernel thread.
- Check switch rates with `vmstat` (the `cs` column) or `pidstat -w`.

## Inter-process communication (IPC)

Processes do not share memory by default. They talk through channels that the OS provides.

| Mechanism          | Use                                                        |
| ------------------ | ---------------------------------------------------------- |
| Pipe               | One-way stream between related processes, like `a \| b`    |
| Unix domain socket | Fast two-way channel on the same machine                   |
| TCP socket         | Communication between machines, or local services          |
| Shared memory      | Fastest; both processes map the same pages, and need locks |
| Signal             | A small notification, like `SIGTERM` ("please stop")       |
| Message queue      | Messages buffered by the kernel                            |

Most services talk over sockets. Shared memory is used where speed matters most. Postgres, for example, keeps its shared buffer cache in shared memory.

### Signals in practice

- `SIGTERM` asks a process to stop. Kubernetes sends it before it kills a pod, so your app should shut down gracefully.
- `SIGKILL` stops a process at once. It cannot be caught.
- The kernel's **OOM killer** sends `SIGKILL` when memory runs out. That is why an `OOMKilled` pod has no chance to clean up.

## File descriptors and I/O

- Every open file, socket or pipe is a **file descriptor**: a small number in a table for each process.
- The limit is set with `ulimit -n`. When it is reached, you get "Too many open files". Busy servers need a high limit, and code must close what it opens.
- Normal reads and writes go through the **page cache** in RAM. A repeated read is fast, and a write returns before the data is on disk.
- `fsync()` forces the data to disk. Databases call it on commit, so committed data survives a power loss. It is slow, so they batch commits.
- **`io_uring`** is a newer Linux interface for fast asynchronous I/O with fewer system calls.

## Tools to investigate

| Question                | Tool                                   |
| ----------------------- | -------------------------------------- |
| Who uses the CPU?       | `top`, `htop`, `pidstat`               |
| Memory and swapping?    | `free`, `vmstat`, `/proc/<pid>/status` |
| Disk busy?              | `iostat`, `iotop`                      |
| Which system calls?     | `strace -p <pid>`                      |
| Where does CPU time go? | `perf`, async-profiler for Java        |
| Open files and sockets? | `lsof -p <pid>`, `ss -tanp`            |

## Common mistakes

- **One platform thread per connection at high scale.** Thousands of threads waste memory and CPU. Use pools or virtual threads.
- **`-Xmx` equal to the container limit.** The JVM needs memory outside the heap, so the container is OOMKilled.
- **Tight CPU limits on latency-critical services.** Throttling adds latency spikes even on idle nodes.
- **Not closing files or sockets.** The process hits its file descriptor limit.
- **Assuming a write is on disk.** Without `fsync`, a crash can lose recent writes.
- **Ignoring `SIGTERM`.** The app is killed mid-request during every deploy.

## How to answer in the interview

_Q: What is the difference between a process and a thread?_
A: A process is a running program with its own memory and resources, isolated from other processes. A thread runs inside a process and shares its memory with the other threads. Threads are cheaper to create and switch, and they can share data directly, but they need synchronisation. I use processes for isolation and threads for cheap sharing, like the many request threads in one JVM.

_Q: What is virtual memory, and why does it exist?_
A: Each process sees its own address space, and the OS maps it to physical RAM in pages. This isolates processes, so one cannot touch another's memory. It also lets the OS give memory only when it is used, share libraries, and map files into memory. The CPU caches address translations in the TLB, so it stays fast.

_Q: What is a context switch, and why is it expensive?_
A: It is when a CPU core stops one thread and starts another. The direct cost is saving and loading registers. The bigger cost is that the new thread's data is not in the CPU caches yet, so it runs slowly at first. With too many busy threads, the CPU spends a lot of time switching instead of working.

_Q: What happens on a page fault?_
A: The process touched a page that is not mapped right now, so the CPU hands control to the kernel. For a minor fault, the page is already in RAM and the kernel just maps it, which is quick. For a major fault, the kernel must read the page from disk, which is slow. If the address is not valid at all, the process gets a segmentation fault.

_Q: How does Linux schedule threads?_
A: The default scheduler gives each runnable thread a fair share of CPU time, weighted by its nice value. Since kernel 6.6, that scheduler is EEVDF, which replaced CFS and improves latency for short tasks. Real-time policies run before normal threads. In containers, cgroups add CPU weights and quotas on top of this.

_Q: Why can a container get throttled when the node has free CPU?_
A: A CPU limit is a quota per time period, for example 100 ms of CPU every 100 ms. If the container's threads use the quota early in the period, they must wait until the next period starts. That happens even if other cores are idle. It shows up as latency spikes, so for latency-critical services I often set CPU requests but no CPU limit.

_Q: Why do Java virtual threads matter?_
A: Platform threads map one-to-one to kernel threads, so each one is expensive, and we can only have thousands. Virtual threads are managed by the JVM, and a blocked one does not hold a kernel thread. So a server can handle many more concurrent blocking requests with simple code. They help I/O-heavy work, not CPU-heavy work.

_Q: What does `fsync` do, and why does it matter?_
A: A normal write goes to the page cache in RAM and returns before the data is on disk. `fsync` forces the data for that file to disk, so it survives a crash or power loss. Databases call it when a transaction commits. It is slow compared with a memory write, so databases group several commits into one `fsync`.

## Words to know

| Term            | Meaning                                                              |
| --------------- | -------------------------------------------------------------------- |
| Kernel          | The core of the OS, with full access to the hardware.                |
| System call     | A request from a program to the kernel.                              |
| Process         | A running program with its own memory.                               |
| Thread          | A path of execution inside a process.                                |
| Virtual thread  | A light Java thread managed by the JVM, not the kernel.              |
| Virtual memory  | Each process's own address space, mapped to RAM by the OS.           |
| Page            | A fixed-size block of memory, usually 4 KB.                          |
| Page fault      | Touching a page that is not mapped right now.                        |
| TLB             | A CPU cache of recent address translations.                          |
| Swap            | Disk space used when RAM is full.                                    |
| Scheduler       | The part of the kernel that decides which thread runs.               |
| Context switch  | Stopping one thread on a CPU core and starting another.              |
| cgroup          | A Linux feature that limits CPU and memory for a group of processes. |
| Throttling      | Pausing a container that used up its CPU quota.                      |
| IPC             | Ways for processes to communicate.                                   |
| File descriptor | A number that stands for an open file, socket or pipe.               |
| Page cache      | File data the kernel keeps in RAM.                                   |
