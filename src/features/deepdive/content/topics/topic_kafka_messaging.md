# Kafka and messaging: topics, partitions, consumer groups, delivery guarantees

## In one line

Kafka is a distributed log. Producers append messages to it, and consumers read them at their own speed, as many times as they need.

## Why interviewers ask this

- Kafka is in most event-driven backends. Interviewers expect you to explain partitions, consumer groups and offsets clearly.
- Many production bugs come from messaging: lost events, duplicates, wrong order and growing lag.
- They want to hear how you make a flow reliable: idempotent consumers, the outbox pattern and dead-letter topics.

## Core ideas

```mermaid
flowchart LR
  P["Producer"] -->|key = orderId| T
  subgraph T["Topic: orders (3 partitions)"]
    P0["Partition 0"]
    P1["Partition 1"]
    P2["Partition 2"]
  end
  P0 --> C1["Consumer 1"]
  P1 --> C1
  P2 --> C2["Consumer 2"]
```

- A **topic** is a named stream of messages, like `orders`.
- A topic is split into **partitions**. Each partition is an append-only log on disk.
- Each message in a partition has a number called the **offset**. Offsets only grow.
- A **broker** is one Kafka server. A **cluster** is a group of brokers.
- Kafka keeps messages for a set time or size, for example 7 days. Reading a message does not delete it.

### Kafka 4 and KRaft

- Kafka 4.0 (March 2025) removed ZooKeeper completely. Clusters now use **KRaft**, Kafka's own Raft-based controller.
- Kafka 4.0 also made the new consumer rebalance protocol generally available. The broker now drives rebalances, so they are faster and stop fewer consumers.
- If an old answer mentions ZooKeeper for a new cluster, it is out of date.

## Partitions and keys

The producer picks a partition for each message:

- **With a key:** Kafka hashes the key. The same key always goes to the same partition.
- **Without a key:** the producer fills a batch for one partition, then moves to the next. This is called the sticky partitioner.

### Ordering

- Kafka keeps order **inside one partition only**. There is no order across partitions.
- So use the key for the thing that needs order. For example, use `orderId` as the key, so all events for one order stay in order.
- Changing the number of partitions changes where keys go. Plan the count up front.

### How many partitions

- Partitions are the unit of **parallelism**. One partition is read by at most one consumer in a group.
- So the partition count is the maximum number of consumers that can work in parallel.
- Too many partitions add overhead on the brokers. Start with a count that covers your expected peak, with some room to grow.

### Hot partitions

If one key gets most of the traffic, its partition gets overloaded. You can add a suffix to the key to spread the load, for example `userId-3`. The trade-off is that you lose order across the suffixed keys.

## Producers

```java
// An idempotent producer that waits for all in-sync replicas
var props = new Properties();
props.put("bootstrap.servers", "kafka:9092");
props.put("acks", "all");
props.put("enable.idempotence", "true");
props.put("key.serializer", StringSerializer.class.getName());
props.put("value.serializer", StringSerializer.class.getName());

try (var producer = new KafkaProducer<String, String>(props)) {
    var record = new ProducerRecord<>("orders", order.id(), toJson(order));
    producer.send(record, (meta, error) -> {
        if (error != null) log.error("Send failed for {}", order.id(), error);
    });
}
```

- `acks=all` means the leader waits until all **in-sync replicas** have the message.
- An **idempotent producer** adds a sequence number to each message. If it retries, the broker drops the duplicate.
- Since Kafka 3.0, `acks=all` and idempotence are the producer defaults. Still set them clearly in config.

## Replication

- Each partition has one **leader** and some **followers** on other brokers. A replication factor of 3 is common.
- Producers and consumers talk to the leader. Followers copy the leader's log.
- The **ISR (in-sync replicas)** is the set of replicas that are up to date.
- Set `min.insync.replicas=2` with a replication factor of 3. Then a write with `acks=all` needs at least two copies, so losing one broker does not lose data.

If a leader fails, the controller picks a new leader from the ISR.

## Consumer groups

A **consumer group** is a set of consumers that share the work of reading a topic. Each partition goes to exactly one consumer in the group.

```mermaid
flowchart LR
  subgraph T["Topic: orders"]
    P0["P0"]
    P1["P1"]
    P2["P2"]
  end
  subgraph G1["Group: email-service"]
    E1["Consumer A"]
    E2["Consumer B"]
  end
  subgraph G2["Group: analytics"]
    A1["Consumer C"]
  end
  P0 --> E1
  P1 --> E1
  P2 --> E2
  P0 --> A1
  P1 --> A1
  P2 --> A1
```

- Different groups read the same messages independently. Each group keeps its own offsets.
- Inside one group, more consumers than partitions means some consumers sit idle.
- When a consumer joins or leaves, the group **rebalances**: partitions move between consumers.

### Offsets and commits

- The consumer **commits** an offset to say "I have handled everything before this point".
- After a restart or a rebalance, it continues from the last committed offset.
- `enable.auto.commit` is `true` by default. It commits on a timer, which can mark a message as done before you have handled it.
- For reliable processing, commit **after** you handle the message.

```java
// Spring Kafka: commit only after the message is handled
@KafkaListener(topics = "orders", groupId = "email-service")
void onOrder(OrderEvent event, Acknowledgment ack) {
    emailService.sendConfirmation(event);   // must be idempotent
    ack.acknowledge();
}
```

This needs `spring.kafka.listener.ack-mode=manual` in your config.

### Consumer lag

**Lag** is how far a consumer group is behind the newest message, per partition. Growing lag means consumers are slower than producers. It is the most important Kafka metric to alert on.

## Delivery guarantees

| Guarantee     | How you get it                                  | Risk                             |
| ------------- | ----------------------------------------------- | -------------------------------- |
| At-most-once  | Commit the offset before you handle the message | A crash loses the message        |
| At-least-once | Handle the message, then commit                 | A crash causes a duplicate       |
| Exactly-once  | Kafka transactions, inside Kafka only           | Outside systems need idempotency |

### Exactly-once in Kafka

- Kafka **transactions** let a service read from one topic, write to another, and commit the offset as one atomic step.
- Consumers then read with `isolation.level=read_committed`, so they skip aborted writes.
- This only covers Kafka to Kafka. If your consumer writes to a database or calls an API, you still need an idempotent consumer.

### Idempotent consumers

Store the id of each handled message, in the same database transaction as the business change. Put a unique constraint on the id. If the same message comes again, the insert fails and you skip it.

## Reliable publishing: the outbox pattern

A common bug is to write to the database and then publish to Kafka. If the service crashes between the two, the event is lost.

```mermaid
flowchart LR
  S["Order service"] -->|one transaction| DB[("orders + outbox tables")]
  DB --> R["Outbox relay (Debezium)"]
  R --> K["Kafka topic"]
```

1. In one transaction, save the order and insert an event row into an **outbox** table.
2. A relay reads new outbox rows and publishes them to Kafka. Debezium can do this from the database log.
3. If publishing fails, the relay tries again. So the event is published at least once.

## Failures and retries

- **Retry topics:** if a message fails, send it to a retry topic that is read after a delay. The main topic keeps moving.
- **Dead-letter topic (DLT):** after a few retries, move the message to a DLT. A person or a job checks it later.
- **Poison message:** a message that always fails, for example bad JSON. Without a DLT, it blocks its partition forever.
- Spring Kafka has `DefaultErrorHandler` and `DeadLetterPublishingRecoverer` for this.

## Retention and compaction

| Setting                  | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `retention.ms`           | Delete messages older than this time                      |
| `retention.bytes`        | Delete the oldest messages when a partition gets this big |
| `cleanup.policy=compact` | Keep only the newest message for each key                 |

A **compacted topic** works like a table of the latest value per key. It is good for state, like the current address of each user.

## Kafka, RabbitMQ or SQS

| Need                                         | Good choice                     |
| -------------------------------------------- | ------------------------------- |
| Many teams read the same events, with replay | Kafka                           |
| Very high throughput, ordered per key        | Kafka                           |
| A simple job queue, ack per message          | RabbitMQ or SQS                 |
| Complex routing rules                        | RabbitMQ                        |
| No servers to run, on AWS                    | SQS, or a managed Kafka service |

Kafka 4.x also added **share groups** ("queues for Kafka", KIP-932). Consumers in a share group can read the same partition and acknowledge each message. Check that your Kafka version marks the feature as ready for production before you rely on it.

## Common mistakes

- **Expecting order across partitions.** Order holds only inside one partition. Pick the key that needs order.
- **Auto-commit with slow processing.** The offset is committed before the work is done, so a crash loses messages.
- **Consumers that are not idempotent.** At-least-once delivery means duplicates will come.
- **Writing to the database, then publishing to Kafka.** A crash between the two loses the event. Use the outbox pattern.
- **No dead-letter topic.** One bad message blocks a whole partition.
- **More consumers than partitions.** The extra consumers do nothing.
- **Not watching consumer lag.** Problems stay hidden until users notice old data.

## How to answer in the interview

_Q: What is a partition, and why does it matter?_
A: A partition is one ordered log inside a topic. Kafka spreads partitions across brokers, so partitions give both scale and parallel reading. Order is kept inside a partition, but not across partitions. So I choose the message key carefully, for example the order id, to keep related events in order.

_Q: How do consumer groups work?_
A: A consumer group shares the work of reading a topic. Each partition goes to exactly one consumer in the group, so the partition count limits the parallelism. Different groups read the same data independently, each with its own offsets. When consumers join or leave, the group rebalances and moves partitions between them.

_Q: How do you avoid losing messages in Kafka?_
A: On the producer, I use `acks=all` with idempotence turned on. On the topic, I use a replication factor of 3 with `min.insync.replicas=2`. On the consumer, I commit offsets only after the message is handled. And for events that come from a database change, I use the outbox pattern.

_Q: Does Kafka give exactly-once delivery?_
A: Inside Kafka, yes: transactions let a service read, write and commit offsets as one atomic step. But the network can still deliver a message twice to a consumer that talks to other systems. So for a database write or an API call, I make the consumer idempotent. I store each handled message id with a unique constraint, in the same transaction as the change.

_Q: Consumer lag is growing. What do you check?_
A: First I check if the input rate went up, or if processing got slower. Slow processing often comes from a slow database or API that the consumer calls. If the work is fine but there is just more of it, I add consumers, up to the number of partitions. If one partition has most of the lag, it is a hot key, and I look at the key design.

_Q: What is the outbox pattern, and why use it?_
A: Writing to the database and then to Kafka is not atomic. If the service crashes between them, the event is lost. With the outbox pattern, I save the business change and an event row in one transaction. A relay, often Debezium, then publishes the outbox rows to Kafka, so every committed change produces its event.

_Q: When would you pick RabbitMQ or SQS instead of Kafka?_
A: I pick Kafka when many services read the same events, or when I need replay and very high throughput. For a simple job queue, where each task is done once and acknowledged, RabbitMQ or SQS is simpler. RabbitMQ is also good for complex routing rules. SQS is the easy choice on AWS when I do not want to run brokers.

## Words to know

| Term                | Meaning                                                             |
| ------------------- | ------------------------------------------------------------------- |
| Topic               | A named stream of messages.                                         |
| Partition           | One ordered, append-only log inside a topic.                        |
| Offset              | The position of a message in a partition.                           |
| Broker              | One Kafka server.                                                   |
| KRaft               | Kafka's built-in controller, which replaced ZooKeeper in Kafka 4.0. |
| Consumer group      | Consumers that share the partitions of a topic.                     |
| Rebalance           | Moving partitions between consumers when the group changes.         |
| Commit              | Saving the offset a consumer has handled up to.                     |
| Consumer lag        | How far a consumer group is behind the newest message.              |
| ISR                 | In-sync replicas: copies that are up to date with the leader.       |
| Idempotent producer | A producer whose retries do not create duplicates.                  |
| Outbox pattern      | Saving events in the database first, then publishing them.          |
| Dead-letter topic   | A topic for messages that keep failing.                             |
| Log compaction      | Keeping only the newest message for each key.                       |
| Parallelism         | Doing many pieces of work at the same time.                         |
