# Walkthrough: URL shortener (TinyURL)

## In one line

A URL shortener turns a long link into a short one, like `sho.rt/aB3xQ9k`. It then sends visitors from the short link to the long one. The hard parts are making unique keys at scale and serving redirects very fast.

## Why interviewers ask this

- It is the classic warm-up design. It tests the full method: requirements, estimates, design, deep dive and trade-offs.
- It has a clear hot path (the redirect) and a clear hard choice (key generation). Interviewers want you to find both.
- It is small enough to finish in 45 minutes, so they expect a clean and complete answer.

## Requirements

Ask before you design. These are typical answers.

**Functional:**

- Create a short link for a long URL.
- Redirect a short link to the long URL.
- Optional: a custom alias, like `sho.rt/summer-sale`.
- Optional: an expiry date, and click counts for the owner.

**Non-functional:**

- 100 million new links per day.
- About 100 redirects for each new link.
- Redirect p99 under 100 ms.
- Redirects must stay up even if link creation is down.
- Links are kept for 5 years.

## Estimates

```text
Writes  = 100 million per day   ≈ 1,200/s   (peak ≈ 3,500/s)
Reads   = 10 billion per day    ≈ 116,000/s (peak ≈ 350,000/s)

Row size        ≈ 500 bytes
Storage per day ≈ 50 GB, per year ≈ 18 TB
Five years      ≈ 90 TB, or 270 TB with 3 replicas
```

What the numbers say:

- Reads are 100 times the writes, so **caching** is the most important decision.
- Each row is small, and we always look up one key. A key-value store fits well.
- 270 TB is too much for one machine, so the store must be **sharded** (split across machines).

## High-level design

```mermaid
flowchart LR
  C["Client"] --> CDN["CDN"]
  CDN -->|miss| GW["API gateway"]
  GW --> R["Redirect service"]
  GW --> W["Create service"]
  R --> Cache[("Redis")]
  Cache -.->|miss| KV[("Key-value store")]
  W --> KV
  R -.->|click event| K["Kafka"]
  K --> A[("Analytics store")]
```

| Part             | Job                                                     |
| ---------------- | ------------------------------------------------------- |
| CDN              | Serves redirects for popular links near the user        |
| API gateway      | TLS, rate limits, and auth for the create API           |
| Redirect service | Looks up the key and returns the redirect. Stateless.   |
| Create service   | Makes a unique key and saves the link                   |
| Redis            | Caches hot keys                                         |
| Key-value store  | DynamoDB or Cassandra: one key, one row, sharded        |
| Kafka            | Takes click events, so analytics never slows a redirect |

Splitting the redirect and create services lets each scale on its own. It also lets redirects keep working if the create path fails.

## Key generation

This is the main deep dive.

| Approach                        | Good                      | Bad                                        |
| ------------------------------- | ------------------------- | ------------------------------------------ |
| Counter + base62                | No collisions, short keys | Needs a shared counter; keys are guessable |
| Hash of the URL, cut to 7 chars | No shared state           | Collisions; must check and retry           |
| Random 7 chars + check          | Simple, not guessable     | Collisions grow as the table fills         |
| UUID                            | No coordination at all    | Too long for a short link                  |

### Base62

**Base62** writes a number with `a–z`, `A–Z` and `0–9`, so 62 symbols. Seven characters give 62⁷, about 3.5 trillion keys. At 100 million per day, that lasts about 95 years.

```java
// Turn a numeric id into a base62 key
static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

static String toBase62(long id) {
    var sb = new StringBuilder();
    do {
        sb.append(ALPHABET.charAt((int) (id % 62)));
        id /= 62;
    } while (id > 0);
    return sb.reverse().toString();
}
```

### Range allocation

One shared counter that every request calls would be a bottleneck and a single point of failure. So each create server takes a **range** of ids at once.

```mermaid
sequenceDiagram
  participant W1 as Create server 1
  participant DB as Counter store
  participant W2 as Create server 2
  W1->>DB: next range, please
  DB-->>W1: 1,000,000 to 1,000,999
  W2->>DB: next range, please
  DB-->>W2: 1,001,000 to 1,001,999
  Note over W1,W2: Each server hands out its ids locally
```

- One database call gives a server 1,000 ids. It then uses them with no more coordination.
- If a server crashes, the rest of its range is lost. Gaps are fine here.
- The counter store can be a single database row updated in a transaction, or etcd.

### Guessable keys

Sequential ids give sequential keys. Anyone can walk through all links, and competitors can count your volume.

- Pass the id through a fixed, reversible **shuffle** before base62. A small Feistel cipher is a common choice.
- Each id still maps to exactly one key, so there are still no collisions.

### Hash and retry

- `base62(sha256(url))`, cut to 7 characters, gives the same key for the same URL.
- Different URLs can get the same key. With 100 million links stored, about 1 new link in 35,000 collides.
- So the insert must be **conditional**: save only if the key does not exist. On a collision, add a salt and try again, with a retry limit.

## Data model

```sql
-- One row per short link; short_key is the partition key
CREATE TABLE links (
  short_key   VARCHAR(10) PRIMARY KEY,
  long_url    TEXT        NOT NULL,
  owner_id    UUID,
  created_at  TIMESTAMP   NOT NULL,
  expires_at  TIMESTAMP
);
```

- In DynamoDB or Cassandra, `short_key` is the **partition key**. Keys spread evenly across shards.
- Do not keep a click counter in this row. A popular link would mean thousands of writes per second to one row.
- To support "same URL gives same link", add a second table from `long_url` hash to `short_key`.

## Caching

```mermaid
flowchart LR
  R["Redirect request"] --> E["CDN edge"]
  E -->|miss| L["Local cache"]
  L -->|miss| Re["Redis"]
  Re -->|miss| D[("Key-value store")]
```

- Link traffic is very uneven. A small share of links gets most clicks, so the hit rate is high.
- Links almost never change, so long TTLs are safe. Deletes are the exception: use a short CDN TTL, or purge on delete.
- Use single-flight on a miss, so a viral link does not send thousands of reads to the database.
- Cache "not found" for a short time, so scans of random keys do not reach the database.

## Redirect: 301 or 302

```text
GET /aB3xQ9k HTTP/1.1
Host: sho.rt

HTTP/1.1 302 Found
Location: https://example.com/a/very/long/path
Cache-Control: private, max-age=0
```

| Code | Browser behaviour                          | Effect                                        |
| ---- | ------------------------------------------ | --------------------------------------------- |
| 301  | Caches the redirect, often for a long time | Fast for repeat visits; you lose later clicks |
| 302  | Asks your server every time                | Every click is counted; more load             |

Choose 302 if click analytics matter, which is usual for a commercial shortener. Choose 301 if you only want speed and less load.

## Analytics

Never count clicks on the redirect path with a database write. Send an event and move on.

1. The redirect service returns the 302 at once.
2. It also sends a click event to Kafka, without waiting.
3. Consumers add up clicks per link, country and day in small time windows.
4. The results go to an analytics store like ClickHouse or BigQuery, where owners query them.

If the CDN serves some redirects, its access logs also contain clicks. Load those logs into the same pipeline.

## Failures and abuse

| Problem                       | What to do                                                              |
| ----------------------------- | ----------------------------------------------------------------------- |
| Counter store is down         | Servers still have their ranges, so creation keeps going for a while    |
| Hot link after a cache expiry | Single-flight and stale-while-revalidate                                |
| A region goes down            | Replicate the store across regions; redirects read locally              |
| Spam or phishing links        | Check new URLs against a safe-browsing service; block or show a warning |
| Bulk creation by bots         | Rate limits per account and per IP at the gateway                       |
| Custom alias like `admin`     | Keep a list of reserved words                                           |
| Expired links                 | Return `410 Gone`; a background job cleans them up later                |

For custom aliases, use the same conditional insert as for generated keys. If the key exists, the request fails, and the user picks another alias.

## Common mistakes

- **Counting clicks in the link row.** A popular link turns into a write hot spot.
- **One shared counter for every request.** It becomes the bottleneck. Hand out ranges.
- **Hash keys with no collision check.** Two URLs end up with the same short link.
- **Long CDN TTLs with no purge.** Deleted or blocked links keep working.
- **Sequential, guessable keys.** Anyone can list all your links.
- **Analytics on the hot path.** A slow analytics database slows every redirect.

## How to answer in the interview

_Q: How do you generate unique short keys at scale?_
A: I use a numeric id and encode it in base62, so seven characters give about 3.5 trillion keys. Each create server takes a range of ids, for example 1,000 at a time, from a counter store. It then hands them out locally, so there is no coordination per request. I shuffle the id before encoding, so the keys are not guessable.

_Q: How do you keep redirects under 100 ms around the world?_
A: Most redirects are served from cache: the CDN edge first, then a local cache, then Redis. Link traffic is very uneven, so a small cache gives a high hit rate. On a miss, the redirect service reads one key from a replicated key-value store in the same region. Analytics happen asynchronously, so they never add latency to the redirect.

_Q: Would you return a 301 or a 302?_
A: I would return a 302 for a commercial shortener, because every click then reaches us and can be counted. A 301 is cached by browsers, so repeat clicks are faster, but we lose those clicks in analytics. If the owner only cares about speed, a 301 is fine. It is a product decision, so I would ask the interviewer.

_Q: How do you count clicks without slowing redirects?_
A: The redirect service sends a click event to Kafka and returns the redirect without waiting. Consumers add the events up in small time windows, by link, country and day. The totals go to an analytics store like ClickHouse. The link row itself never takes a write on a click.

_Q: What happens when a link goes viral?_
A: The CDN and caches absorb most of the traffic, because it is one key. If that key expires, single-flight makes sure only one request reloads it. If Redis becomes the limit, I add a local cache on each server for the hot key. The database sees almost none of this traffic.

_Q: How do you handle deleted or harmful links?_
A: I mark the link as deleted in the store, and the redirect service returns `410 Gone`. I also purge it from the CDN and the caches, so it stops working quickly. New links are checked against a safe-browsing service in the background. Links found to be harmful are blocked or get a warning page.

_Q: Why a key-value store and not a relational database?_
A: Every redirect is a lookup by one key, and we never join tables. The data reaches hundreds of terabytes, so it must be sharded. DynamoDB or Cassandra shard by key for us and replicate across zones. A relational database could work at first, but sharding it later would be more work.

## Words to know

| Term                    | Meaning                                                    |
| ----------------------- | ---------------------------------------------------------- |
| Short key               | The short code at the end of the link, like `aB3xQ9k`.     |
| Base62                  | Writing numbers with 62 symbols: digits and letters.       |
| Range allocation        | Giving each server a block of ids to hand out by itself.   |
| Collision               | Two different inputs that produce the same key.            |
| Conditional insert      | Save only if the key does not exist yet.                   |
| Partition key           | The field that decides which shard stores a row.           |
| Sharding                | Splitting data across many machines.                       |
| Hot path                | The code path that runs most often and must be fastest.    |
| Hot spot                | One row or server that gets far more load than the others. |
| 301 / 302               | Permanent / temporary redirect status codes.               |
| Single-flight           | Only one request loads a missing key; others wait for it.  |
| Stateless service       | A service that keeps no data between requests.             |
| Single point of failure | One part whose failure stops the whole system.             |
