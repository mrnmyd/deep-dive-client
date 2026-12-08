# Scaling: partitioning, sharding, replication patterns

## In one line

When one database server cannot handle the load, you scale it step by step: a bigger server, caching, read replicas, partitioning, and finally sharding across many servers.

## Why interviewers ask this

- "The database is the bottleneck. What do you do?" is a very common system design follow-up.
- Interviewers want to hear the **order** of steps, from simple to complex, not "shard everything" on day one.
- Each step has trade-offs, like replication lag or cross-shard queries. Knowing them shows real experience.

## The scaling path

```mermaid
flowchart LR
  A["1. Fix queries + indexes"] --> B["2. Bigger server (vertical)"]
  B --> C["3. Connection pooling + caching"]
  C --> D["4. Read replicas"]
  D --> E["5. Partitioning"]
  E --> F["6. Sharding"]
```

Always start from the left. Each step to the right adds more complexity.

## Step 1 and 2: queries and vertical scaling

- First fix slow queries, missing indexes and N+1 problems. This is often enough.
- **Vertical scaling** means a bigger machine: more CPU, RAM and faster disks.
- It needs **no code change**, and one modern server can handle a lot of traffic.
- The limits: there is a maximum machine size, it gets expensive, and it is still a single point of failure.

## Step 3: connection pooling and caching

- Opening a DB connection is expensive. A **connection pool** (HikariCP in Spring Boot) reuses connections.
- A bigger pool is not always better. The database itself can handle only so many active queries. Too many connections cause more contention.
- With many app instances, the total connections can be too high. A proxy like **PgBouncer** shares connections between instances.
- A **cache** like Redis takes repeated reads away from the database (see the Caching topic).

## Step 4: read replicas

```mermaid
flowchart LR
  App["App"] -->|writes| P["Primary"]
  App -->|reads| R1["Replica 1"]
  App -->|reads| R2["Replica 2"]
  P -->|replication| R1
  P -->|replication| R2
```

- All **writes** go to the **primary**. The primary copies changes to **replicas**.
- **Reads** can go to the replicas. This works well because most apps read much more than they write.
- Replicas also help with failover: if the primary dies, a replica can be promoted.

### Replication lag

- Replication is usually **asynchronous**, so a replica can be a few milliseconds or seconds behind.
- Problem: a user updates their profile, the next read goes to a replica, and they see the old data.
- **Read-your-writes** fix: for a short time after a write, read that user's data from the primary.
- Never read from a replica when you need the latest value, like checking a balance before a payment.

## Step 5: partitioning

**Partitioning** splits one big table into smaller pieces **inside the same database server**.

| Type  | Split by           | Example                                 |
| ----- | ------------------ | --------------------------------------- |
| Range | A range of values  | One partition per month of `created_at` |
| List  | A list of values   | One partition per country               |
| Hash  | A hash of a column | Spread users evenly into 8 partitions   |

```sql
-- PostgreSQL: one partition per month.
CREATE TABLE orders (id bigint, created_at timestamptz, total numeric)
PARTITION BY RANGE (created_at);

CREATE TABLE orders_2026_12 PARTITION OF orders
FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
```

- **Partition pruning**: a query with `WHERE created_at >= '2026-12-01'` reads only the matching partitions.
- Deleting old data is fast: drop an old partition instead of a slow `DELETE`.
- The app still sees **one table**, so usually no code change is needed.
- Partitioning helps with very big tables, but it does **not** add more servers.

## Step 6: sharding

**Sharding** splits the data across **several database servers**. Each server (a **shard**) holds part of the rows.

```mermaid
flowchart TB
  App["App / routing layer"] -->|user_id hash = 0| S0["Shard 0"]
  App -->|user_id hash = 1| S1["Shard 1"]
  App -->|user_id hash = 2| S2["Shard 2"]
```

- Now writes scale too, not only reads.
- But it adds a lot of complexity, so do it **last**.

### Choosing a shard key

The **shard key** decides which shard a row goes to. A good key:

- Spreads data and traffic **evenly**, so no shard is a **hot spot**.
- Keeps data that is used together on the **same shard**. For example, shard by `customer_id`, so one customer's orders are all in one place.
- Is present in most queries, so the app knows which shard to ask.

Bad examples:

- `created_at`: all new writes go to the newest shard.
- `country`: one big country becomes a hot shard.

### Sharding strategies

| Strategy           | How it works                            | Trade-off                                                      |
| ------------------ | --------------------------------------- | -------------------------------------------------------------- |
| Hash-based         | `hash(key) % N`                         | Even spread, but adding a shard moves most data                |
| Consistent hashing | Keys and shards on a hash ring          | Adding a shard moves only a small part of the data             |
| Range-based        | Key ranges per shard (A–F, G–M…)        | Good for range queries; risk of hot ranges                     |
| Directory-based    | A lookup table maps each key to a shard | Very flexible; the directory must be fast and always available |

### What sharding makes hard

- **Cross-shard queries**: a query without the shard key must ask every shard and merge results.
- **Cross-shard transactions**: no simple ACID transaction across shards. You need sagas or two-phase commit.
- **Joins** across shards are not possible in the database. You join in the application, or copy data.
- **Unique IDs**: auto-increment does not work across shards. Use UUIDs or a Snowflake-style ID generator.
- **Resharding**: moving data when you add shards is slow and risky.

### Tools

- **Vitess** (MySQL) and **Citus** (PostgreSQL) add sharding and routing on top of normal databases.
- Many managed databases (like Amazon Aurora, Google Spanner, CockroachDB) handle scaling for you, at a higher cost.

## Replication patterns

| Pattern             | How it works                                           | Trade-off                                                  |
| ------------------- | ------------------------------------------------------ | ---------------------------------------------------------- |
| Leader-follower     | One leader takes writes; followers copy it             | Simple. Writes limited to one node                         |
| Multi-leader        | Several nodes take writes (for example one per region) | Write conflicts must be resolved                           |
| Leaderless (quorum) | Write to W nodes, read from R nodes, W + R > N         | No single leader; more complex reads (Cassandra, DynamoDB) |

### Synchronous vs asynchronous replication

- **Synchronous**: the primary waits until a replica confirms. No data loss on failover, but writes are slower.
- **Asynchronous**: the primary does not wait. Writes are fast, but the last few changes can be lost if the primary crashes.
- A common middle way: one synchronous replica, and the rest asynchronous.

## When NoSQL fits better

| Need                                      | Option                        |
| ----------------------------------------- | ----------------------------- |
| Very high write volume, simple key access | Cassandra, DynamoDB           |
| Flexible documents, changing schema       | MongoDB                       |
| Cache, sessions, counters, leaderboards   | Redis                         |
| Full-text search                          | Elasticsearch, OpenSearch     |
| Strong relations, transactions, reports   | Stay with PostgreSQL or MySQL |

- NoSQL databases scale out easily, but usually give up joins and multi-row transactions.
- Choose based on your **access patterns**, not on hype.

## CQRS (short)

- **CQRS (Command Query Responsibility Segregation)** uses separate models for writes and reads.
- Example: writes go to PostgreSQL, and events update a read-optimised copy in Elasticsearch for search.
- It scales reads very well, but the read side is **eventually consistent**.

## Common mistakes

- **Sharding too early.** Most systems are fine with indexes, caching and read replicas.
- **Reading from replicas right after a write.** Users see old data.
- **A shard key that creates hot spots**, like a timestamp.
- **Very large connection pools.** They overload the database instead of helping.
- **Ignoring cross-shard queries** during design. Later they become slow scatter-gather queries.
- **Using auto-increment IDs** in a sharded system.

## How to answer in the interview

_Q: The database is the bottleneck. How do you scale it?_
A: I go step by step, from simple to complex. First I fix slow queries and indexes, and check the connection pool. Then I add caching and read replicas, because most traffic is reads. If one table is huge, I partition it. I only shard when writes or data size are too much for one server, because sharding adds a lot of complexity.

_Q: What is replication lag, and how do you handle it?_
A: Replicas copy data from the primary asynchronously, so they can be slightly behind. A user might update something and then read old data from a replica. I handle it with read-your-writes: for a short time after a write, that user's reads go to the primary. For critical reads, like a balance check, I always read from the primary.

_Q: What is the difference between partitioning and sharding?_
A: Partitioning splits a big table into smaller pieces inside the same database server. It helps with query speed and deleting old data, and the app still sees one table. Sharding splits data across several servers, so it also scales writes and storage. But sharding brings cross-shard queries, transactions and resharding problems, so it is much more complex.

_Q: How do you choose a shard key?_
A: A good shard key spreads data and traffic evenly, so there are no hot shards. It should also keep data that is used together on the same shard, like all orders of one customer. And it should appear in most queries, so we can route each query to one shard. A timestamp is usually a bad key, because all new writes go to one shard.

_Q: Why use consistent hashing for sharding?_
A: With simple `hash % N`, adding one shard changes the result for almost every key, so most data must move. With consistent hashing, keys and shards sit on a hash ring, and a key belongs to the next shard on the ring. When I add a shard, only the keys in one part of the ring move. This makes scaling out much cheaper.

_Q: Synchronous or asynchronous replication?_
A: Synchronous replication waits for the replica to confirm each write, so no data is lost on failover, but writes are slower. Asynchronous replication is faster, but the last few writes can be lost if the primary crashes. Many systems use one synchronous replica for safety and the rest asynchronous for read scaling. The choice depends on how much data loss the business can accept.

## Words to know

| Term                    | Meaning                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| Vertical scaling        | A bigger machine.                                                  |
| Horizontal scaling      | More machines.                                                     |
| Primary / replica       | The node that takes writes / a copy used for reads.                |
| Replication lag         | How far behind a replica is.                                       |
| Read-your-writes        | A user always sees their own latest changes.                       |
| Partition pruning       | The database reads only the partitions a query needs.              |
| Shard / shard key       | One server's part of the data / the column that decides the shard. |
| Hot spot                | One shard or node that gets much more traffic than others.         |
| Consistent hashing      | A hashing method where adding a node moves only a few keys.        |
| Failover                | Switching to a replica when the primary fails.                     |
| Eventually consistent   | Copies become the same after a short delay.                        |
| Single point of failure | One part whose failure stops the whole system.                     |
