# Segment Trees & Fenwick (BIT): range queries, lazy propagation

## In one line

Segment trees and Fenwick trees answer range questions, like "sum of items 3 to 9". Queries and updates both take O(log n). Use them when the data changes between queries.

## Why interviewers ask this

- They come up in harder rounds as the follow-up to "what if the array changes between queries?"
- They test if you can pick the simplest structure that works: prefix sums, a Fenwick tree or a segment tree.
- Lazy propagation shows if you understand deferring work until it is needed.

## Choosing a structure

| Situation                                        | Use                                    |
| ------------------------------------------------ | -------------------------------------- |
| The array never changes                          | Prefix sums: O(1) query                |
| Point updates, plus sums (or XOR) over ranges    | **Fenwick tree**                       |
| Point updates, plus min, max or GCD over ranges  | **Segment tree**                       |
| Add a value to a whole range, plus range queries | **Segment tree with lazy propagation** |

Why not plain prefix sums? A query is O(1), but one update changes every prefix after it, which is O(n).

## Fenwick tree (binary indexed tree)

A **Fenwick tree**, or **BIT** (binary indexed tree), is one array of size n + 1, indexed from 1. Each cell `tree[i]` stores the sum of a block of items that ends at `i`. The block's length is the **lowest set bit** of `i`.

| i (binary) | Lowest set bit | `tree[i]` covers |
| ---------- | -------------- | ---------------- |
| 1 (0001)   | 1              | items 1..1       |
| 2 (0010)   | 2              | items 1..2       |
| 3 (0011)   | 1              | items 3..3       |
| 4 (0100)   | 4              | items 1..4       |
| 6 (0110)   | 2              | items 5..6       |
| 8 (1000)   | 8              | items 1..8       |

`i & -i` gives the lowest set bit, because of how negative numbers work in two's complement.

```java
// Fenwick tree: point update and prefix sum, both O(log n)
class Fenwick {
    private final long[] tree;
    Fenwick(int n) { tree = new long[n + 1]; }   // indexes 1..n

    void add(int i, long delta) {
        for (; i < tree.length; i += i & -i) tree[i] += delta;   // climb to covering blocks
    }

    long prefix(int i) {   // sum of items 1..i
        long sum = 0;
        for (; i > 0; i -= i & -i) sum += tree[i];               // strip one block at a time
        return sum;
    }

    long range(int l, int r) { return prefix(r) - prefix(l - 1); }
}
```

- `prefix(13)` reads `tree[13]`, then `tree[12]`, then `tree[8]`. Those cover 13..13, 9..12 and 1..8.
- A range sum is the difference of two prefix sums. This needs an **inverse**, like subtraction for sums.
- So a Fenwick tree cannot do range minimum. You cannot "subtract" a minimum.

## Segment tree

A **segment tree** is a binary tree over the array. Each leaf holds one item. Each inner node holds the combined value, like the sum or the minimum, of its range.

```mermaid
flowchart TD
  R["node 1: items 0..7"] --> A["node 2: 0..3"]
  R --> B["node 3: 4..7"]
  A --> C["node 4: 0..1"]
  A --> D["node 5: 2..3"]
  B --> E["node 6: 4..5"]
  B --> F["node 7: 6..7"]
```

Store it in an array: node `k` has children `2k` and `2k + 1`. An array of size `4n` is always big enough.

```java
// Segment tree for range sums, part 1: build
class SegTree {
    private final long[] t;
    private final int n;

    SegTree(int[] a) { n = a.length; t = new long[4 * n]; build(1, 0, n - 1, a); }

    private void build(int k, int l, int r, int[] a) {
        if (l == r) { t[k] = a[l]; return; }
        int m = (l + r) >>> 1;
        build(2 * k, l, m, a);
        build(2 * k + 1, m + 1, r, a);
        t[k] = t[2 * k] + t[2 * k + 1];   // change + to Math.min for range min
    }
```

```java
    // Segment tree, part 2: range query and point update, O(log n) each
    long query(int k, int l, int r, int ql, int qr) {
        if (qr < l || r < ql) return 0;            // no overlap
        if (ql <= l && r <= qr) return t[k];       // fully inside the query
        int m = (l + r) >>> 1;
        return query(2 * k, l, m, ql, qr) + query(2 * k + 1, m + 1, r, ql, qr);
    }

    void set(int k, int l, int r, int idx, long val) {
        if (l == r) { t[k] = val; return; }
        int m = (l + r) >>> 1;
        if (idx <= m) set(2 * k, l, m, idx, val);
        else set(2 * k + 1, m + 1, r, idx, val);
        t[k] = t[2 * k] + t[2 * k + 1];            // recompute on the way up
    }
}
```

Call them from the root: `query(1, 0, n - 1, ql, qr)`.

**Why a query is O(log n):** at each level, at most two nodes partly overlap the query range. All other nodes are fully inside or fully outside, so they stop at once.

The combine step can be any **associative** operation, like sum, min, max or GCD. With a few values per node, it can even track "max subarray sum".

## Lazy propagation

**Problem:** add 5 to every item from index 2 to 900, many times, with range sums in between.

Updating every leaf in the range is O(n).

**Lazy propagation** stops at the nodes that are fully inside the range. It updates their totals and writes a note, called a **lazy tag**, saying "my children still need +5". The note is pushed down only when a later call needs to go below that node.

```java
// Lazy tags: apply a pending add to a node, and push it to children when needed
long[] t, lazy;   // both sized 4n

void apply(int k, int l, int r, long add) {
    t[k] += add * (r - l + 1);   // the node's total grows by add per item
    lazy[k] += add;              // remember: children still need this
}

void push(int k, int l, int r) {
    if (lazy[k] == 0) return;
    int m = (l + r) >>> 1;
    apply(2 * k, l, m, lazy[k]);
    apply(2 * k + 1, m + 1, r, lazy[k]);
    lazy[k] = 0;
}
```

```java
// Range add with lazy propagation: O(log n)
void rangeAdd(int k, int l, int r, int ql, int qr, long add) {
    if (qr < l || r < ql) return;
    if (ql <= l && r <= qr) { apply(k, l, r, add); return; }   // stop here
    push(k, l, r);                                             // before going deeper
    int m = (l + r) >>> 1;
    rangeAdd(2 * k, l, m, ql, qr, add);
    rangeAdd(2 * k + 1, m + 1, r, ql, qr, add);
    t[k] = t[2 * k] + t[2 * k + 1];
}
```

The range query is the same as before, with one extra line: call `push(k, l, r)` before going into the children.

## Costs

| Structure              | Build | Query    | Point update | Range update | Memory |
| ---------------------- | ----- | -------- | ------------ | ------------ | ------ |
| Prefix sums            | O(n)  | O(1)     | O(n)         | O(n)         | n      |
| Fenwick tree           | O(n)  | O(log n) | O(log n)     | —            | n      |
| Segment tree           | O(n)  | O(log n) | O(log n)     | O(n)         | 4n     |
| Segment tree with lazy | O(n)  | O(log n) | O(log n)     | O(log n)     | 8n     |

A Fenwick tree can also do range add with point query, by storing differences. Two Fenwick trees can do range add with range sum. In an interview, the lazy segment tree is easier to explain.

## Common mistakes

- **Forgetting `push` before going into children.** The children then hold old values and answers are wrong.
- **Using a Fenwick tree for min or max.** They have no inverse. Use a segment tree.
- **Mixing 0-based and 1-based indexes.** Fenwick trees are 1-based. Convert at the edges, in one place.
- **An array of size `2n` for the recursive segment tree.** It can be too small. Use `4n`.
- **Integer overflow in sums.** Use `long`, especially with range adds.
- **Using these when prefix sums are enough.** If the data never changes, prefix sums are simpler and faster.

## How to answer in the interview

_Q: When do you use a Fenwick tree, and when a segment tree?_
A: If I only need point updates and sums or XOR over ranges, I use a Fenwick tree: it is short and uses n memory. If I need min, max or GCD, I use a segment tree, because those operations have no inverse. If I need to update whole ranges, I use a segment tree with lazy propagation. If the data never changes, plain prefix sums are enough.

_Q: How does `i & -i` work in a Fenwick tree?_
A: In two's complement, `-i` flips all bits of `i` and adds one. The result shares only the lowest set bit with `i`, so `i & -i` isolates it. That bit is the length of the block `tree[i]` covers. Subtracting it moves to the previous block, and adding it moves to the next block that includes `i`.

_Q: Why is a segment tree query O(log n)?_
A: The tree has O(log n) levels. At each level, at most two nodes partly overlap the query range, and only those go deeper. Nodes fully inside the range return their stored value at once, and nodes fully outside return nothing. So the total work is a small constant times the height.

_Q: What is lazy propagation?_
A: For a range update, I stop at the highest nodes that are fully inside the range. I update their totals and store a lazy tag that says the children still need the change. When a later call has to go below such a node, I first push the tag down to its two children. This keeps range updates at O(log n) instead of O(n).

_Q: How would you find the k-th smallest value with a segment tree?_
A: I build the tree over the possible values, and each node stores how many items fall in its value range. To find the k-th, I start at the root. If the left child has at least k items, I go left; otherwise I subtract its count from k and go right. This takes O(log n) per query and supports adding and removing values.

_Q: Where do these ideas appear in real systems?_
A: Monitoring and time-series systems pre-aggregate data into blocks, like per-minute and per-hour rollups, to answer range queries fast. That is the same idea as storing totals for ranges. Game leaderboards and rank queries can use Fenwick trees over score buckets. Most application code uses a database for this, but the idea explains how those systems stay fast.

## Words to know

| Term               | Meaning                                                          |
| ------------------ | ---------------------------------------------------------------- |
| Range query        | A question about a contiguous part of an array, like its sum.    |
| Prefix sum         | The running total up to each index.                              |
| Fenwick tree (BIT) | An array where each cell sums a block set by the lowest set bit. |
| Lowest set bit     | The rightmost 1 bit in a number; `i & -i` in code.               |
| Segment tree       | A binary tree where each node stores a value for its range.      |
| Associative        | An operation where grouping does not matter, like sum or min.    |
| Lazy propagation   | Delaying range updates until a call needs to look deeper.        |
| Lazy tag           | A note on a node about a change its children still need.         |
| Two's complement   | The way computers store negative integers.                       |
