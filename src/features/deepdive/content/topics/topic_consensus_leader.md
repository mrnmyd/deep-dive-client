# Consensus, leader election, Raft / Paxos intuition, idempotency, exactly-once

## In one line

Consensus lets a group of machines agree on one value or one leader. It works even when some crash or the network splits. Idempotency makes retries safe, which is how real systems get "exactly-once" results.

## Why interviewers ask this

- Leader election, distributed locks and replicated logs come up in many system design rounds.
- Interviewers check if you know the limits: majority quorums, split brain, and why "exactly-once delivery" is not really possible.
- Idempotency keys and fencing tokens are practical tools that prevent double payments and corrupted data.

## The consensus problem

Several machines must agree on something, for example:

- Which node is the leader right now?
- What is the next entry in a shared log?
- Did this transaction commit?

This is hard because machines can crash, and messages can be delayed, lost or arrive out of order. A slow machine and a dead machine look the same from outside.

Consensus algorithms like **Raft** and **Paxos** solve this with two ideas: **majority quorums** and increasing **term numbers**.

## Majority quorums

A **quorum** is the number of nodes that must agree before a decision counts. Consensus uses a **majority**: more than half of the nodes.

| Cluster size | Majority | Node failures it survives |
| ------------ | -------- | ------------------------- |
| 3            | 2        | 1                         |
| 4            | 3        | 1                         |
| 5            | 3        | 2                         |
| 7            | 4        | 3                         |

**Why a majority?** Any two majorities of the same cluster share at least one node. That shared node remembers the newer decision, so two conflicting decisions cannot both win.

**Why odd sizes?** A 4-node cluster needs 3 votes and survives only 1 failure, the same as 3 nodes. So use 3, 5 or 7 nodes.

```mermaid
flowchart LR
  subgraph Minority["Side A: 2 of 5 nodes"]
    N1((1))
    N2((2))
  end
  subgraph Majority["Side B: 3 of 5 nodes"]
    N3((3))
    N4((4))
    N5((5))
  end
  Minority -.-x|network split| Majority
  Majority --> OK["Can elect a leader and commit"]
  Minority --> Stop["Cannot commit; waits"]
```

During a split, only the side with a majority makes progress. The other side stops accepting writes. That is the "C over A" choice from the CAP theorem.

## Raft

**Raft** was designed to be easy to understand. etcd, Consul, CockroachDB and Kafka's KRaft mode use Raft or close variants.

Each node is in one of three states:

```mermaid
stateDiagram-v2
    [*] --> Follower
    Follower --> Candidate: no heartbeat before timeout
    Candidate --> Leader: wins a majority of votes
    Candidate --> Follower: sees a valid leader or higher term
    Candidate --> Candidate: split vote, new election
    Leader --> Follower: sees a higher term
```

### Leader election

1. The leader sends regular **heartbeats** to the followers.
2. A follower that hears nothing for a random timeout, for example 150–300 ms, becomes a **candidate**.
3. The candidate increases the **term** number, votes for itself, and asks the others for votes.
4. Each node votes at most once per term. It only votes for a candidate whose log is at least as up to date as its own.
5. A candidate with a majority of votes becomes the leader for that term.

Random timeouts make it unlikely that two candidates start at the same moment. If they do and split the vote, both wait a new random time and try again.

### Log replication

```mermaid
sequenceDiagram
    participant C as Client
    participant L as Leader
    participant F1 as Follower 1
    participant F2 as Follower 2
    C->>L: write x = 5
    L->>L: Append to own log
    par Replicate
        L->>F1: AppendEntries
        L->>F2: AppendEntries
    end
    F1-->>L: OK
    Note over L: Leader plus F1 is a majority of 3, so the entry is committed
    L-->>C: OK
    L->>F2: Later messages carry the new commit index
```

- All writes go through the leader.
- An entry is **committed** once a majority has stored it. It will then survive any later leader change.
- Followers apply committed entries to their state in log order, so every node ends up with the same state.

**Terms protect against old leaders.** Every message carries the sender's term. A leader that was cut off and comes back with an old term sees a higher term and steps down. It cannot commit anything alone, because it lacks a majority.

## Paxos, in brief

**Paxos** is the older algorithm. It is proven correct but harder to follow.

- **Phase 1, prepare:** a proposer picks a number and asks acceptors to promise to ignore lower numbers. They reply with any value they already accepted.
- **Phase 2, accept:** the proposer asks them to accept a value, using the highest value it heard back if there was one. A majority of accepts means the value is chosen.

**Multi-Paxos** keeps one stable leader so that phase 1 can be skipped for most entries. Raft's design is close to this.

Google's Spanner and Chubby use Paxos. In interviews, explaining Raft clearly is usually enough.

## Use consensus, do not build it

| Tool          | Typical use                                              |
| ------------- | -------------------------------------------------------- |
| etcd          | Kubernetes cluster state; leader election with leases    |
| ZooKeeper     | Locks and leader election for older systems, like HBase  |
| Consul        | Service discovery, key-value store, sessions and locks   |
| Kafka (KRaft) | Kafka's own metadata; ZooKeeper was removed in Kafka 4.0 |

For leader election in your own service, use a **lease** from one of these tools. The Kubernetes Lease API is common, and Spring Integration has leader election support.

### Fencing tokens

A lease can expire while its holder is paused, for example by a long GC pause. The holder then wakes up and still believes it is the leader. Two nodes now act as leader, which is called **split brain**.

The fix is a **fencing token**: a number that increases every time the lease is granted.

```mermaid
sequenceDiagram
    participant A as Node A
    participant L as Lock service
    participant B as Node B
    participant S as Storage
    A->>L: acquire lock
    L-->>A: token 33
    Note over A: Long GC pause, lease expires
    B->>L: acquire lock
    L-->>B: token 34
    B->>S: write with token 34
    A->>S: write with token 33
    S-->>A: Rejected, token 34 already seen
```

The storage rejects any write with an older token. A Redis `SET NX` lock alone does not give this protection, so do not rely on it when correctness matters.

## Idempotency

Networks lose responses, and clients retry. Message brokers deliver some messages twice. If an operation is not **idempotent**, a retry can charge a card twice or send two emails.

An operation is idempotent when doing it twice has the same effect as doing it once.

### Idempotency keys

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: POST /payments with Idempotency-Key k1
    S->>S: Store k1, charge, save the response
    S--xC: Response lost
    C->>S: Retry POST with the same key k1
    S->>S: k1 found, so do not charge again
    S-->>C: Return the saved response
```

```java
// Claim the key first; a unique index on idempotency_key settles races
@PostMapping("/payments")
ResponseEntity<PaymentResult> pay(@RequestHeader("Idempotency-Key") String key,
                                  @RequestBody PaymentRequest req) {
    var claim = store.tryClaim(key, hash(req));   // INSERT; fails if the key exists
    if (claim.isExisting()) {
        if (!claim.requestHash().equals(hash(req))) return ResponseEntity.unprocessableEntity().build();
        return claim.savedResponse()              // finished before: replay it
            .map(ResponseEntity::ok)
            .orElseGet(() -> ResponseEntity.status(409).build());   // still in progress
    }
    PaymentResult result = payments.charge(req, key);   // pass the key to the provider too
    store.saveResponse(key, result);
    return ResponseEntity.ok(result);
}
```

- **Claim the key before doing the work.** "Check, then insert" has a race: two retries can both see "not found".
- **The same key with a different request body is an error.** Return 422.
- **Keep keys for a limited time,** such as 24 hours. Stripe uses about that window.
- **Pass the key on** to payment providers that support idempotency. Your own retries are then safe as well.

For message consumers, the same idea applies. Store the IDs of processed messages in the same database transaction as the business change. Skip any message whose ID is already there.

## Exactly-once: what it really means

Over an unreliable network, **exactly-once delivery** is not possible. If a sender gets no acknowledgement, it cannot know if the message was lost or only the reply was lost. So it must either retry, risking duplicates, or give up, risking loss.

What systems really provide is **exactly-once processing**, sometimes called **effectively once**:

> At-least-once delivery + idempotent processing = the effect happens once.

| Where                      | What you can get                                                       |
| -------------------------- | ---------------------------------------------------------------------- |
| Inside Kafka               | Transactions make read-process-write between Kafka topics exactly-once |
| Kafka to a database or API | At-least-once delivery; make the consumer idempotent                   |
| HTTP APIs                  | Client retries plus idempotency keys                                   |
| Across many services       | Sagas with compensating steps, plus the outbox pattern                 |

A good interview answer: "I assume at-least-once delivery and make every consumer idempotent."

## Common mistakes

- **Even-sized clusters.** 4 nodes survive no more failures than 3. Use 3, 5 or 7.
- **One consensus cluster stretched across distant regions.** Every write waits for a majority, so cross-ocean latency becomes write latency.
- **Writing your own leader election.** It is easy to get split brain. Use etcd, ZooKeeper or a Kubernetes Lease.
- **Locks without fencing tokens.** A paused old holder can still write after its lease expired.
- **"Check, then insert" for idempotency keys.** Two concurrent retries both pass the check. Use a unique constraint and claim first.
- **Believing a tool's "exactly-once" claim end to end.** It usually stops at the tool's boundary.

## How to answer in the interview

_Q: How does Raft elect a leader?_
A: Followers expect regular heartbeats from the leader. If one times out, it becomes a candidate, increases the term, votes for itself and asks the others for votes. Each node votes once per term, only for a candidate whose log is up to date. The first candidate to get a majority becomes leader, and random timeouts make split votes rare.

_Q: Why do consensus systems use a majority quorum?_
A: Any two majorities of the same cluster share at least one node. That node knows about the newer term or value, so two conflicting decisions cannot both be accepted. During a network split, only the majority side can make progress. That is also why clusters have an odd number of nodes.

_Q: What happens when a Raft cluster of 5 splits into 3 and 2?_
A: The side with 3 nodes still has a majority, so it can elect a leader and commit writes. The side with 2 cannot commit anything; an old leader there will fail to reach a majority. When the network heals, the old leader sees the higher term and steps down. The minority nodes then copy the missing entries from the new leader.

_Q: What is a fencing token, and why is it needed?_
A: It is a number that grows each time a lock or lease is granted. The protected storage remembers the highest token it has seen and rejects writes with older tokens. This matters because a lock holder can pause, for example in a long GC, and wake up after its lease expired. Without fencing, it could overwrite data written by the new holder.

_Q: How do you make a payment endpoint idempotent?_
A: The client sends a unique idempotency key with each logical payment, and reuses it on retries. The server first inserts the key into a table with a unique constraint, before charging. If the insert fails, the request is a retry, so I return the saved response, or "in progress" if it is not finished. I also reject the same key with a different request body.

_Q: Is exactly-once delivery possible?_
A: Not over an unreliable network, because a missing acknowledgement could mean either a lost message or a lost reply. Systems give at-least-once delivery and remove duplicates when processing, which gives exactly-once effects. Kafka transactions do this within Kafka. Once a consumer writes to a database or calls an API, I make that step idempotent myself.

_Q: How does Spanner get globally ordered transactions?_
A: It uses TrueTime, a clock API backed by GPS receivers and atomic clocks, which returns time as a small uncertainty interval. When a transaction commits, Spanner waits until that uncertainty has passed, which is usually a few milliseconds. After that wait, any later transaction anywhere gets a larger timestamp. Each shard also uses Paxos to replicate its data.

## Words to know

| Term                    | Meaning                                                           |
| ----------------------- | ----------------------------------------------------------------- |
| Consensus               | Machines agreeing on one value, even with failures.               |
| Quorum                  | The number of nodes needed for a decision; usually a majority.    |
| Raft                    | A consensus algorithm based on a leader and a replicated log.     |
| Paxos                   | An older, more general consensus algorithm.                       |
| Term                    | Raft's increasing election number, used to reject old leaders.    |
| Heartbeat               | A regular "I am alive" message from the leader.                   |
| Committed entry         | A log entry stored on a majority; it will not be lost.            |
| Split brain             | Two nodes both acting as leader at the same time.                 |
| Lease                   | A lock that expires unless it is renewed.                         |
| Fencing token           | An increasing number that lets storage reject stale lock holders. |
| Idempotent              | Doing it twice has the same effect as doing it once.              |
| Idempotency key         | A client-chosen ID that marks retries of the same request.        |
| At-least-once           | Every message arrives, but some may arrive more than once.        |
| Exactly-once processing | Duplicates are removed so each effect happens once.               |
