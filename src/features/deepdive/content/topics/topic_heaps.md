# Heaps: binary heap, heapify, heap sort, median in a stream

## In one line

A heap is a tree stored in an array that always keeps the smallest (or largest) item at the top. You can read the top in O(1), and add or remove items in O(log n).

## Why interviewers ask this

- Many problems need "the smallest so far" or "the top k": scheduling, merging sorted lists, shortest paths.
- Heap questions test whether you know the cost of each operation, and when O(n log k) beats a full sort.
- Two-heap designs, like the running median, are popular hard-level problems.

## What a heap is

A **binary heap** follows two rules:

- **Shape:** it is a **complete** binary tree. Every level is full except maybe the last, which fills from left to right.
- **Order:** in a **min-heap**, every parent is smaller than or equal to its children. In a **max-heap**, every parent is bigger or equal. There is no rule between siblings.

```mermaid
flowchart TD
  R((1)) --> L((3))
  R --> RR((2))
  L --> LL((6))
  L --> LR((5))
  RR --> RRL((9))
  RR --> RRR((4))
```

This is a min-heap, with the smallest value, `1`, at the root. The heap is not fully sorted. For example, `4` is on a lower level than `6`, but it is smaller.

## Stored in an array

Because the tree is complete, it fits in an array with no gaps and no pointers.

```text
index:  0  1  2  3  4  5  6
value:  1  3  2  6  5  9  4
```

| For the node at index `i` | Index         |
| ------------------------- | ------------- |
| Parent                    | `(i - 1) / 2` |
| Left child                | `2 * i + 1`   |
| Right child               | `2 * i + 2`   |

The array layout makes heaps fast. There are no node objects, and the data sits close together in memory.

## Operations

| Operation               | Cost     | How                                               |
| ----------------------- | -------- | ------------------------------------------------- |
| Peek at the top         | O(1)     | Read index 0                                      |
| Push                    | O(log n) | Add at the end, then **sift up**                  |
| Pop the top             | O(log n) | Move the last item to the top, then **sift down** |
| Build from n items      | O(n)     | **Heapify**                                       |
| Find or remove any item | O(n)     | Scan the array                                    |

```java
// Min-heap, part 1: push and sift up
class MinHeap {
    private int[] a = new int[16];
    private int size = 0;

    void push(int val) {
        if (size == a.length) a = Arrays.copyOf(a, size * 2);
        a[size] = val;
        int i = size++;
        while (i > 0 && a[(i - 1) / 2] > a[i]) {   // parent is bigger: swap up
            swap(i, (i - 1) / 2);
            i = (i - 1) / 2;
        }
    }
```

```java
    // Min-heap, part 2: pop and sift down
    int pop() {
        int top = a[0];
        a[0] = a[--size];   // move the last item to the root
        siftDown(0);
        return top;
    }

    private void siftDown(int i) {
        while (true) {
            int l = 2 * i + 1, r = l + 1, min = i;
            if (l < size && a[l] < a[min]) min = l;
            if (r < size && a[r] < a[min]) min = r;
            if (min == i) return;   // both children are bigger: done
            swap(i, min);
            i = min;
        }
    }

    private void swap(int x, int y) { int t = a[x]; a[x] = a[y]; a[y] = t; }
}
```

Sift up and sift down each move one level per step. The height is O(log n), so both are O(log n).

## Heapify: build a heap in O(n)

Adding n items one by one costs O(n log n). **Heapify** is faster. Put all items in the array, then sift down each non-leaf node, from the last one to the root.

```java
// Heapify: sift down from the last parent back to the root
void heapify(int[] arr) {
    for (int i = arr.length / 2 - 1; i >= 0; i--) {
        siftDown(arr, i, arr.length);
    }
}
```

**Why O(n):** half of the nodes are leaves and do no work.

A quarter can move down one level, an eighth two levels, and so on. That sum adds up to less than 2n steps. Only the few nodes near the top can move O(log n) levels.

## Heap sort

1. Heapify the array into a **max-heap**. The largest item is now at index 0.
2. Swap it with the last item. The largest is now in its final place.
3. Shrink the heap by one and sift down the new root. Repeat.

```java
// Heap sort: O(n log n), in place, not stable
void heapSort(int[] arr) {
    heapifyMax(arr);
    for (int end = arr.length - 1; end > 0; end--) {
        swap(arr, 0, end);              // largest goes to the end
        siftDownMax(arr, 0, end);       // fix the heap in arr[0..end)
    }
}
```

Heap sort always runs in O(n log n) and needs O(1) extra space. It is not **stable**: equal items can change order. In practice it is slower than quick sort, because it jumps around the array and uses the CPU cache poorly.

## Top k with a heap

**Problem:** find the k largest items in a large list.

- Keep a **min-heap of size k**. Add each item, and if the size goes above k, remove the smallest.
- At the end, the heap holds the k largest items, and its top is the k-th largest.
- Cost: O(n log k) time and O(k) space. This beats sorting, O(n log n), when k is small.

```java
// k-th largest item: min-heap of size k
int kthLargest(int[] nums, int k) {
    PriorityQueue<Integer> heap = new PriorityQueue<>();
    for (int n : nums) {
        heap.offer(n);
        if (heap.size() > k) heap.poll();   // drop the smallest
    }
    return heap.peek();
}
```

It feels backwards: you use a **min**-heap to keep the **largest** items. The small items are the ones you throw away, so they must be easy to reach.

For "top k frequent elements", count with a hash map first. Then keep a min-heap of size k ordered by count.

## Median of a stream: two heaps

**Problem:** numbers arrive one by one. After each one, report the median.

Split the numbers into two halves:

- `lower`: a **max-heap** with the smaller half.
- `upper`: a **min-heap** with the bigger half.
- Keep the sizes equal, or let `lower` have one extra item.

```mermaid
flowchart LR
  subgraph Lower["lower: max-heap"]
    L["top = 7 (biggest of small half)"]
  end
  subgraph Upper["upper: min-heap"]
    U["top = 8 (smallest of big half)"]
  end
  L --> M["median: 7, or (7 + 8) / 2 when sizes are equal"]
  U --> M
```

```java
// Running median: O(log n) add, O(1) median
class MedianFinder {
    private final PriorityQueue<Integer> lower = new PriorityQueue<>(Comparator.reverseOrder());
    private final PriorityQueue<Integer> upper = new PriorityQueue<>();

    void addNum(int num) {
        lower.offer(num);
        upper.offer(lower.poll());              // move the biggest of lower up
        if (upper.size() > lower.size()) {
            lower.offer(upper.poll());          // keep lower the same size or one bigger
        }
    }

    double findMedian() {
        if (lower.size() > upper.size()) return lower.peek();
        return (lower.peek() + (long) upper.peek()) / 2.0;
    }
}
```

Every number goes through `lower` and then `upper`. This keeps every item in `lower` smaller than or equal to every item in `upper`.

## Other heap patterns

| Problem                      | How the heap helps                                           |
| ---------------------------- | ------------------------------------------------------------ |
| Merge k sorted lists         | A min-heap holds the current head of each list. O(n log k).  |
| Dijkstra's shortest path     | A min-heap gives the closest unvisited node.                 |
| Task scheduler with cooldown | A max-heap picks the task with the most runs left.           |
| Meeting rooms                | A min-heap of end times shows how many rooms are in use.     |
| Sliding window median        | Two heaps, plus lazy deletion of items that left the window. |

**Lazy deletion** means you do not remove an item from the middle of the heap. You remember that it is invalid, and you skip it when it reaches the top.

## Common mistakes

- **Forgetting that Java's `PriorityQueue` is a min-heap.** Use `Comparator.reverseOrder()` for a max-heap.
- **Comparators that subtract, like `(a, b) -> b - a`.** They overflow for large values. Use `Integer.compare(b, a)`.
- **Changing an item that is inside the heap.** The order breaks silently. Remove it and add it again, or use lazy deletion.
- **Using a max-heap for top k largest.** It holds all n items. A min-heap of size k holds only k.
- **Iterating a `PriorityQueue` and expecting sorted order.** Only repeated `poll()` returns items in order.
- **Integer overflow when averaging two `int` values.** Use `long` or divide by `2.0`.

## How to answer in the interview

_Q: Why is heapify O(n) and not O(n log n)?_
A: The work for each node depends on how far it can move down, not on n. Half the nodes are leaves and do nothing, a quarter move at most one level, and so on. Adding this up gives less than 2n steps in total. Only inserting items one by one costs O(n log n).

_Q: How do you find the k largest items in a stream of a billion numbers?_
A: I keep a min-heap of size k. For each number, I add it, and if the heap has more than k items, I remove the smallest. This uses O(k) memory and O(n log k) time. The heap top is always the k-th largest so far.

_Q: How do you keep a running median?_
A: I use two heaps: a max-heap for the smaller half and a min-heap for the bigger half. I keep their sizes equal, or let the lower one have one extra item. Each add is O(log n). The median is the top of the lower heap, or the average of both tops when the sizes are equal.

_Q: When would you use a heap instead of a balanced BST like `TreeMap`?_
A: I use a heap when I only need the minimum or maximum, plus adds and removes at the top. It is simpler, uses an array, and is faster in practice. A `TreeMap` also supports search, ordered iteration and removing any key in O(log n). For a sliding window that needs removal from the middle, a `TreeMap` is often easier.

_Q: How does Dijkstra handle decrease-key with Java's `PriorityQueue`?_
A: Java's `PriorityQueue` has no decrease-key operation. I push a new entry with the shorter distance and leave the old one in the heap. When I poll an entry whose distance is larger than the best known distance, I skip it. This is lazy deletion, and it keeps the code simple at the cost of a few extra heap entries.

_Q: Why is heap sort not used as the default sort?_
A: Its worst case is a good O(n log n), and it needs no extra memory. But it jumps around the array, so it uses the CPU cache poorly and is slower than quick sort in practice. It is also not stable. Libraries use it as a fallback, for example when quick sort's recursion gets too deep.

## Words to know

| Term            | Meaning                                                                     |
| --------------- | --------------------------------------------------------------------------- |
| Heap            | A complete tree where each parent is smaller (or bigger) than its children. |
| Min-heap        | A heap with the smallest item at the top.                                   |
| Max-heap        | A heap with the biggest item at the top.                                    |
| Complete tree   | Every level is full except the last, which fills left to right.             |
| Sift up         | Moving a new item up until its parent is in order.                          |
| Sift down       | Moving an item down until its children are in order.                        |
| Heapify         | Building a heap from an array in O(n).                                      |
| Heap sort       | Sorting by repeatedly moving the heap's top to the end.                     |
| `PriorityQueue` | Java's heap class; a min-heap by default.                                   |
| Lazy deletion   | Marking items as invalid and skipping them when they reach the top.         |
