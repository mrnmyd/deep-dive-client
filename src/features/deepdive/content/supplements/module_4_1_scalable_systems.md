# Components of Scalable Systems — supplement

## Common mistakes across this module

- **Caching without a plan for stale data.** Decide how each cached value is updated or expired before you add it.
- **Expecting consistent hashing to fix hot keys.** It only reduces data movement when nodes change. A single hot key still lands on one node.
- **Choosing GraphQL only because a team likes it.** Without limits and batching, it can expose N+1 queries to the public.
- **Choosing Kafka without needing replay or high throughput.** RabbitMQ or a managed queue is simpler for task queues with routing.

## Interview questions across this module

_Q: How does consistent hashing handle uneven load?_
A: Plain consistent hashing can give some nodes much larger parts of the ring. **Virtual nodes** fix this: each server takes many positions on the ring, so the load evens out. For one very hot key, I add a cache in front of it or copy it to several nodes. Consistent hashing alone does not solve hot keys.

_Q: When would you put Redis in front of your database?_
A: When reads are much more common than writes, read latency matters, and the data can be a little stale. I cache only data that is read often, and I choose an expiry or update strategy for each type. I also plan for a cold or failed cache, so the database is not overloaded when it happens. Caching everything is a common mistake.

_Q: How do you choose between REST and gRPC for a new internal API?_
A: I use gRPC between services when I want a strict contract, small binary messages and streaming. I use REST when browsers, partners or simple tools call the API, because everything understands HTTP and JSON. A common mix is gRPC inside the cluster and REST at the edge. Either way, I version the contract and keep changes backward compatible.

_Q: How would you protect a cache from a stampede?_
A: A stampede is when a popular key expires and many requests hit the database at once. I let only one request rebuild the value, using a lock or request coalescing. The others wait or get the old value. I add a little randomness to expiry times so keys do not all expire together. Serving slightly stale data while one worker refreshes it also helps.

_Q: What does Kafka guarantee?_
A: Messages in one partition keep their order, and they are durable once enough replicas have them, with `acks=all`. There is no order across partitions, so I choose the key so that related messages share a partition. Idempotent producers stop duplicates from producer retries. Transactions give exactly-once processing between Kafka topics, but writes to other systems need idempotent consumers.
