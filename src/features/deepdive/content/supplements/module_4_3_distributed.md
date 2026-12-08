# Distributed Systems & Observability — supplement

## Common mistakes across this module

- **Writing to a database and a queue in two separate steps.** One can succeed while the other fails. Use the outbox pattern.
- **Trusting "exactly-once" end to end.** Plan for duplicates and make consumers idempotent.
- **Alerting on causes instead of symptoms.** Page on user-facing SLO burn, not on high CPU.
- **Changing things before finding the cause of an incident.** Look at traces and recent changes first.

## Interview questions across this module

_Q: How do you keep two services consistent without a distributed transaction?_
A: I use the outbox pattern. The writing service saves its change and an event row in the same database transaction. A relay, or change data capture with a tool like Debezium, publishes the event to a broker. The other service updates its own data from the event, so the data is eventually consistent without dual writes.

_Q: How does Raft handle a network partition?_
A: The side with a majority of nodes can elect a leader and keep committing writes. The minority side cannot reach a majority, so it cannot commit anything. When the network heals, old leaders see the higher term and step down. The minority nodes then replace their uncommitted entries with the leader's log.

_Q: What is exactly-once processing in Kafka?_
A: It combines idempotent producers with transactions. An idempotent producer tags each message with a producer ID and a sequence number. The broker uses them to drop duplicates from retries. A transaction writes output messages and the consumer's offsets together, and readers use `read_committed`. This covers Kafka-to-Kafka flows; writes to other systems still need idempotency.

_Q: How do you set an SLO?_
A: I start from what users need and from how the service performs today. I set the target a little below current performance, which leaves an **error budget** for releases and experiments. If the budget runs out, we slow down releases and fix reliability first. A target that is too tight blocks all change, and one that is too loose means nothing.

_Q: How would you debug a sudden rise in p99 latency?_
A: I first check for a recent deploy or config change. Next I check slow dependencies, like the database, and saturation, like CPU or connection pools. If a deploy lines up with the spike, I roll back first. Then I use traces to see which step in the request takes the extra time. I change things only after I know where the time goes.
