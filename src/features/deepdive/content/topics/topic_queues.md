# Queues: priority queues, deques, sliding window maximum

## In one line

A queue is "first in, first out" (FIFO): you add at the back and remove from the front. A deque lets you add and remove at both ends. A priority queue always gives you the smallest or largest item first.

## Why interviewers ask this

- Queues drive breadth-first search (BFS), which finds shortest paths in unweighted graphs and grids.
- The **monotonic deque** solves "sliding window maximum" in O(n). It is a common follow-up to the brute-force answer.
- Backend work uses queues everywhere: thread pools, producer-consumer code, rate limiting and message brokers.

## The basics

```mermaid
flowchart LR
  In["offer(E)"] --> Back["back"]
  subgraph Q["Queue"]
    direction RL
    Back --- D["D"] --- C["C"] --- B["B"] --- A["A"] --- Front["front"]
  end
  Front --> Out["poll() returns A"]
```

In Java, use `ArrayDeque` for a plain queue or deque. It is faster than `LinkedList`, because it does not create a node object for every item.

| Action | `Queue` method | Front of a `Deque` | Back of a `Deque` |
| ------ | -------------- | ------------------ | ----------------- |
| Add    | `offer`        | `offerFirst`       | `offerLast`       |
| Remove | `poll`         | `pollFirst`        | `pollLast`        |
| Look   | `peek`         | `peekFirst`        | `peekLast`        |

`add`, `remove` and `element` do the same work, but throw an exception when they fail. `offer`, `poll` and `peek` return `false` or `null` instead.

## Queues drive BFS

**Breadth-first search** visits nodes in order of distance from the start. The queue holds the **frontier**: nodes found but not visited yet.

```java
// BFS shortest distance in an unweighted graph
Map<Integer, Integer> bfs(Map<Integer, List<Integer>> graph, int start) {
    Map<Integer, Integer> dist = new HashMap<>(Map.of(start, 0));
    Deque<Integer> queue = new ArrayDeque<>(List.of(start));
    while (!queue.isEmpty()) {
        int node = queue.poll();
        for (int next : graph.getOrDefault(node, List.of())) {
            if (!dist.containsKey(next)) {   // mark when added, not when polled
                dist.put(next, dist.get(node) + 1);
                queue.offer(next);
            }
        }
    }
    return dist;
}
```

Mark a node as seen when you add it to the queue. If you wait until you poll it, the same node can be added many times.

### BFS variations

- **Level by level:** read `queue.size()` at the start of each round, and process exactly that many nodes. Use this for "level order traversal" of a tree.
- **Multi-source BFS:** put all start points in the queue at the start. "Rotting Oranges" works this way: every rotten orange starts at distance 0.
- **0-1 BFS:** when edges cost 0 or 1, use a deque. Add 0-cost neighbours at the front and 1-cost neighbours at the back. It is O(V + E), faster than Dijkstra.

## Priority queues

A **priority queue** always removes the item with the highest priority, not the oldest one. Java's `PriorityQueue` is a **min-heap**: `poll()` returns the smallest item.

| Operation        | Cost     |
| ---------------- | -------- |
| `offer`          | O(log n) |
| `poll`           | O(log n) |
| `peek`           | O(1)     |
| `remove(Object)` | O(n)     |

```java
// Min-heap, max-heap and a custom order
PriorityQueue<Integer> minHeap = new PriorityQueue<>();
PriorityQueue<Integer> maxHeap = new PriorityQueue<>(Comparator.reverseOrder());
PriorityQueue<Task> byDeadline =
    new PriorityQueue<>(Comparator.comparing(Task::deadline).thenComparing(Task::id));
```

Common uses are top-k problems, merging k sorted lists, Dijkstra's shortest path and scheduling by time. The heaps page explains how the heap works inside.

Iterating over a `PriorityQueue` does **not** give sorted order. Only repeated `poll()` calls do.

## Sliding window maximum

**Problem:** given an array and a window size `k`, return the largest value in every window of `k` items.

- Checking each window is O(n × k).
- A **monotonic deque** does it in O(n). It holds indexes, and their values decrease from front to back. So the front is always the maximum of the current window.

```java
// Sliding window maximum: O(n) time, O(k) space
int[] maxSlidingWindow(int[] nums, int k) {
    int[] result = new int[nums.length - k + 1];
    Deque<Integer> dq = new ArrayDeque<>();   // indexes; values decrease
    for (int i = 0; i < nums.length; i++) {
        if (!dq.isEmpty() && dq.peekFirst() <= i - k) dq.pollFirst();   // left the window
        while (!dq.isEmpty() && nums[dq.peekLast()] <= nums[i]) {
            dq.pollLast();   // a smaller, older value can never be the max again
        }
        dq.offerLast(i);
        if (i >= k - 1) result[i - k + 1] = nums[dq.peekFirst()];
    }
    return result;
}
```

Trace for `nums = [1, 3, -1, -3, 5, 3, 6, 7]` and `k = 3`:

| i   | nums[i] | Deque (indexes) after step | Window      | Max |
| --- | ------- | -------------------------- | ----------- | --- |
| 2   | -1      | [1, 2]                     | [1, 3, -1]  | 3   |
| 3   | -3      | [1, 2, 3]                  | [3, -1, -3] | 3   |
| 4   | 5       | [4]                        | [-1, -3, 5] | 5   |
| 5   | 3       | [4, 5]                     | [-3, 5, 3]  | 5   |
| 6   | 6       | [6]                        | [5, 3, 6]   | 6   |
| 7   | 7       | [7]                        | [3, 6, 7]   | 7   |

Each index is added once and removed at most once, so the total work is O(n).

## Circular buffers

A **circular buffer** (ring buffer) is a queue on a fixed-size array. A head index and a tail index move forward and wrap around to the start.

- Add and remove are O(1), with no memory allocation after creation.
- It is used for audio buffers, logging, and fast messaging libraries like the LMAX Disruptor.
- `ArrayDeque` is a circular buffer that grows when it is full.

## Queues in backend code

| Need                                | Java class                                  |
| ----------------------------------- | ------------------------------------------- |
| Single-thread queue or deque        | `ArrayDeque`                                |
| Producer-consumer with a size limit | `ArrayBlockingQueue`, `LinkedBlockingQueue` |
| Many threads, no blocking           | `ConcurrentLinkedQueue`                     |
| Tasks run at a time                 | `DelayQueue`, `ScheduledExecutorService`    |
| Thread-safe priority                | `PriorityBlockingQueue`                     |

A **bounded** queue has a size limit. It gives **backpressure**: when consumers are slow, producers wait or are rejected, so memory does not run out. An unbounded queue in a thread pool can grow until the service crashes.

## Common mistakes

- **Marking BFS nodes as seen when you poll them.** Mark them when you add them, or nodes are added many times.
- **Using `LinkedList` as a queue.** `ArrayDeque` is faster.
- **Expecting sorted order when iterating a `PriorityQueue`.** Only `poll()` gives items in order.
- **Changing an item while it is inside a `PriorityQueue`.** The heap order breaks silently. Remove it, change it, and add it again.
- **Storing values instead of indexes in the window deque.** You then cannot tell when an item has left the window.
- **Unbounded work queues in production.** Use a bounded queue and decide what happens when it is full.

## How to answer in the interview

_Q: How does sliding window maximum work in O(n)?_
A: I keep a deque of indexes whose values decrease from front to back. For each new item, I remove the front index if it has left the window. Then I remove smaller values from the back, because they can never be the maximum again. The front is then the maximum, and each index is added and removed at most once.

_Q: Why does BFS find the shortest path in an unweighted graph?_
A: The queue processes nodes in order of distance from the start. All nodes at distance 1 come before any node at distance 2, and so on. So the first time BFS reaches a node, it has used the fewest edges. For weighted edges, I would use Dijkstra with a priority queue instead.

_Q: Why does Dijkstra's algorithm use a priority queue?_
A: At each step, Dijkstra needs the unvisited node with the smallest known distance. A priority queue gives it in O(log n), instead of scanning all nodes. With lazy deletion, I skip old entries when I poll them. The total time is O((V + E) log V).

_Q: How would you keep first-in, first-out order for items with the same priority?_
A: I add a sequence number to each item when I insert it. The comparator compares priority first, then the sequence number. Java's `PriorityQueue` does not keep insertion order for equal items on its own. Another option is one FIFO queue per priority level, if there are only a few levels.

_Q: Why should a thread pool use a bounded queue?_
A: With an unbounded queue, tasks pile up in memory when workers are slow, and the service can run out of memory. A bounded queue gives backpressure: when it is full, the pool rejects or slows down new work. I choose a rejection policy, like caller-runs, on purpose. I also watch the queue size as a metric.

_Q: What is a circular buffer, and where is it used?_
A: It is a fixed-size array with head and tail indexes that wrap around to the start. Adding and removing are O(1), and it never allocates new memory after it is created. That makes it good for audio buffers, logs of recent events and fast messaging. `ArrayDeque` uses the same idea, but grows when full.

## Words to know

| Term            | Meaning                                                      |
| --------------- | ------------------------------------------------------------ |
| Queue           | A first in, first out (FIFO) collection.                     |
| Deque           | A double-ended queue: add and remove at both ends.           |
| Priority queue  | A queue that removes the highest-priority item first.        |
| Min-heap        | A heap where the smallest item is at the top.                |
| BFS             | Breadth-first search: visit nodes in order of distance.      |
| Frontier        | Nodes found but not visited yet in a search.                 |
| Monotonic deque | A deque whose values stay in increasing or decreasing order. |
| Circular buffer | A fixed-size queue on an array whose indexes wrap around.    |
| Bounded queue   | A queue with a size limit.                                   |
| Backpressure    | Slowing producers down when consumers cannot keep up.        |
