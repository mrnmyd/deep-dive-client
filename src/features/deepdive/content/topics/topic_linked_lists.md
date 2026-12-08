# Linked Lists: singly, doubly, circular, Floyd cycle, LRU cache

## In one line

A linked list stores each element in a node that points to the next node. You cannot jump to position `k` quickly. But once you hold a node, you can add or remove it in O(1).

## Why interviewers ask this

- Linked list problems test careful pointer work: one wrong assignment and you lose the rest of the list.
- A few patterns solve most of them: dummy node, reverse, fast and slow pointers.
- The LRU cache is a classic design question, and it combines a hash map with a doubly linked list.

## Types of linked list

| Type     | Each node has                     | Good for                                  |
| -------- | --------------------------------- | ----------------------------------------- |
| Singly   | `val`, `next`                     | Simple stacks and queues; least memory    |
| Doubly   | `val`, `next`, `prev`             | LRU caches, deques, removing a known node |
| Circular | The last node points to the first | Round-robin turns, ring buffers           |

```mermaid
flowchart LR
  subgraph Singly
    S1["1"] --> S2["2"] --> S3["3"] --> SN["null"]
  end
  subgraph Doubly
    D1["1"] <--> D2["2"] <--> D3["3"]
  end
  subgraph Circular
    C1["1"] --> C2["2"] --> C3["3"] --> C1
  end
```

### Linked list vs array

| Operation                  | Array          | Linked list                                           |
| -------------------------- | -------------- | ----------------------------------------------------- |
| Read item `k`              | O(1)           | O(k): walk from the head                              |
| Add or remove at the front | O(n)           | O(1)                                                  |
| Add or remove a known node | O(n): shift    | O(1) (doubly linked)                                  |
| Memory per item            | Just the value | Value plus one or two pointers, plus an object header |
| CPU cache use              | Very good      | Poor: nodes are spread out                            |

In real Java code, `ArrayList` or `ArrayDeque` is almost always faster than `LinkedList`. Linked lists matter more in interviews and inside other data structures.

## Core patterns

### The dummy node

A **dummy node** (also called a **sentinel**) is a fake node placed before the head. With it, removing or inserting at the head is no longer a special case.

```java
// Remove all nodes with value val, using a dummy node
ListNode removeElements(ListNode head, int val) {
    ListNode dummy = new ListNode(0, head);
    ListNode curr = dummy;
    while (curr.next != null) {
        if (curr.next.val == val) curr.next = curr.next.next;
        else curr = curr.next;
    }
    return dummy.next;   // the real head, which may have changed
}
```

### Reverse a list

```java
// Reverse in place: O(n) time, O(1) space
ListNode reverse(ListNode head) {
    ListNode prev = null, curr = head;
    while (curr != null) {
        ListNode next = curr.next;   // save next before we overwrite it
        curr.next = prev;
        prev = curr;
        curr = next;
    }
    return prev;   // the new head
}
```

Many problems build on these four lines. Examples are reversing in groups of `k`, and checking a palindrome by reversing the second half.

### Merge two sorted lists

```java
// Merge two sorted lists: O(n + m)
ListNode merge(ListNode a, ListNode b) {
    ListNode dummy = new ListNode(0), tail = dummy;
    while (a != null && b != null) {
        if (a.val <= b.val) { tail.next = a; a = a.next; }
        else { tail.next = b; b = b.next; }
        tail = tail.next;
    }
    tail.next = (a != null) ? a : b;   // attach the rest
    return dummy.next;
}
```

## Fast and slow pointers

Two pointers start at the head. The **slow** one moves one step, and the **fast** one moves two steps.

- **Middle of a list:** when fast reaches the end, slow is in the middle.
- **Remove the n-th node from the end:** move one pointer `n` steps ahead first, then move both by one step.
- **Cycle detection:** see Floyd's algorithm below.

## Floyd's cycle detection

**Problem:** a node's `next` may point back to an earlier node, making a cycle. Find out if there is one, using O(1) extra space.

```java
// Floyd's tortoise and hare: O(n) time, O(1) space
boolean hasCycle(ListNode head) {
    ListNode slow = head, fast = head;
    while (fast != null && fast.next != null) {
        slow = slow.next;
        fast = fast.next.next;
        if (slow == fast) return true;   // they met inside the cycle
    }
    return false;   // fast reached the end, so there is no cycle
}
```

**Why it works:** inside the cycle, fast gains one step on slow each turn. So the gap shrinks by one each time, and they must meet.

### Finding where the cycle starts

```mermaid
flowchart LR
  H["head"] -->|"a steps"| S["cycle start"]
  S -->|"b steps"| M["meeting point"]
  M -->|"c steps"| S
```

- When they meet, slow has walked `a + b` steps. Fast has walked twice that, `2(a + b)`.
- Fast has also gone round the cycle some whole number of times more. This gives `a = c`, plus whole loops of the cycle.
- So: move one pointer back to the head. Move both one step at a time. They meet at the start of the cycle.

## LRU cache

An **LRU (least recently used) cache** has a fixed size. When it is full, it removes the item that was used longest ago. Both `get` and `put` must be O(1).

The design uses two structures:

- A **hash map** from key to node, for O(1) lookup.
- A **doubly linked list** in order of use. The most recent node is at the head, and the least recent is at the tail.

```mermaid
flowchart LR
  subgraph List["Doubly linked list: most recent to least recent"]
    H["head (dummy)"] <--> A["A"] <--> B["B"] <--> C["C"] <--> T["tail (dummy)"]
  end
  M["Hash map: key to node"] -.-> A
  M -.-> B
  M -.-> C
```

```java
// LRU cache, part 1: fields and list helpers
class LRUCache {
    static final class Node { int key, val; Node prev, next; }

    private final int capacity;
    private final Map<Integer, Node> map = new HashMap<>();
    private final Node head = new Node(), tail = new Node();   // dummies

    LRUCache(int capacity) {
        this.capacity = capacity;
        head.next = tail;
        tail.prev = head;
    }

    private void unlink(Node n) { n.prev.next = n.next; n.next.prev = n.prev; }

    private void addFirst(Node n) {
        n.prev = head; n.next = head.next;
        head.next.prev = n; head.next = n;
    }
```

```java
    // LRU cache, part 2: get and put
    public int get(int key) {
        Node n = map.get(key);
        if (n == null) return -1;
        unlink(n);
        addFirst(n);   // mark as most recently used
        return n.val;
    }

    public void put(int key, int val) {
        Node n = map.get(key);
        if (n != null) { n.val = val; unlink(n); addFirst(n); return; }
        if (map.size() == capacity) {
            Node lru = tail.prev;   // least recently used
            unlink(lru);
            map.remove(lru.key);
        }
        n = new Node(); n.key = key; n.val = val;
        map.put(key, n);
        addFirst(n);
    }
}
```

The node stores its key, so that eviction can also remove it from the map.

### The short answer in Java

`LinkedHashMap` can keep entries in access order. Override `removeEldestEntry` and you have an LRU cache in a few lines.

```java
// LRU cache with LinkedHashMap (accessOrder = true)
class LruMap<K, V> extends LinkedHashMap<K, V> {
    private final int capacity;
    LruMap(int capacity) { super(16, 0.75f, true); this.capacity = capacity; }
    @Override protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > capacity;
    }
}
```

In an interview, mention this, then build the hash map and list version if they ask. In production, use a library like **Caffeine**. It uses W-TinyLFU, which counts how often keys are used, and usually gets more cache hits than plain LRU.

## Common mistakes

- **Losing the rest of the list.** Save `curr.next` before you change it.
- **Null pointer errors with fast pointers.** Check both `fast != null` and `fast.next != null` before `fast.next.next`.
- **Special code for the head.** Use a dummy node instead, and return `dummy.next`.
- **Forgetting the key in the LRU node.** Without it, you cannot remove the evicted node from the map.
- **Using `java.util.LinkedList` for performance.** It is slower than `ArrayList` or `ArrayDeque` for most work.
- **Not thinking about thread safety.** A plain LRU cache is not safe for many threads.

## How to answer in the interview

_Q: How do you reverse a linked list?_
A: I keep three references: `prev`, `curr` and `next`. In each step I save `curr.next`, point `curr.next` back to `prev`, and then move `prev` and `curr` forward by one. When `curr` is null, `prev` is the new head. It is O(n) time and O(1) space.

_Q: How does Floyd's algorithm detect a cycle, and how do you find its start?_
A: A slow pointer moves one step and a fast pointer moves two. If there is a cycle, fast gains one step per turn, so they must meet inside it. To find the start, I move one pointer back to the head and move both one step at a time. The math shows the distance from the head to the start equals the distance from the meeting point to the start, so they meet there.

_Q: Why does an LRU cache use both a hash map and a doubly linked list?_
A: The hash map finds a node by key in O(1). The doubly linked list keeps the order of use, and it can move or remove a known node in O(1). Neither works alone, because a map has no order and a list needs O(n) to find a key. In Java, `LinkedHashMap` with access order gives the same result.

_Q: How would you make the LRU cache thread-safe?_
A: The simplest way is one lock around `get` and `put`, which is correct but limits throughput. A faster way is to split the cache into segments by key hash, each with its own lock. Caffeine goes further: it records reads in buffers and updates the order later, so reads rarely block. In production I would use Caffeine rather than build my own.

_Q: When would you use a linked list in real code?_
A: Rarely as a plain list, because arrays are faster for most work. Linked lists help when I hold references to nodes and must remove or move them in O(1), like in an LRU cache. They are also used inside other structures, like hash map buckets and skip lists. For a queue in Java, I use `ArrayDeque` instead.

_Q: How do you find the middle of a linked list in one pass?_
A: I use fast and slow pointers that both start at the head. Slow moves one step and fast moves two steps. When fast reaches the end, slow is at the middle. For an even length, the loop condition decides if I get the first or the second middle node.

## Words to know

| Term                   | Meaning                                                      |
| ---------------------- | ------------------------------------------------------------ |
| Node                   | One element of a linked list, with a value and pointers.     |
| Singly linked list     | Each node points only to the next node.                      |
| Doubly linked list     | Each node points to the next and the previous node.          |
| Dummy node             | A fake node before the head that removes special cases.      |
| Fast and slow pointers | Two pointers that move at different speeds through a list.   |
| Floyd's algorithm      | Cycle detection with fast and slow pointers in O(1) space.   |
| LRU cache              | A cache that removes the least recently used item when full. |
| Eviction               | Removing an item from a cache to make space.                 |
| `LinkedHashMap`        | A Java map that remembers insertion or access order.         |
