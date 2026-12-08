# Capacity estimation: back-of-envelope math, QPS, storage, bandwidth

## In one line

Capacity estimation is quick, rough maths that turns users and activity into requests per second, storage and bandwidth. You use those numbers to choose the right parts for the design.

## Why interviewers ask this

- The numbers decide the design. 100 requests per second and 500,000 requests per second need very different systems.
- Interviewers want to see that you choose a cache, shards or a queue because of the load, not because they are popular.
- They also watch how you think out loud: clear assumptions, simple maths, and a sanity check at the end.

## The method

```mermaid
flowchart LR
  U["Users per day"] --> A["Actions per user"]
  A --> Q["Average QPS"]
  Q --> P["Peak QPS"]
  A --> S["Storage per day, per year"]
  P --> B["Bandwidth"]
  P --> D["Design choices"]
  S --> D
  B --> D
```

1. **State your assumptions** out loud: daily active users, actions per user, data size per action.
2. Work out the **average QPS**, then the **peak QPS**.
3. Work out **storage** per day, per year and for the whole retention period.
4. Work out **bandwidth** at peak.
5. Say what each number means for the design.

**QPS** means queries (requests) per second. **DAU** means daily active users.

## Numbers to remember

### Time and size

| Quantity                 | Value                               |
| ------------------------ | ----------------------------------- |
| Seconds in a day         | 86,400, about 10⁵                   |
| Seconds in a month       | About 2.6 million                   |
| Seconds in a year        | About 31.5 million                  |
| 1 KB / MB / GB / TB / PB | 10³ / 10⁶ / 10⁹ / 10¹² / 10¹⁵ bytes |

For estimates, treat 1 KB as 1,000 bytes. The difference from 1,024 does not matter here.

A useful shortcut: **1 million requests per day is about 12 per second**. So 100 million per day is about 1,200 per second.

### Speed of common parts

These are rough orders of size. They change with hardware and workload.

| Operation                               | Roughly                                        |
| --------------------------------------- | ---------------------------------------------- |
| Read from memory                        | 100 ns                                         |
| Random read from an NVMe SSD            | 100 µs                                         |
| Round trip inside one data centre       | 0.5–1 ms                                       |
| Round trip across continents            | 100–150 ms                                     |
| Sequential read, NVMe SSD               | A few GB per second                            |
| One Redis node                          | About 100,000 simple ops per second            |
| One Postgres node, simple indexed reads | Tens of thousands per second                   |
| One app instance, simple CRUD API       | Hundreds to a few thousand requests per second |
| 10 Gbps network link                    | About 1.25 GB per second                       |

The exact number is not the point. Know the order of size, and say "about".

## Traffic: users to QPS

```text
DAU                         = 100 million
Requests per user per day   = 50
Requests per day            = 5 billion

Average QPS = 5 billion / 86,400   ≈ 58,000
Peak QPS    = 3 × average          ≈ 175,000
```

The peak factor depends on the product:

- **Global product, spread across time zones:** about 2–3 times the average.
- **One country or one time zone:** higher, because everyone is awake at the same time.
- **Events**, like a sale or a live match: 10 times or more. Plan for it, or protect the system with queues and rate limits.

### Reads and writes

Split the traffic into reads and writes. They scale in different ways.

```text
New posts per user per day   = 0.1  -> 10 million writes per day ≈ 120 per second
Post views per user per day  = 50   -> 5 billion reads per day   ≈ 58,000 per second
Read to write ratio          ≈ 500 : 1
```

- **Many more reads than writes:** use caches, read replicas and a CDN.
- **Many writes:** think about sharding, queues to smooth peaks, and write-friendly stores like Cassandra.

## Storage

```text
New records per day   = 100 million users × 5 = 500 million
Size per record       = 1 KB
Data per day          = 500 GB
Data per year         ≈ 180 TB
Five years            ≈ 900 TB
With 3 replicas       ≈ 2.7 PB
```

Always say these three things:

- **Replication factor:** three copies means three times the storage.
- **Retention:** keeping data for 90 days or for 5 years is a 20 times difference.
- **Overhead:** indexes and metadata often add 20–50% on top of the raw data.

Old data that is rarely read can move to cheaper **object storage**, like S3. This is called **tiering**.

## Bandwidth

```text
Peak QPS       = 175,000
Response size  = 5 KB
Bandwidth      = 175,000 × 5 KB ≈ 875 MB/s ≈ 7 Gbps
```

For normal JSON APIs, bandwidth is rarely the **bottleneck**. For images and video, it is the main cost. Serve that content through a CDN.

## Memory for a cache

A common rule is that about 20% of the data gets about 80% of the reads. So you cache the hot part, not everything.

```text
Reads per day         = 5 billion
Unique items read     = 200 million
Size per item         = 1 KB
Hot 20%               = 40 million × 1 KB = 40 GB
```

40 GB fits in a small Redis cluster, so caching is a good plan here.

## Servers

```text
Peak QPS                  = 175,000
One instance handles      = 2,000 requests per second (measured, not guessed)
Instances at peak         = 175,000 / 2,000 ≈ 88
Plus 30% headroom         ≈ 115
Survive losing 1 of 3 zones: 115 / (2/3) ≈ 170 instances
```

- **Headroom** is spare capacity for spikes and deploys.
- Size for failure. If one availability zone goes down, the other two must still carry the peak.
- The per-instance number must come from a load test of your real service. Say this in the interview.

## Worked example: a social timeline

```text
DAU                      = 200 million
Posts per user per day   = 0.5
Timeline reads per user  = 100
Post size                = 500 bytes

Writes  = 100 million per day ≈ 1,200/s  (peak ≈ 3,600/s)
Reads   = 20 billion per day  ≈ 230,000/s (peak ≈ 700,000/s)
Storage = 100 million × 500 bytes = 50 GB per day ≈ 18 TB per year
```

What this tells you:

- Reads are about 200 times the writes. So build timelines ahead of time and cache them heavily.
- The posts are small. Text storage is not the hard part. Media would be, so it goes to object storage and a CDN.
- 700,000 reads per second cannot hit a database directly. They need caches in front.

## Latency budget

Start from the target the user feels, and split it across the steps.

| Step                         | Budget     |
| ---------------------------- | ---------- |
| Network to the user and back | 50 ms      |
| Gateway and auth             | 10 ms      |
| Your service logic           | 40 ms      |
| Downstream calls             | 100 ms     |
| **Total p99 target**         | **200 ms** |

If three downstream calls run one after another, each gets about 30 ms. Running them in parallel gives each one more room.

## Common mistakes

- **Not stating assumptions.** The interviewer cannot follow, or correct, numbers they did not hear.
- **Sizing for the average.** The system must handle the peak.
- **Forgetting replication and retention.** These multiply storage many times.
- **Too much precision.** "58,294 QPS" adds nothing. Say "about 60,000" and move on.
- **Not linking numbers to the design.** Each number should lead to a choice: cache, shard, queue or CDN.
- **Guessing per-server capacity.** In real work, you measure it with a load test.

## How to answer in the interview

_Q: How do you start a capacity estimate?_
A: I state my assumptions first: daily users, actions per user and data size per action. Then I work out average QPS and multiply by a peak factor, usually two to three. Next I estimate storage per year with replication, and bandwidth at peak. I round all numbers and say what each one means for the design.

_Q: You have 100 million daily users with 20 requests each. What is the QPS?_
A: That is 2 billion requests per day. A day has about 86,400 seconds, so the average is about 23,000 per second. With a peak factor of three, I plan for about 70,000 per second. That is far too much for one database, so I need caches and probably replicas.

_Q: How many servers do you need for 100,000 QPS at peak?_
A: It depends on what one instance can handle, which I get from a load test. If one instance handles 2,000 requests per second, I need 50 at peak. I add about 30% headroom for spikes and deploys. Then I size so that losing one of three zones still leaves enough, which gives about 100 instances.

_Q: When do the numbers tell you to add a cache?_
A: When reads are much higher than writes, and the database cannot serve them at peak. I estimate the hot data set, often about 20% of the items. If it fits in memory, like 40 GB, a Redis cluster is a cheap win. If the read ratio is low, a cache adds complexity for little gain.

_Q: How do you estimate storage for a chat app?_
A: I multiply users by messages per day by the average message size. Then I multiply by the number of replicas and by the retention period. I also add about 30% for indexes and metadata. Old messages can move to cheaper object storage, so I say which part is hot and which is cold.

_Q: How do you check if an estimate makes sense?_
A: I compare it with things I know, like requests per user per day or the size of known products. If my answer says one user makes 10,000 requests a day, an assumption is wrong. I also check the units, because mixing bits and bytes is a common mistake. Being within two or three times the real number is good enough for design.

## Words to know

| Term               | Meaning                                                        |
| ------------------ | -------------------------------------------------------------- |
| QPS                | Queries (requests) per second.                                 |
| DAU                | Daily active users.                                            |
| Peak factor        | How many times higher the busiest time is than the average.    |
| Read/write ratio   | How many reads there are for each write.                       |
| Retention          | How long you keep data.                                        |
| Replication factor | How many copies of the data you keep.                          |
| Headroom           | Spare capacity for spikes and failures.                        |
| Availability zone  | A separate data centre inside one cloud region.                |
| Working set        | The data that is actually read often.                          |
| Tiering            | Moving old, rarely read data to cheaper storage.               |
| Latency budget     | The share of the total response time each step may use.        |
| Bottleneck         | The part that limits the speed of the whole system.            |
| Throughput         | How much work is done per second.                              |
| Order of size      | A rough size in powers of ten, like "thousands" or "millions". |
