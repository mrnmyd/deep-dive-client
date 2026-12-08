# Collections: HashMap internals, ConcurrentHashMap, CopyOnWriteArrayList, BlockingQueue

## In one line

The Java Collections Framework gives you ready-made data structures: lists, sets, maps and queues. Picking the right one, and knowing how it works inside, decides both speed and thread safety.

## Why interviewers ask this

- "How does `HashMap` work?" is one of the most asked Java questions at every level.
- Wrong collection choices cause real production problems: slow lookups, memory leaks and concurrency bugs.
- The answer shows if you understand hashing, `equals`/`hashCode`, and thread safety.

## Choosing the right collection

| Need                                 | Use                  | Get / add cost                        |
| ------------------------------------ | -------------------- | ------------------------------------- |
| List with fast access by index       | `ArrayList`          | O(1) get, O(1) add at end (amortized) |
| Fast lookup by key                   | `HashMap`            | O(1) average                          |
| Keys in sorted order                 | `TreeMap`            | O(log n)                              |
| Keys in insertion order              | `LinkedHashMap`      | O(1)                                  |
| Unique values                        | `HashSet`            | O(1) average                          |
| Unique values in sorted order        | `TreeSet`            | O(log n)                              |
| Queue or stack                       | `ArrayDeque`         | O(1) at both ends                     |
| Always get the smallest (or largest) | `PriorityQueue`      | O(log n) add/remove                   |
| Shared map between threads           | `ConcurrentHashMap`  | O(1) average                          |
| Producer-consumer between threads    | `ArrayBlockingQueue` | O(1)                                  |

### `ArrayList` vs `LinkedList`

- `ArrayList` stores items in an array. Access by index is O(1), and it is cache-friendly.
- `LinkedList` stores nodes with pointers. Adding in the middle is O(1) only if you already have the node; finding it is O(n).
- In practice, `ArrayList` is faster for almost everything. For a queue or stack, use `ArrayDeque`.

## HashMap internals

```mermaid
flowchart LR
  K["key"] --> H["hashCode()"] --> S["spread bits"] --> I["index = hash & (n - 1)"]
  I --> B0["bucket 0"]
  I --> B1["bucket 1: A -> B (linked list)"]
  I --> B2["bucket 2: tree (8+ entries)"]
```

### How `put` works

1. Call `key.hashCode()`.
2. Mix the high bits into the low bits (`h ^ (h >>> 16)`), so keys spread better.
3. Find the bucket: `index = hash & (capacity - 1)`. Capacity is always a power of two, so this is a fast replacement for `%`.
4. If the bucket is empty, store a new node there.
5. If not, walk the nodes. If a node has the same hash and `equals()` returns true, replace its value. Otherwise add a new node.

`get` follows the same steps and returns the value of the matching node.

### Collisions

- A **collision** is when two keys land in the same bucket.
- Entries in one bucket form a linked list.
- Since Java 8, a bucket with **8 or more** entries turns into a **red-black tree** (if the table has at least 64 buckets). Lookups in that bucket become O(log n) instead of O(n).
- This protects against bad hash functions and hash-flooding attacks.

### Resizing

- **Load factor** is 0.75 by default. When size is more than capacity × 0.75, the map doubles its capacity.
- Resizing moves every entry to the new table, so it is expensive.
- If you know the size, create the map with enough capacity. In Java 19+, `HashMap.newHashMap(expectedSize)` does the math for you.

### The `equals` and `hashCode` contract

- If two objects are equal, they **must** have the same `hashCode`.
- Two objects with the same `hashCode` do not have to be equal (that is a collision).
- If you override `equals` and not `hashCode`, equal keys go to different buckets, and `get` returns `null`.
- **Records** generate correct `equals` and `hashCode` for you.

### Mutable keys

- If you change a field used in `hashCode` after putting the key in the map, the key is now in the wrong bucket.
- The entry is "lost": `get` cannot find it, but it still uses memory.
- Use immutable keys, like `String`, `Integer` or records.

### Null and ordering

- `HashMap` allows one `null` key and many `null` values.
- It does **not** keep any order. Use `LinkedHashMap` or `TreeMap` if you need order.
- It is **not thread-safe**. Concurrent writes can lose data or corrupt the map.

## ConcurrentHashMap

`ConcurrentHashMap` is the thread-safe map for shared data. It does not lock the whole map.

### How it works (Java 8+)

- **Empty bucket**: the new node is added with **CAS**, no lock.
- **Non-empty bucket**: the thread locks only the **first node** of that bucket with `synchronized`. Other buckets stay free.
- **Reads** do not lock at all. They use `volatile` reads.
- **Resizing** is shared: several threads help move entries to the new table.

```mermaid
flowchart LR
  W1["Thread 1 writes bucket 3"] --> L3["lock on bucket 3 only"]
  W2["Thread 2 writes bucket 7"] --> L7["lock on bucket 7 only"]
  R["Thread 3 reads any bucket"] --> NoLock["no lock"]
```

### Things to know

- It does **not** allow `null` keys or values. `null` would be ambiguous: is the key missing, or is the value null?
- `size()` is an estimate while other threads are writing.
- Use atomic methods for read-then-write logic: `computeIfAbsent`, `compute`, `merge`, `putIfAbsent`.

```java
// Wrong: two threads can both see "missing" and both put.
if (!map.containsKey(key)) map.put(key, load(key));

// Right: one atomic step.
map.computeIfAbsent(key, k -> load(k));
```

- Keep the function in `computeIfAbsent` short. It runs while the bucket is locked.

### Why not `Collections.synchronizedMap` or `Hashtable`?

- They lock the **whole map** for every call, so only one thread can work at a time.
- Under load, this becomes a bottleneck. `ConcurrentHashMap` scales much better.

## CopyOnWriteArrayList

- Every write (add, set, remove) **copies the whole array**, then swaps the reference.
- Reads use the current array with no lock.
- Iterators see a snapshot, so they never throw `ConcurrentModificationException`.
- **Use it** when reads are very common and writes are rare. Example: a list of event listeners.
- **Do not use it** for lists that change often. Every write costs O(n) memory and time.

## BlockingQueue

A `BlockingQueue` connects **producers** and **consumers** in different threads. It is the base of most thread pools.

```mermaid
flowchart LR
  P1["Producer"] -->|put| Q["BlockingQueue"]
  P2["Producer"] -->|put| Q
  Q -->|take| C1["Consumer"]
  Q -->|take| C2["Consumer"]
```

| Method                                | When the queue is full / empty      |
| ------------------------------------- | ----------------------------------- |
| `put` / `take`                        | Wait until space / an item is there |
| `offer` / `poll`                      | Return `false` / `null` right away  |
| `offer(e, timeout)` / `poll(timeout)` | Wait up to the timeout              |
| `add` / `remove`                      | Throw an exception                  |

| Implementation          | Notes                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `ArrayBlockingQueue`    | **Bounded**. Fixed size array. Gives natural back-pressure.                                                   |
| `LinkedBlockingQueue`   | **Optionally bounded**. Without a capacity, the limit is `Integer.MAX_VALUE`, so it is effectively unbounded. |
| `SynchronousQueue`      | No storage. Each `put` waits for a `take`. Used by cached thread pools.                                       |
| `PriorityBlockingQueue` | Unbounded, ordered by priority.                                                                               |
| `DelayQueue`            | An item can be taken only after its delay ends. Good for scheduled retries.                                   |

- A **bounded** queue gives **back-pressure**: when consumers are slow, producers have to wait. This protects memory.
- An unbounded queue hides the problem until the app runs out of memory.

## TreeMap and ConcurrentSkipListMap

- `TreeMap` is a **red-black tree**. Keys stay sorted, and operations are O(log n).
- It has useful range methods: `floorKey`, `ceilingKey`, `headMap`, `tailMap`, `subMap`.
- Example: find the price tier for an amount with `floorEntry(amount)`.
- `ConcurrentSkipListMap` is the thread-safe sorted map. It uses a skip list instead of a tree.

## LinkedHashMap

- Keeps a linked list through all entries, so iteration order is predictable.
- By default the order is **insertion order**.
- With `accessOrder = true`, each `get` moves the entry to the end. Combined with `removeEldestEntry`, this gives a simple **LRU cache**.

```java
// Simple LRU cache with max 100 entries (not thread-safe).
class LruCache<K, V> extends LinkedHashMap<K, V> {
    LruCache() { super(16, 0.75f, true); }   // true = access order
    @Override
    protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > 100;
    }
}
```

For production caches, use a library like **Caffeine**. It is thread-safe and has better eviction.

## Modern collection APIs

- **Immutable factories** (Java 9+): `List.of`, `Set.of`, `Map.of`. They do not allow `null` and throw on any change.
- **Sequenced collections** (Java 21): `getFirst()`, `getLast()`, `addFirst()`, `reversed()` on lists, deques, `LinkedHashSet` and `LinkedHashMap`.
- `Collections.unmodifiableList(list)` is only a read-only **view**. If someone changes the original list, the view changes too. `List.copyOf` makes a real copy.

## Fail-fast iterators

- Most non-concurrent collections have **fail-fast** iterators.
- If the collection changes while you iterate (not through the iterator), you get `ConcurrentModificationException`.
- To remove while iterating, use `iterator.remove()` or `list.removeIf(...)`.
- Concurrent collections have **weakly consistent** iterators. They never throw, but may not show the latest changes.

## Common mistakes

- **Overriding `equals` without `hashCode`.** `HashMap` and `HashSet` stop working correctly.
- **Using mutable objects as map keys.** The entry gets lost after the key changes.
- **Sharing a `HashMap` between threads.** Use `ConcurrentHashMap`.
- **Check-then-act on `ConcurrentHashMap`.** `containsKey` then `put` is not atomic. Use `computeIfAbsent` or `putIfAbsent`.
- **Unbounded `LinkedBlockingQueue` in production.** Give it a capacity.
- **`CopyOnWriteArrayList` for data that changes often.** Every write copies the whole array.
- **Removing items inside a for-each loop.** Use `removeIf` or the iterator.

## How to answer in the interview

_Q: How does `HashMap` work internally?_
A: It is an array of buckets. For `put`, it takes the key's `hashCode`, mixes the bits, and uses it to find a bucket index. If the bucket has entries, it compares keys with `equals` and replaces the value or adds a new node. Since Java 8, a bucket with 8 or more entries becomes a red-black tree, and the map doubles its size when it is 75% full.

_Q: What happens if you override `equals` but not `hashCode`?_
A: Two equal objects can get different hash codes, so they go to different buckets. Then `get` with an equal key looks in the wrong bucket and returns `null`. A `HashSet` can also keep two "equal" objects. So I always override both, or I use a record, which generates both correctly.

_Q: How is `ConcurrentHashMap` thread-safe without locking the whole map?_
A: It locks only one bucket at a time. An empty bucket is filled with a CAS operation, with no lock at all. For a non-empty bucket, it synchronizes only on the first node of that bucket. Reads do not lock, so many threads can read and write different buckets at the same time.

_Q: Why does `ConcurrentHashMap` not allow null?_
A: In a concurrent map, `null` from `get` would be ambiguous. It could mean the key is missing, or the value is `null`. In a single-threaded map you can check with `containsKey`, but in a concurrent map another thread can change the map between the two calls. So they disallowed `null` to avoid this problem.

_Q: When would you use `CopyOnWriteArrayList`?_
A: When reads are very frequent and writes are rare, like a list of event listeners. Reads and iteration need no lock, because they work on a snapshot. The trade-off is that every write copies the whole array. So for a list that changes often, it is a bad choice.

_Q: What is the difference between `ArrayBlockingQueue` and `LinkedBlockingQueue`?_
A: `ArrayBlockingQueue` is always bounded and uses a fixed array. `LinkedBlockingQueue` is optionally bounded, and without a capacity it is effectively unbounded. In production I prefer a bounded queue, because it gives back-pressure. With an unbounded queue, a slow consumer can make the queue grow until the app runs out of memory.

_Q: How would you build an LRU cache in Java?_
A: The simple way is a `LinkedHashMap` with access order turned on, and `removeEldestEntry` returning true when the size is over the limit. Each `get` moves the entry to the end, so the oldest unused entry is removed first. This is not thread-safe, so for production I would use Caffeine. In an interview coding round, I can also build it with a `HashMap` and a doubly linked list.

## Words to know

| Term               | Meaning                                                               |
| ------------------ | --------------------------------------------------------------------- |
| Bucket             | One slot in the hash table array.                                     |
| Collision          | Two keys land in the same bucket.                                     |
| Load factor        | How full the map can get before it resizes (default 0.75).            |
| Amortized O(1)     | Usually O(1); sometimes slower (like a resize), but cheap on average. |
| Red-black tree     | A self-balancing sorted tree with O(log n) operations.                |
| CAS                | Compare-and-swap: update a value only if it has not changed.          |
| Back-pressure      | Slowing down producers when consumers cannot keep up.                 |
| Fail-fast iterator | Throws `ConcurrentModificationException` if the collection changes.   |
| Weakly consistent  | Never throws, but may not show the very latest changes.               |
| LRU                | Least Recently Used: remove the entry that was used longest ago.      |
