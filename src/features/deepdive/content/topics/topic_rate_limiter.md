# Walkthrough: distributed rate limiter (token bucket)

## In one line

A rate limiter caps how many requests a client can make in a period of time. It rejects the rest with `429 Too Many Requests`. In a distributed system, many servers must share the same count, quickly and correctly.

## Why interviewers ask this

- It protects every public API, so most backend engineers meet it in real work.
- It tests three things that pull against each other: low latency, shared state across servers, and atomic updates.
- It has good follow-ups: which algorithm, what if Redis is down, and how to find the real client IP.

## Requirements

**Functional:**

- Limit requests per API key, per user, per IP and per endpoint.
- Different limits per plan, for example 100 per minute on the free plan and 10,000 on paid.
- Reject extra requests with `429` and tell the client when to retry.

**Non-functional:**

- Adds under 1 ms to each request.
- The limit holds across all gateway servers, not per server.
- No race that lets a client go over the limit.
- A limiter failure must not take the whole API down.

## Where it runs

```mermaid
flowchart LR
  C["Client"] --> E["CDN / edge"]
  E --> G1["Gateway 1"]
  E --> G2["Gateway 2"]
  G1 --> R[("Redis: counters")]
  G2 --> R
  G1 --> App["App services"]
  G2 --> App
```

- Put the main limiter in the **API gateway**, before requests reach your services.
- Put a coarse IP limit at the **edge** too. It stops floods before they cost you anything.
- Services can add their own limits for expensive operations, like exports.

Spring Cloud Gateway has a `RequestRateLimiter` filter with a Redis token bucket. Envoy and Nginx have rate-limit features too.

## Algorithms

### Token bucket

Each client has a **bucket** that holds up to `capacity` tokens. Tokens are added at a fixed `rate`. Each request takes one token, and an empty bucket means `429`.

```mermaid
flowchart LR
  F["Refill: 10 tokens per second"] --> B["Bucket: up to 100 tokens"]
  B --> Q{"Token left?"}
  Q -->|yes| A["Take one, allow"]
  Q -->|no| X["Reject with 429"]
```

- It allows **bursts** up to the capacity. A client that was quiet can send 100 requests at once.
- Over time, the average stays at the refill rate.
- It needs only two values per client: tokens left and the last refill time.

### The other algorithms

| Algorithm              | How it works                                     | Bursts                      | Memory per key        |
| ---------------------- | ------------------------------------------------ | --------------------------- | --------------------- |
| Token bucket           | Tokens refill at a fixed rate                    | Yes, up to capacity         | Two numbers           |
| Leaky bucket           | Requests leave a queue at a fixed rate           | No, output is smooth        | A queue               |
| Fixed window           | Count per calendar minute                        | Up to 2× at the window edge | One counter           |
| Sliding window log     | Keep every timestamp in the last minute          | No                          | One entry per request |
| Sliding window counter | Mix this window and the last one, by time passed | Small                       | Two counters          |

### The fixed window edge problem

With 100 per minute, a client sends 100 requests at 12:00:59 and 100 more at 12:01:00. That is 200 requests in two seconds, and both windows say "allowed".

The **sliding window counter** fixes most of this:

```text
estimate = current window count + previous window count × (share of the window not yet passed)
```

Token bucket and sliding window counter are the usual choices in production.

## Atomic updates

Two gateways read the same bucket at the same time. Both see one token left, and both allow the request. The client is now over the limit.

This is a **race condition**.

The fix is to read, refill and take the token in **one atomic step**. In Redis, a Lua script does this, because Redis runs a script to the end before any other command.

```lua
-- Token bucket in one atomic step. ARGV: capacity, tokens per second
local cap, rate = tonumber(ARGV[1]), tonumber(ARGV[2])
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)       -- Redis time in ms
local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(b[1]) or cap
local last = tonumber(b[2]) or now
tokens = math.min(cap, tokens + (now - last) * rate / 1000)
local allowed = 0
if tokens >= 1 then
  tokens = tokens - 1
  allowed = 1
end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000))
return { allowed, math.floor(tokens) }
```

- The script uses **Redis time**, not the gateway's clock. Gateway clocks can differ, and that would break the refill maths.
- The key expires when the bucket would be full again. So idle clients cost no memory.
- In Redis Cluster, each key lives on one node, so the script works per key without extra setup.

### Calling it from Java

```java
// Gateway side: run the script and map the result to allow or reject
boolean allow(String apiKey, Plan plan) {
    List<Long> result = redis.execute(tokenBucketScript,
        List.of("rl:" + apiKey),
        String.valueOf(plan.capacity()),
        String.valueOf(plan.tokensPerSecond()));
    return result != null && result.get(0) == 1L;
}
```

Spring's `RedisScript` sends the script once, and later calls use its hash with `EVALSHA`. This saves bandwidth on every request.

## Layered limits

Real APIs check several buckets for each request:

1. **Per IP**, at the edge: stops floods, even before login.
2. **Per API key or user:** the limit from the customer's plan.
3. **Per endpoint:** strict limits on sensitive routes, like login or password reset.

Check the cheap, broad limits first. Reject as soon as one bucket is empty.

## Response headers

```text
HTTP/1.1 429 Too Many Requests
Retry-After: 30
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 30
```

- `Retry-After` is a standard header. It tells the client how many seconds to wait.
- The `X-RateLimit-*` headers are a common convention, not a standard.
- The IETF is working on standard `RateLimit` and `RateLimit-Policy` headers. Check its status before you rely on it.

Good clients read these headers and back off. Without them, clients retry at once and make things worse.

## When Redis fails

| Choice         | What happens                          | Risk                                  |
| -------------- | ------------------------------------- | ------------------------------------- |
| Fail open      | Allow all requests                    | No protection during the outage       |
| Fail closed    | Reject all requests                   | The whole API is down                 |
| Local fallback | Each gateway uses an in-memory bucket | Limits are per gateway, so less exact |

Most teams choose the **local fallback**. Each gateway gets a share of the limit, for example the total limit divided by the number of gateways. Whatever you choose, log it, alert on it, and write it down.

### Saving Redis calls

At very high traffic, each gateway can take a small batch of tokens from Redis, like 10 at a time. It then uses them locally.

This cuts Redis calls by about 10 times. The trade-off is that a client can go slightly over the limit for a moment.

## Finding the real client IP

Behind a load balancer, the connection comes from the load balancer, not the client.

- The load balancer adds the client IP to `X-Forwarded-For`.
- A client can also send a fake `X-Forwarded-For`, and proxies append to it. So the left side of the list can be a lie.
- Trust only the entries added by your own proxies. Read the list from the right, and skip the IPs of your known proxies.
- With Cloudflare, use `CF-Connecting-IP`, which Cloudflare sets itself.

## Sizing

```text
Peak requests        = 100,000 per second
Buckets per request  = 3 (IP, API key, endpoint)
Redis calls          = 300,000 per second
One Redis node       ≈ 100,000 simple ops per second (a script costs more)
Plan                 = a Redis Cluster with 6+ primary shards, plus replicas
```

A Redis call in the same zone takes well under 1 ms. So the limiter adds very little to each request.

## Common mistakes

- **Read and write as two separate Redis calls.** Two gateways race and both allow the request. Use one Lua script.
- **Trusting gateway or client clocks.** Use Redis server time.
- **Only a global limit.** One heavy client blocks everyone. Limit per key.
- **Trusting the leftmost `X-Forwarded-For` IP.** Attackers can set it and pick any IP.
- **No plan for a Redis outage.** The limiter takes the API down with it.
- **No `Retry-After` header.** Clients retry at once and add even more load.

## How to answer in the interview

_Q: How does the token bucket algorithm work?_
A: Each client has a bucket with a maximum number of tokens, which refills at a fixed rate. Each request takes one token, and an empty bucket means `429`. It allows short bursts up to the capacity, but the long-term average stays at the refill rate. It only needs two numbers per client, the tokens left and the last refill time.

_Q: Why does a fixed window allow bursts?_
A: A client can use the full limit at the end of one window and again at the start of the next. That is twice the limit in a few seconds, and both windows still look fine. A sliding window counter fixes most of this. It adds part of the previous window's count, based on how much of the current window has passed.

_Q: How do you avoid race conditions with many gateways?_
A: I put the whole check in one Redis Lua script: read the bucket, refill it, take a token and save it. Redis runs a script to the end before any other command, so two gateways cannot both take the last token. The script also uses Redis time, so gateway clocks do not matter. Spring sends it once and then calls it by hash.

_Q: What happens if Redis goes down?_
A: I do not want the limiter to take the whole API down, so I do not fail closed. Failing fully open removes all protection, so I avoid that too. Each gateway falls back to an in-memory bucket with its share of the limit. I also log and alert on the fallback, so we know protection is weaker.

_Q: How do you find the client IP behind a load balancer?_
A: The load balancer adds the client IP to `X-Forwarded-For`. A client can send its own fake values in that header, so I never trust the leftmost entry. I read the list from the right and skip the IPs of my own proxies, so the first unknown IP is the client. With Cloudflare, I use `CF-Connecting-IP`, which Cloudflare sets.

_Q: When would you use a leaky bucket instead of a token bucket?_
A: I use a leaky bucket when the output must be smooth, for example when sending to an SMS provider with a strict rate. Requests wait in a queue and leave at a constant rate. A token bucket allows bursts, which is better for normal API traffic. So the choice depends on whether the downstream can handle bursts.

_Q: How would you design limits for a public API with paid plans?_
A: I limit per API key, with capacity and rate taken from the customer's plan. I add a per-IP limit at the edge against floods, and strict limits on login and other sensitive routes. Every response carries `Retry-After` and the remaining quota, so clients can back off. Limits live in config, so we can change them without a deploy.

## Words to know

| Term               | Meaning                                                           |
| ------------------ | ----------------------------------------------------------------- |
| Rate limiter       | A part that caps how many requests a client can make in a period. |
| 429                | The HTTP status for "too many requests".                          |
| Token bucket       | Tokens refill at a fixed rate; each request takes one.            |
| Leaky bucket       | Requests leave a queue at a fixed rate.                           |
| Fixed window       | Counting requests per calendar minute or second.                  |
| Sliding window     | Counting requests in the last N seconds, not per calendar period. |
| Burst              | Many requests in a very short time.                               |
| Race condition     | Two operations run at once and give a wrong result.               |
| Atomic             | Runs fully, with nothing else in the middle.                      |
| Lua script         | A small program that Redis runs as one atomic step.               |
| Fail open / closed | Allow all / reject all when a check cannot run.                   |
| `Retry-After`      | A header that tells the client how long to wait.                  |
| `X-Forwarded-For`  | A header that carries the client IP through proxies.              |
| Latency            | How long one request takes.                                       |
