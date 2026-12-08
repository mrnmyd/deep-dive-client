# Caching: Redis data types, invalidation strategies, LRU/LFU

## In one line

A cache keeps a copy of data in a faster place, so you do not load it from the slow source every time. The trade-off is that the copy can be old (**stale**).

## Why interviewers ask this

- Almost every system design uses a cache. The interviewer wants to know which kind, where, and how you keep it correct.
- Caches cause real outages: stale data, empty caches after a deploy, and a database that falls over when many keys expire.
- Redis is in most backend stacks, so they expect you to know its data types.

## Where caches sit

```mermaid
flowchart LR
  Browser["Browser cache"] --> CDN["CDN"]
  CDN --> App["App server"]
  App --> Local["Local cache (Caffeine)"]
  Local -. miss .-> Redis["Shared cache (Redis)"]
  Redis -. miss .-> DB[("Database")]
```

| Layer                     | Typical latency | Shared by             | Good for                           |
| ------------------------- | --------------- | --------------------- | ---------------------------------- |
| Browser                   | 0 ms            | One user              | Static files, that user's own data |
| CDN                       | Under 50 ms     | All users in a region | Static files, public API responses |
| Local (in the app)        | Microseconds    | One app instance      | Small, very hot, mostly-read data  |
| Shared (Redis, Memcached) | Under 1 ms      | All app instances     | Sessions, query results, counters  |
| Database                  | 1–100 ms        | Everyone              | The **source of truth**            |

Large systems often use two levels. A small local cache holds the hottest keys, and Redis holds the rest.

## Redis

**Redis** is an in-memory data store. One main thread runs all commands, so each command is **atomic**: no other command runs in the middle of it. Most commands finish in well under 1 ms.

- Redis can save data to disk with snapshots (**RDB**) or a log of writes (**AOF**). But it is a cache first, not a main database.
- **Valkey** is an open-source fork of Redis from 2024, run by the Linux Foundation. Most cloud providers offer it, and it uses the same commands.

### Data types

| Type        | Main commands                  | Typical use                           |
| ----------- | ------------------------------ | ------------------------------------- |
| String      | `GET`, `SET`, `INCR`, `EXPIRE` | Cached values, counters, JSON         |
| Hash        | `HGET`, `HSET`, `HGETALL`      | An object with fields, like a user    |
| List        | `LPUSH`, `RPOP`, `LRANGE`      | Simple queues, recent activity        |
| Set         | `SADD`, `SISMEMBER`, `SINTER`  | Tags, unique visitors, membership     |
| Sorted set  | `ZADD`, `ZRANGE`, `ZINCRBY`    | Leaderboards, items ordered by time   |
| Stream      | `XADD`, `XREADGROUP`, `XACK`   | Event log with consumer groups        |
| Pub/Sub     | `PUBLISH`, `SUBSCRIBE`         | Live messages. No history, no replay. |
| HyperLogLog | `PFADD`, `PFCOUNT`             | Count unique items, about 0.8% error  |
| Bitmap      | `SETBIT`, `BITCOUNT`           | One bit per user, like "active today" |
| Geo         | `GEOADD`, `GEOSEARCH`          | Find places near a point              |

```redis
# Common Redis commands for caching, counters and leaderboards
GET user:42
SET user:42 "{json}" EX 300            # cache for 5 minutes
INCR page:home:views                   # atomic counter
SET lock:order-123 "owner-xyz" NX EX 10  # simple lock: only if not set
ZADD leaderboard 250 "bob"
ZRANGE leaderboard 0 9 REV WITHSCORES  # top 10
```

### Redis Cluster

- Redis Cluster splits keys across many nodes. There are 16,384 **hash slots**, and each node owns some of them.
- A command with many keys works only if all keys are in the same slot.
- A **hash tag** forces keys into one slot: `{user:42}:cart` and `{user:42}:orders` hash only the part in braces.

## Caching patterns

### Cache-aside

The **app** talks to both the cache and the database. This is the most common pattern.

1. Read from the cache.
2. On a miss, read from the database.
3. Put the value in the cache with a TTL, then return it.
4. On a write, update the database, then **delete** the cache key.

### Read-through

The **cache library** loads the value on a miss, not your code. You give it a loader function once. Caffeine's `LoadingCache` works this way.

The difference is who loads the data:

- In cache-aside, your code checks the cache and calls the database itself.
- In read-through, your code only calls the cache. The cache calls the loader.

```java
// Read-through: Caffeine calls the loader on a miss, once per key
LoadingCache<Long, User> users = Caffeine.newBuilder()
    .maximumSize(10_000)
    .expireAfterWrite(Duration.ofMinutes(5))
    .build(id -> userRepository.findById(id).orElse(null));

User user = users.get(42L);   // many threads asking for 42 share one load
```

### Write patterns

```mermaid
flowchart LR
  subgraph WT["Write-through"]
    A1["App"] --> A2["Cache"] --> A3[("DB")]
  end
  subgraph WB["Write-back"]
    B1["App"] --> B2["Cache"] -.->|later| B3[("DB")]
  end
```

| Pattern       | How a write works                           | Risk                                                |
| ------------- | ------------------------------------------- | --------------------------------------------------- |
| Cache-aside   | Write the DB, then delete the cache key     | A short window where a reader can put old data back |
| Write-through | Write the cache and the DB together         | Slower writes                                       |
| Write-around  | Write only the DB. The cache fills on read. | The first read after a write is a miss              |
| Write-back    | Write the cache. Save to the DB later.      | Data loss if the cache crashes                      |
| Refresh-ahead | Reload popular keys before they expire      | Wasted work on keys nobody reads                    |

Most problems come from wrong invalidation, not from the pattern itself.

## Invalidation

Invalidation means removing or updating the cached copy when the real data changes.

- **TTL only:** data can be stale for up to the TTL. This is the simplest option. Use it when a little staleness is fine.
- **Delete on write:** the app deletes the key after it updates the database. Delete, do not update, so two writers cannot leave the wrong value.
- **Versioned keys:** store `user:42:v17`. A write increases the version, and old keys expire through their TTL.
- **Broadcast:** the writer publishes "user 42 changed". Each app instance then clears its local cache.
- **Change data capture (CDC):** a tool like Debezium reads the database log and deletes the keys. This catches every write, even ones from other services.

### The cache-aside race

1. Reader A misses the cache and reads the old value from the database.
2. Writer B updates the database and deletes the key.
3. Reader A now puts the **old** value into the cache.

A short TTL limits how long this lasts. Some teams also delete the key a second time, a few hundred milliseconds after the write.

## Cache stampede

A **cache stampede** (also called thundering herd) happens when a hot key expires. Many requests miss at the same moment, and all of them hit the database.

```mermaid
flowchart LR
  E["Hot key expires"] --> M["1,000 requests miss"]
  M --> D["1,000 DB queries"]
  D --> S["DB slows down"]
  S --> L["Cache stays empty longer"]
```

How to prevent it:

1. **Single-flight:** only one request loads the key. The others wait for its result. Caffeine's `LoadingCache` does this for you.
2. **TTL jitter:** add a random part to each TTL, like `300 + random(0, 60)` seconds. Then keys do not all expire together.
3. **Early refresh:** reload a hot key a little before it expires.
4. **Stale-while-revalidate:** serve the old value while one worker loads the new one.
5. **Negative caching:** cache "not found" for a short time. This stops repeated misses for keys that do not exist.

## Eviction

**Eviction** means removing keys when the cache is full.

| Policy    | What it removes                           | Good fit for                 |
| --------- | ----------------------------------------- | ---------------------------- |
| LRU       | The key that was used least recently      | Most workloads               |
| LFU       | The key that is used least often          | Stable popular items         |
| TTL       | Keys that are past their expiry time      | Time-limited data            |
| Random    | Any key                                   | Cheap, and often good enough |
| W-TinyLFU | LFU with a filter for new keys (Caffeine) | Best hit rate in most tests  |

- Redis uses `maxmemory` and `maxmemory-policy`, for example `allkeys-lru` or `allkeys-lfu`.
- On self-managed Redis, the default policy is `noeviction`. When memory is full, writes fail with an error. For a cache, set a real policy.
- Redis LRU and LFU are approximate. Redis checks a small sample of keys and removes the best one from the sample.

## Hot keys

A **hot key** is one key that gets a huge share of the traffic, like a celebrity profile. It overloads the one Redis node that owns it.

- Put a small local cache in front of Redis for that key.
- Read from replicas, if slightly old data is fine.
- Copy the value to `key:1` … `key:N` and read a random copy. The trade-off is N writes on each change.

## Distributed locks

- `SET lock:x owner NX EX 10` gives a simple lock that expires after 10 seconds.
- **Redlock** runs this on several Redis nodes. But clock jumps and long GC pauses can break it.
- If a lock protects money or correctness, use a **fencing token**: a number that grows with each lock. The database rejects writes with an old token.
- For strong locks, use a consensus system like etcd or ZooKeeper. Redis locks are fine when running a job twice is only wasted work.

## Common mistakes

- **Caching data with no invalidation plan.** Users see old data until someone restarts the cache.
- **No eviction policy.** Redis fills up and starts rejecting writes.
- **The same TTL for every key.** Keys loaded together expire together and cause a stampede.
- **Mixing up personal and public data.** Caching one user's response under a shared key leaks data to other users.
- **Treating Redis as the database.** It can lose recent writes on a crash. Keep the source of truth in a real database.
- **No limit on the number of keys.** A cache keyed by free user input grows without limit.

## How to answer in the interview

_Q: What is the difference between cache-aside and read-through?_
A: In both, a miss loads the value from the database and stores it in the cache. In cache-aside, my code does this: it checks the cache, calls the database, and fills the cache. In read-through, my code only calls the cache, and the cache calls a loader function. Caffeine's `LoadingCache` is read-through, and it also makes sure only one thread loads each key.

_Q: How would you stop a cache stampede?_
A: I use a few defences together. Single-flight makes sure only one request loads a key while the others wait. TTL jitter stops many keys from expiring at the same second. For very hot keys, I refresh them early or serve the stale value while one worker reloads it.

_Q: On a write, why delete the cache key instead of updating it?_
A: If two writers update the cache, they can finish in the wrong order and leave the old value. Deleting is safe, because the next read loads the current value from the database. There is still a small race with a slow reader, so I keep a TTL as a safety net. For important data, I use change data capture to delete keys from the database log.

_Q: When would you use write-through or write-back?_
A: I use write-through when reads must see fresh data right after a write. The trade-off is slower writes, because each write goes to two places. Write-back is faster, because the database is updated later. But data can be lost if the cache crashes, so I only use it for things like counters.

_Q: How does Redis decide what to evict?_
A: When memory reaches `maxmemory`, Redis uses `maxmemory-policy`. On self-managed Redis the default is `noeviction`, so writes fail when memory is full. For a cache I set `allkeys-lru` or `allkeys-lfu`. Redis eviction is approximate, because it samples a few keys instead of tracking all of them.

_Q: One Redis key gets most of the traffic. What do you do?_
A: First I confirm it with Redis's hot key tools or the client metrics. Then I add a small local cache on each app server, with a short TTL, in front of that key. If that is not enough, I read from replicas or copy the value to several keys. Copies make writes more expensive, so I only use them for keys that rarely change.

_Q: Is a Redis lock safe for a payment?_
A: Not on its own. A GC pause or a clock jump can let two workers believe they both hold the lock. For a payment, I make the operation idempotent and use a fencing token or a database constraint. A Redis lock is fine to avoid duplicate work, but correctness must not depend on it.

## Words to know

| Term             | Meaning                                                              |
| ---------------- | -------------------------------------------------------------------- |
| Cache hit / miss | The value was / was not in the cache.                                |
| Stale data       | A cached copy that is older than the real data.                      |
| Source of truth  | The one place that holds the correct data, usually the database.     |
| TTL              | How long a key stays before it expires.                              |
| Cache-aside      | The app reads the DB on a miss and fills the cache itself.           |
| Read-through     | The cache calls a loader on a miss; the app only talks to the cache. |
| Invalidation     | Removing a cached copy when the real data changes.                   |
| Eviction         | Removing keys because the cache is full.                             |
| Cache stampede   | Many requests miss at once and overload the database.                |
| Single-flight    | Only one request loads a key; others wait for its result.            |
| Hot key          | One key that gets a very large share of the traffic.                 |
| Fencing token    | A growing number that lets storage reject a writer with an old lock. |
| Atomic           | Runs fully, with nothing else in the middle.                         |
| Hash slot        | One of 16,384 buckets that Redis Cluster uses to place keys.         |
