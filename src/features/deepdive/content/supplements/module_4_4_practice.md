# System Design Practice — supplement

## A method for any system design question

1. **Clarify the scope.** List the main features and the non-functional needs: read/write ratio, latency, consistency, durability, regions and legal limits.
2. **Estimate the size.** Work out requests per second, storage and bandwidth at peak. Plan for 2–3 times the expected peak.
3. **Sketch the data model.** Name the main entities and how they are read and written. Choose the partition key and the type of store from the access pattern.
4. **Walk one request.** Trace `client → API → service → store → response` from end to end, with rough latencies.
5. **Find the hot spots.** Point out caches, queues and fan-out choices, and the failure modes of each.
6. **Cover failures.** What if a node dies or a region fails? What if a message is lost, a retry duplicates it, or traffic grows 10 times?
7. **Say what you would leave out of version 1.** For example, "I would not build multi-region writes on day one." This shows judgement about cost and risk.
