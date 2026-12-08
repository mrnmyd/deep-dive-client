# Union-Find / DSU: path compression, union by rank, Kruskal, connectivity

## In one line

Union-Find, also called **DSU** (disjoint set union), keeps track of groups of items. It can merge two groups, and tell you if two items share a group. Both take almost constant time.

## Why interviewers ask this

- It turns many graph connectivity problems into short, fast code.
- Kruskal's minimum spanning tree and "redundant connection" need it.
- Interviewers check if you know both optimisations, and why the result is "almost O(1)".

## What it does

| Operation         | Meaning                                               |
| ----------------- | ----------------------------------------------------- |
| `find(x)`         | Return the **root** (the representative) of x's group |
| `union(x, y)`     | Merge the groups of x and y                           |
| `connected(x, y)` | `find(x) == find(y)`                                  |

It cannot list the members of a group, remove an item or split a group. Those limits are the price of its speed.

## How it works

Each item points to a **parent**. Following parents leads to the root, and the root stands for the whole group.

```mermaid
flowchart BT
  N2((2)) --> N1((1))
  N3((3)) --> N1
  N4((4)) --> N2
  N6((6)) --> N5((5))
  N7((7)) --> N6
```

There are two groups here.

`find(4)` follows 4 → 2 → 1, so its root is 1. `find(7)` follows 7 → 6 → 5, so its root is 5. The roots differ, so 4 and 7 are not connected.

## The two optimisations

**Path compression:** during `find`, point every visited item directly at the root. Later calls on those items take one step.

```mermaid
flowchart BT
  subgraph Before["Before find(4)"]
    B4((4)) --> B2((2)) --> B1((1))
  end
  subgraph After["After find(4)"]
    A4((4)) --> A1((1))
    A2((2)) --> A1
  end
```

**Union by rank (or size):** when you merge, attach the smaller tree under the root of the bigger one. This keeps trees shallow.

| Version               | Cost per operation     |
| --------------------- | ---------------------- |
| No optimisation       | O(n) in the worst case |
| Union by rank only    | O(log n)               |
| Path compression only | O(log n) amortised     |
| Both                  | O(α(n)) amortised      |

**α(n)** is the inverse Ackermann function. It grows so slowly that it is at most 4 for any input size you will ever see. So in practice, each operation is constant time.

## Implementation

```java
// Union-Find with path compression and union by size
class UnionFind {
    private final int[] parent, size;
    private int groups;

    UnionFind(int n) {
        parent = new int[n];
        size = new int[n];
        groups = n;
        for (int i = 0; i < n; i++) { parent[i] = i; size[i] = 1; }
    }

    int find(int x) {
        while (parent[x] != x) {
            parent[x] = parent[parent[x]];   // path halving: skip a level
            x = parent[x];
        }
        return x;
    }
```

```java
    // Union-Find, part 2: merge and count
    boolean union(int a, int b) {
        int ra = find(a), rb = find(b);
        if (ra == rb) return false;          // already in the same group
        if (size[ra] < size[rb]) { int t = ra; ra = rb; rb = t; }
        parent[rb] = ra;                     // attach the smaller tree
        size[ra] += size[rb];
        groups--;
        return true;
    }

    int groups() { return groups; }
}
```

This `find` uses **path halving**, a loop version of path compression. It gives the same O(α(n)) bound and cannot overflow the stack.

## Use cases

### Count connected components

```java
// Number of connected components in an undirected graph
int countComponents(int n, int[][] edges) {
    UnionFind uf = new UnionFind(n);
    for (int[] e : edges) uf.union(e[0], e[1]);
    return uf.groups();
}
```

This is O(E × α(n)). It also works when edges arrive one at a time, which BFS cannot handle without starting again.

### Redundant connection

**Problem:** a tree got one extra edge, which made a cycle. Find that edge.

```java
// The first edge whose ends are already connected closes a cycle
int[] findRedundantConnection(int[][] edges) {
    UnionFind uf = new UnionFind(edges.length + 1);
    for (int[] e : edges) {
        if (!uf.union(e[0], e[1])) return e;
    }
    return new int[0];
}
```

### Kruskal's minimum spanning tree

Sort the edges by weight. Take each edge unless its ends are already connected, because then it would make a cycle. The graphs page has the full code.

### Accounts merge

**Problem:** each account has a name and some emails. Accounts that share any email belong to the same person.

1. Give each account an index, and make one group per account.
2. Keep a map from each email to the first account that had it.
3. When an email is seen again, union the two accounts.
4. Finally, group all emails by the root of their account, and sort each group.

The union step handles chains for you. If A shares an email with B, and B with C, then A and C end up in one group.

### Grids

Number each cell as `row * cols + col`. Union each land cell with its land neighbours. This helps for "number of islands II". There, land is added one cell at a time, and you report the island count each time.

## Variants

- **Weighted union-find:** each item also stores a value relative to its parent, like a ratio or a distance. "Evaluate division" uses this to answer `a / c` from `a / b` and `b / c`.
- **Union-find with rollback:** keep a stack of unions so you can undo them. Path compression must be turned off, because it changes the tree in ways you cannot undo.

## Common mistakes

- **Comparing items instead of roots.** `parent[a] == parent[b]` is not the same as `find(a) == find(b)`.
- **Leaving out both optimisations.** The trees can become long chains, and `find` becomes O(n).
- **Decreasing the group count on every union call.** Decrease it only when two different groups were merged.
- **Recursive `find` on huge inputs.** Before compression, the chain can be deep. Use the loop version.
- **Using union-find when you need to split groups.** It only merges. Rebuild, or use another structure.
- **Wrong size for 1-based input.** If items are numbered from 1 to n, create `n + 1` slots.

## How to answer in the interview

_Q: When would you use union-find instead of BFS or DFS?_
A: I use union-find when edges arrive over time and I must answer "are these connected?" after each one. BFS would have to run again for each question. Union-find answers each one in almost constant time. I also use it for Kruskal's algorithm and for finding the edge that creates a cycle.

_Q: What do path compression and union by rank do?_
A: Path compression points every node on a `find` path directly at the root, so the next lookup is short. Union by rank or size attaches the smaller tree under the bigger one, so trees stay shallow. Each one alone gives O(log n). Together they give O(α(n)), which is effectively constant.

_Q: What is the inverse Ackermann function, in simple terms?_
A: It is a function that grows extremely slowly. For any input that could exist in a real computer, its value is at most 4. So the bound O(α(n)) means each union-find operation is constant time in practice. I mention that it is an amortised bound, averaged over many operations.

_Q: How do you find the redundant edge in a graph that was a tree?_
A: I process the edges in order and union their two ends. If an edge's ends already have the same root, they were connected before this edge, so the edge closes a cycle. I return that edge. This is O(E × α(n)) time.

_Q: How would you solve accounts merge?_
A: I create one group per account and keep a map from email to the first account index that had it. When I see an email again, I union the two accounts. At the end, I group emails by the root account and sort them. Union-find handles chains of shared emails without any graph traversal.

_Q: Can union-find split a group again?_
A: Not efficiently. It is designed for merging only. If I only need to undo recent merges, I can keep a stack of changes and turn off path compression. For general splits, I would use a different structure or process the operations in reverse order as merges.

## Words to know

| Term                   | Meaning                                                       |
| ---------------------- | ------------------------------------------------------------- |
| Union-Find (DSU)       | A structure that merges groups and finds an item's group.     |
| Root                   | The item that represents a whole group.                       |
| `find`                 | Follow parents to the root.                                   |
| `union`                | Merge two groups by linking their roots.                      |
| Path compression       | Pointing nodes straight at the root during `find`.            |
| Path halving           | A loop form of path compression that skips every other level. |
| Union by rank or size  | Attaching the smaller tree under the bigger one.              |
| Inverse Ackermann α(n) | A function so slow-growing that it is at most 4 in practice.  |
| Amortised              | Averaged over a long sequence of operations.                  |
| Connected component    | A group of nodes that can all reach each other.               |
