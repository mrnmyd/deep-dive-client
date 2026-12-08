# CAP, PACELC, consistency models: linearizable, sequential, eventual

## In one line

When you keep copies of data on several machines, the copies can disagree. CAP, PACELC and consistency models describe what readers may see, and what you give up to make them see more.

## Why interviewers ask this

- Every design with replicas or caches must say how fresh the reads are. Interviewers want a clear, correct choice for each feature.
- Many people repeat "CAP means pick 2 of 3". Interviewers use this topic to see if you really understand it.
- The right model changes the design: a bank balance and a like counter need very different storage.

## Replication in one minute

- **Replication** means keeping copies of the same data on several machines, called **replicas**.
- Replicas help with uptime (one can fail) and with read load (many can answer).
- With **synchronous** replication, a write waits until replicas confirm it. It is safer but slower.
- With **asynchronous** replication, a write returns before replicas have it. It is faster, but replicas can lag behind.

The time a replica is behind the leader is called **replication lag**.

## CAP

A **network partition** is when some machines cannot reach others, while all of them are still running. During a partition, a replicated system must choose:

- **Consistency (C):** every read sees the latest write. Some requests may get an error.
- **Availability (A):** every request gets an answer. Some answers may be old.

```mermaid
flowchart LR
  P{"Network partition"} -->|choose C| CP["Reject requests on the cut-off side. Data stays correct."]
  P -->|choose A| AP["Both sides keep answering. Data can differ. Merge later."]
```

### What CAP does not say

- It is **not** "pick any 2 of 3". Partitions happen in real networks, so you cannot opt out of P.
- The choice only matters **during** a partition. When the network is fine, you can have both C and A.
- Most databases let you choose per operation. So "this database is AP" is often too simple.
- The C in CAP means linearizable reads. It is **not** the C in ACID, which means the data follows your rules, like constraints.

| Usually leans to | Examples                                                     |
| ---------------- | ------------------------------------------------------------ |
| CP               | etcd, ZooKeeper, Postgres with synchronous replicas, Spanner |
| AP               | Cassandra and DynamoDB with default settings, DNS            |

### What AP systems do when the network heals

Both sides may have accepted different writes for the same key. The system must merge them:

- **Last write wins (LWW):** keep the write with the newest timestamp. It is simple, but it silently drops the other write.
- **CRDTs:** special data types, like counters and sets, that always merge without conflicts.
- **App-level merge:** keep both versions and let the app or the user decide.

## PACELC

**PACELC** adds the normal case to CAP:

- **If there is a Partition (P):** choose Availability (A) or Consistency (C).
- **Else (E), in normal running:** choose Latency (L) or Consistency (C).

This matters more in daily work, because partitions are rare but every write pays for its choice. Waiting for replicas gives consistency but adds latency. Not waiting is fast, but readers may see old data.

| System                         | PACELC | Meaning                                         |
| ------------------------------ | ------ | ----------------------------------------------- |
| Cassandra, DynamoDB (defaults) | PA/EL  | Stays up during a partition; fast, may be stale |
| Postgres with sync replication | PC/EC  | Correct reads; writes wait for a replica        |
| Spanner                        | PC/EC  | Correct reads everywhere; writes pay latency    |

## Consistency models

A **consistency model** is a promise about what a read can return. Stronger models are easier to reason about, but they cost latency and availability.

```mermaid
flowchart TD
  L["Linearizable (strongest)"] --> S["Sequential"]
  S --> C["Causal"]
  C --> R["Read-your-writes and monotonic reads"]
  R --> E["Eventual (weakest)"]
```

| Model            | Promise                                                                      | Example                                       |
| ---------------- | ---------------------------------------------------------------------------- | --------------------------------------------- |
| Linearizable     | Acts like one copy. A read sees every write that finished before it started. | etcd, Spanner, reads from the Postgres leader |
| Sequential       | Everyone sees the same order of writes, but it may lag real time             | ZooKeeper reads                               |
| Causal           | If B depends on A, everyone sees A before B                                  | Comment replies, chat threads                 |
| Read-your-writes | You always see your own writes                                               | Profile edits                                 |
| Monotonic reads  | You never see data go back in time                                           | Reading from one replica                      |
| Eventual         | If writes stop, all copies become the same                                   | DNS, like counters, search indexes            |

### Linearizable

The system acts as if there is **one copy** of the data. Once a write finishes, every later read, from any client, sees it.

```mermaid
sequenceDiagram
  participant A as Client A
  participant S as System
  participant B as Client B
  A->>S: write x = 5
  S-->>A: ok
  B->>S: read x
  S-->>B: 5 (must see A's write)
```

You need it for locks, leader election, unique usernames and account balances. The cost is that reads go to the leader or need a quorum. So reads are slower, and they fail if the majority cannot be reached.

### Sequential

All clients see writes in the **same order**. But that order does not have to match real time, so a read can still be a little behind.

ZooKeeper writes are linearizable, but its normal reads are only sequential. Call `sync()` first if you need the latest value.

### Causal

If one write **depends on** another, everyone sees them in that order. A reply always appears after the message it answers. Writes that are not related can appear in any order.

### Eventual

Replicas may return different values for a while. If writes stop, they all end up with the same value.

```mermaid
sequenceDiagram
  participant A as Client
  participant R1 as Replica 1
  participant R2 as Replica 2
  A->>R1: write x = 5
  R1-->>A: ok
  A->>R2: read x
  R2-->>A: old value (5 arrives later)
```

It is cheap, fast and always available. It fits data where a few seconds of staleness is fine: counters, feeds, search and recommendations.

### Read-your-writes

Users expect to see their own changes at once, even if other replicas lag. Ways to do it:

- Read from the leader for a few seconds after the user writes.
- Store the version of the user's last write in the session. Read only from a replica that has reached that version.
- Send the user's reads to the same replica that took the write.

## Quorums

Systems like Cassandra let you choose how many replicas must answer:

- **N** is the number of replicas, for example 3.
- **W** is how many must confirm a write.
- **R** is how many must answer a read.
- If **R + W > N**, every read set overlaps the last write set. So a read sees the latest confirmed write.

With N = 3, `QUORUM` means 2. `QUORUM` writes and `QUORUM` reads give R + W = 4, which is more than 3.

This is strong, but it is **not fully linearizable**. Failed writes and timing cases can still show odd results. For a real compare-and-set, Cassandra uses **lightweight transactions**, which run Paxos.

## Choosing per feature

| Feature                  | Model                        | Why                                    |
| ------------------------ | ---------------------------- | -------------------------------------- |
| Money transfer           | Linearizable (one leader)    | Money must not appear or disappear     |
| Stock reservation        | Linearizable for the counter | You must not sell more than you have   |
| Unique username          | Linearizable                 | Two users must not get the same name   |
| Profile edit             | Read-your-writes             | Users must see their own change        |
| Chat in one conversation | Causal                       | Replies must come after their messages |
| Like counter, view count | Eventual                     | Being off by a few for seconds is fine |
| Search results, feeds    | Eventual                     | Some lag is normal and cheap           |

In an interview, choose per feature, not for the whole system. Most designs mix models.

## Clocks and ordering

- Server clocks drift, even with NTP. So "newest timestamp wins" can drop a write that was really later.
- **Logical clocks** order events by cause, not by time. Lamport clocks and vector clocks are examples.
- Google Spanner uses atomic clocks and GPS to bound clock error to a few milliseconds. It waits out that error before it commits, which gives a correct global order.

## Common mistakes

- **Saying "CAP means pick 2 of 3".** Partitions will happen. The real choice is C or A during a partition.
- **Mixing up the C in CAP and the C in ACID.** One is about replicas agreeing, the other is about data rules.
- **Calling a whole database "AP" or "CP".** Most let you choose per request, for example with consistency levels.
- **Trusting wall clocks for order.** Clock drift breaks last-write-wins.
- **One model for the whole system.** Use strong consistency only where the feature needs it.
- **Forgetting replication lag in the UI.** A user saves, the page reloads from a replica, and the change seems lost.

## How to answer in the interview

_Q: What does the CAP theorem really say?_
A: It says that during a network partition, a replicated system must choose between consistency and availability. With consistency, the cut-off side rejects some requests so data stays correct. With availability, both sides keep answering, and the data may differ until the network heals. It is not "pick 2 of 3", because partitions happen, and when there is no partition you can have both.

_Q: Why is PACELC more useful than CAP in practice?_
A: Partitions are rare, but every single write pays for its replication choice. PACELC says that, even without a partition, you trade latency against consistency. If a write waits for replicas, reads are consistent but writes are slower. If it does not wait, it is fast, but readers may see old data.

_Q: What is the difference between linearizable and eventual consistency?_
A: Linearizable means the system acts like one copy: after a write finishes, every reader sees it. I need that for locks, unique names and balances. Eventual means replicas can differ for a while, but they agree once writes stop. It is cheaper and always available, so I use it for counters, feeds and search.

_Q: How do you give a user read-your-writes consistency with read replicas?_
A: After a user writes, I send that user's reads to the leader for a short time. A more exact way is to store the version of the user's last write in the session. Then I read only from a replica that has reached that version, or I fall back to the leader. Other users can still read from any replica.

_Q: What does R + W > N give you?_
A: N is the number of replicas, and W and R are how many must confirm a write and answer a read. If R plus W is more than N, every read overlaps the last write, so it sees the latest confirmed value. With three replicas, quorum reads and writes use two each. It is strong, but it is not fully linearizable, so for compare-and-set I use a consensus-based operation.

_Q: How would you choose consistency for an e-commerce system?_
A: I choose per feature. Stock reservation and payments need strong consistency, so they go through a single leader or a transaction. Cart and profile edits need read-your-writes. Product reviews, view counts and search can be eventual, because a few seconds of lag is fine there.

_Q: Why is last-write-wins risky?_
A: It decides the winner by timestamp, and server clocks drift. So a write that really came later can lose, and it is dropped without any error. It is fine for data where losing a rare update does not matter. For important data, I use a single leader, version checks or CRDTs instead.

## Words to know

| Term                 | Meaning                                                          |
| -------------------- | ---------------------------------------------------------------- |
| Replica              | A copy of the data on another machine.                           |
| Replication lag      | How far a replica is behind the leader.                          |
| Network partition    | Machines are running but cannot reach each other.                |
| Availability         | Every request gets a non-error answer.                           |
| Consistency (CAP)    | Every read sees the latest write.                                |
| Linearizable         | The system behaves like one copy of the data.                    |
| Eventual consistency | Copies may differ for a while, then become the same.             |
| Causal consistency   | Related events are seen in the right order by everyone.          |
| Read-your-writes     | A user always sees their own changes.                            |
| Quorum               | The minimum number of replicas that must agree.                  |
| Last write wins      | Keep the write with the newest timestamp; drop the other.        |
| CRDT                 | A data type whose copies can always be merged without conflicts. |
| Clock drift          | Server clocks slowly moving apart from each other.               |
| Trade-off            | What you give up to get something else.                          |
| Latency              | How long one request takes.                                      |
