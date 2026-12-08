# Walkthrough: social news feed (fan-out on read vs write)

## In one line

A news feed shows each user recent posts from the people they follow. The key choice is when you build each feed. You can build it when someone posts (fan-out on write), or when someone opens the app (fan-out on read).

## Why interviewers ask this

- Fan-out on write versus read is a classic trade-off. It appears in any system where a few producers have huge audiences.
- The "celebrity problem" tests if you can find the case that breaks a simple design.
- It covers caching, queues, storage design and ranking in one question.

## Requirements

**Functional:**

- Users create posts and follow other users.
- Opening the app shows a feed of recent posts from followed users.
- Newest first at the start. Ranking can come later.

**Non-functional:**

- Feed loads in under 300 ms at p95.
- 50 million daily users.
- Followers are very uneven: most users have under 1,000, a few have millions.
- A short delay before a new post appears in feeds is fine, for example a few seconds.

## Estimates

```text
DAU                     = 50 million
Posts per user per day  = 0.5   -> 25 million posts/day ≈ 300/s (peak ≈ 900/s)
Feed opens per user     = 10    -> 500 million reads/day ≈ 6,000/s (peak ≈ 18,000/s)
Average follows         = 200
```

- 300 posts per second is a small write load.
- But if each post is copied to 200 followers, that becomes 60,000 feed writes per second.
- So the real question is not the posts themselves. It is the fan-out.

## Two ways to build a feed

**Fan-out** means taking one post and delivering it to many feeds.

```mermaid
flowchart LR
  subgraph W["Fan-out on write (push)"]
    P1["A posts"] --> F1["Write post id into each follower's feed"]
    R1["Reader opens app"] --> D1["Read own feed list"]
  end
  subgraph R["Fan-out on read (pull)"]
    P2["A posts"] --> S2["Save in A's posts only"]
    R2["Reader opens app"] --> M2["Read posts of everyone followed, then merge"]
  end
```

| Approach         | Post cost              | Read cost                         | Best for                           |
| ---------------- | ---------------------- | --------------------------------- | ---------------------------------- |
| Fan-out on write | One write per follower | One read of a ready list: fast    | Normal users, read-heavy apps      |
| Fan-out on read  | One write              | Read and merge many authors: slow | Authors with millions of followers |

## The celebrity problem

```text
One celebrity with 20 million followers posts 10 times a day
Fan-out on write = 200 million feed writes per day from one account
100 such accounts = 20 billion writes per day ≈ 230,000/s, in bursts
```

- Pure fan-out on write breaks: one post creates a burst of millions of writes.
- Pure fan-out on read is also bad: every feed open must read hundreds of authors and merge them.

## Hybrid design

Most large social apps use a mix.

```mermaid
flowchart TD
  Post["New post"] --> Q{"Author has more than about 10,000 followers?"}
  Q -->|no| Push["Fan-out on write to followers' feeds"]
  Q -->|yes| Keep["Store in author's posts only"]
  Open["User opens feed"] --> Own["Read own feed list"]
  Open --> Celeb["Read recent posts of followed celebrities"]
  Own --> Merge["Merge and rank"]
  Celeb --> Merge
```

- **Normal authors:** fan-out on write. Their posts are already in each follower's feed list.
- **Celebrity authors:** fan-out on read. Their posts are merged in when a follower opens the feed.
- A user follows only a few celebrities, so the read-time merge stays small. Celebrity posts are also very cacheable.

## High-level design

```mermaid
flowchart LR
  C["Client"] --> GW["API gateway"]
  GW --> PS["Post service"]
  GW --> FS["Feed service"]
  PS --> Posts[("Posts store")]
  PS --> K["Kafka: new posts"]
  K --> FW["Fan-out workers"]
  FW --> G[("Follow graph")]
  FW --> Feeds[("Feed lists (Redis)")]
  FS --> Feeds
  FS --> Posts
```

| Part            | Job                                                            |
| --------------- | -------------------------------------------------------------- |
| Post service    | Saves the post and publishes a "new post" event                |
| Posts store     | Cassandra, partitioned by author, newest first                 |
| Follow graph    | Who follows whom, stored both ways for fast lookups            |
| Fan-out workers | Read events, look up followers, write post ids into feed lists |
| Feed lists      | For each user, the latest few hundred post ids                 |
| Feed service    | Reads the list, adds celebrity posts, loads post bodies, ranks |

The post request returns as soon as the post is saved and the event is sent. Fan-out happens in the background, so posting stays fast.

## Feed storage

```sql
-- Cassandra: posts by author, and post ids per reader
CREATE TABLE posts (
  author_id uuid, post_id bigint, body text, created_at timestamp,
  PRIMARY KEY ((author_id), post_id)
) WITH CLUSTERING ORDER BY (post_id DESC);

CREATE TABLE feed (
  user_id uuid, post_id bigint, author_id uuid,
  PRIMARY KEY ((user_id), post_id)
) WITH CLUSTERING ORDER BY (post_id DESC);
```

- Feed lists hold **post ids**, not post bodies. Each entry is tiny, and an edit or delete does not touch millions of rows.
- `post_id` is a time-sortable id, like a Snowflake id. Sorting by id is the same as sorting by time.
- Keep only the newest few hundred ids per user. Older pages come from the authors' posts.

### Hot feeds in Redis

- Keep each active user's feed list in a Redis sorted set, scored by post id.
- 30 million active users × 300 ids × 8 bytes is about 72 GB, plus Redis overhead. A small cluster handles it.
- Inactive users have no list. Build it on demand when they return.

## Opening the feed

1. Read the newest post ids from the user's feed list.
2. Read recent post ids from each celebrity the user follows. These lists are hot and cached.
3. Merge the ids, then remove blocked authors and deleted posts.
4. Load the post bodies in one batch, mostly from cache.
5. Rank, then return one page and a **cursor** for the next page.

Use cursor paging ("after post id X"), not page numbers. New posts arrive all the time, and page numbers would show duplicates.

## Ranking

A newest-first feed is simple. A ranked feed usually works in two stages:

1. **Candidate generation:** collect a few hundred recent posts from the feed list and celebrity posts.
2. **Scoring:** a model scores each post using signals like how recent it is, how often you interact with the author, and how much engagement it has.

The ranking model is its own system, with a feature store and an inference service. In a 45-minute interview, naming these parts is usually enough.

## Edge cases

- **New follow:** do not copy the author's old posts into the feed. Only new posts fan out. Optionally merge a few recent ones on the next open.
- **Unfollow:** filter that author at read time. A background job can clean the list later.
- **Deleted post:** the body lookup returns nothing, so the feed skips it.
- **Private accounts:** fan out only to approved followers.
- **A burst of posts:** Kafka absorbs it. Fan-out lag grows for a short time, and feeds catch up.

## Common mistakes

- **Fan-out on write for everyone.** One celebrity post causes millions of writes.
- **Full post bodies in feed lists.** Huge duplication, and edits must update millions of rows.
- **Fan-out inside the post request.** Posting becomes slow; use a queue and workers.
- **Feed lists with no size limit.** Storage grows forever. Keep only the newest few hundred.
- **Building lists for inactive users.** Most of that work is never read.
- **Page numbers for paging.** New posts shift pages and cause duplicates.

## How to answer in the interview

_Q: When does fan-out on write break?_
A: It breaks when one author has millions of followers. Each post then becomes millions of feed writes in a short burst. That load is huge, uneven and wasted for followers who never open the app. So I switch to fan-out on read for authors above a follower threshold.

_Q: Walk me through opening the feed in a hybrid design._
A: The feed service reads the user's ready-made list of post ids. In parallel, it reads recent posts from the few celebrities the user follows, which are cached. It merges them, filters blocked or deleted posts, and loads the post bodies in one batch. Then it ranks them and returns one page with a cursor.

_Q: Why store post ids and not full posts in the feed?_
A: An id is a few bytes, so the lists stay small and fit in Redis. If a post is edited or deleted, I change one row, not millions of feed entries. The feed service loads bodies in a batch, and popular posts are in cache. The trade-off is one extra lookup, which is cheap.

_Q: How do you scale the fan-out workers?_
A: The post service publishes events to Kafka, and workers in one consumer group share the partitions. I watch consumer lag; if it grows, I add workers up to the partition count. Big authors near the threshold go to a separate topic, so they do not delay normal posts. Workers write in batches to reduce load on the feed store.

_Q: What happens when I follow someone new?_
A: Only their future posts fan out into my feed. I do not copy their old posts, because that is expensive and they are usually stale. If the product wants it, the next feed open can merge in a few of their recent posts. Their profile page still shows everything.

_Q: How much memory do feed lists need?_
A: I keep lists only for active users, for example 30 million. With about 300 post ids of 8 bytes each, that is around 72 GB before Redis overhead. That fits in a small Redis cluster. Inactive users get their list rebuilt when they come back.

_Q: How would you add ranking?_
A: I keep the same pipeline and add two stages at read time. First I collect a few hundred candidate posts from the feed list and celebrity posts. Then a model scores each one using recency, my interaction with the author, and engagement. I start simple, measure engagement, and improve the model over time.

## Words to know

| Term                 | Meaning                                                           |
| -------------------- | ----------------------------------------------------------------- |
| Fan-out              | Delivering one post to many feeds.                                |
| Fan-out on write     | Copying the post id to followers' feeds when the post is created. |
| Fan-out on read      | Building the feed from authors' posts when the reader opens it.   |
| Celebrity problem    | One account with so many followers that fan-out on write breaks.  |
| Hybrid fan-out       | Push for normal authors, pull for very large ones.                |
| Feed list            | A user's ready-made list of post ids.                             |
| Follow graph         | The data about who follows whom.                                  |
| Snowflake id         | A unique id that also sorts by creation time.                     |
| Cursor paging        | Asking for "items after X" instead of page numbers.               |
| Candidate generation | Picking the posts that the ranking model will score.              |
| Consumer lag         | How far the workers are behind the newest events.                 |
| Hot spot             | One part that gets far more load than the rest.                   |
| Trade-off            | What you give up to get something else.                           |
