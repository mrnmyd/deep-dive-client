# Graphs: BFS, DFS, cycles, shortest paths, MST, topological sort

## In one line

A graph is a set of nodes connected by edges. Most graph problems need the right traversal (BFS or DFS). Some also need an extra tool: a priority queue, in-degree counts or union-find.

## Why interviewers ask this

- Many real problems are graphs: service dependencies, build order, maps, social networks and grids.
- Graph problems test if you can model the problem first: what is a node, what is an edge, and is there a weight?
- Classic algorithms like Dijkstra and topological sort are common at mid and senior level.

## First, describe the graph

Before you choose an algorithm, answer four questions:

| Question                 | Why it matters                                            |
| ------------------------ | --------------------------------------------------------- |
| Directed or undirected?  | Cycle detection and topological sort differ.              |
| Weighted or unweighted?  | Unweighted: BFS. Weighted: Dijkstra or others.            |
| Can weights be negative? | Dijkstra fails; use Bellman-Ford.                         |
| Connected?               | You may need to start a search from every unvisited node. |

```mermaid
flowchart LR
  subgraph Undirected
    A1((1)) --- A2((2)) --- A3((3))
  end
  subgraph Directed
    B1((1)) --> B2((2)) --> B3((3))
  end
  subgraph Weighted
    C1((A)) -->|5| C2((B)) -->|3| C3((C))
    C1 -->|10| C3
  end
```

## Storing a graph

| Format           | Memory   | Check one edge | Good for                                  |
| ---------------- | -------- | -------------- | ----------------------------------------- |
| Adjacency list   | O(V + E) | O(degree)      | Most graphs, which are sparse             |
| Adjacency matrix | O(V²)    | O(1)           | Small, dense graphs                       |
| Edge list        | O(E)     | O(E)           | Kruskal's algorithm; often the input form |

`V` is the number of nodes (vertices) and `E` is the number of edges.

```java
// Build an adjacency list from an undirected edge list
List<List<Integer>> build(int n, int[][] edges) {
    List<List<Integer>> adj = new ArrayList<>();
    for (int i = 0; i < n; i++) adj.add(new ArrayList<>());
    for (int[] e : edges) {
        adj.get(e[0]).add(e[1]);
        adj.get(e[1]).add(e[0]);   // undirected: add both directions
    }
    return adj;
}
```

### Grids are graphs

In a grid problem, each cell is a node. Its neighbours are the cells up, down, left and right. You do not need to build an adjacency list; loop over the four directions instead.

```java
// Count islands: DFS from each unvisited land cell
int numIslands(char[][] g) {
    int count = 0;
    for (int r = 0; r < g.length; r++)
        for (int c = 0; c < g[0].length; c++)
            if (g[r][c] == '1') { sink(g, r, c); count++; }
    return count;
}

void sink(char[][] g, int r, int c) {
    if (r < 0 || c < 0 || r >= g.length || c >= g[0].length || g[r][c] != '1') return;
    g[r][c] = '0';   // mark as visited
    sink(g, r + 1, c); sink(g, r - 1, c); sink(g, r, c + 1); sink(g, r, c - 1);
}
```

For very large grids, recursion can overflow the stack. Use BFS with a queue instead.

## BFS and DFS

| Need                                    | Use        |
| --------------------------------------- | ---------- |
| Shortest path when every edge costs 1   | BFS        |
| Visit everything, count components      | BFS or DFS |
| Detect cycles, topological order by DFS | DFS        |
| Explore all paths (backtracking)        | DFS        |

```java
// BFS: shortest number of edges from start to every node
int[] bfs(List<List<Integer>> adj, int start) {
    int[] dist = new int[adj.size()];
    Arrays.fill(dist, -1);
    dist[start] = 0;
    Deque<Integer> queue = new ArrayDeque<>(List.of(start));
    while (!queue.isEmpty()) {
        int u = queue.poll();
        for (int v : adj.get(u)) {
            if (dist[v] == -1) {          // mark when added to the queue
                dist[v] = dist[u] + 1;
                queue.offer(v);
            }
        }
    }
    return dist;
}
```

Both BFS and DFS run in O(V + E) time.

## Cycle detection

**Undirected graph:** during DFS, a visited neighbour that is not the node you came from means a cycle. Union-find also works: an edge whose two ends are already connected makes a cycle.

**Directed graph:** use three colours.

- **White:** not visited yet.
- **Grey:** on the current DFS path.
- **Black:** finished; all its descendants are done.

An edge to a grey node goes back up the current path, so it closes a cycle.

```java
// Directed cycle check: 0 = white, 1 = grey, 2 = black
boolean hasCycle(int u, List<List<Integer>> adj, int[] color) {
    color[u] = 1;
    for (int v : adj.get(u)) {
        if (color[v] == 1) return true;                        // back edge
        if (color[v] == 0 && hasCycle(v, adj, color)) return true;
    }
    color[u] = 2;
    return false;
}
```

Call it from every white node, because the graph may not be connected.

## Topological sort

A **topological order** lists the nodes so that every edge goes from an earlier node to a later one. It exists only for a **DAG** (directed acyclic graph). Uses include build order, course prerequisites and task scheduling.

**Kahn's algorithm** repeatedly takes nodes that have no remaining incoming edges.

```java
// Kahn's algorithm: returns an order, or an empty list if there is a cycle
List<Integer> topoSort(int n, List<List<Integer>> adj) {
    int[] inDegree = new int[n];
    for (List<Integer> out : adj) for (int v : out) inDegree[v]++;
    Deque<Integer> queue = new ArrayDeque<>();
    for (int i = 0; i < n; i++) if (inDegree[i] == 0) queue.offer(i);
    List<Integer> order = new ArrayList<>();
    while (!queue.isEmpty()) {
        int u = queue.poll();
        order.add(u);
        for (int v : adj.get(u)) {
            if (--inDegree[v] == 0) queue.offer(v);   // all its inputs are done
        }
    }
    return order.size() == n ? order : List.of();      // leftovers mean a cycle
}
```

A DFS version also works: add each node to a list when it turns black, then reverse the list.

## Shortest paths

| Situation                | Algorithm       | Time             |
| ------------------------ | --------------- | ---------------- |
| Every edge costs 1       | BFS             | O(V + E)         |
| Edges cost 0 or 1        | 0-1 BFS (deque) | O(V + E)         |
| Non-negative weights     | Dijkstra        | O((V + E) log V) |
| Negative weights allowed | Bellman-Ford    | O(V × E)         |
| All pairs, small graph   | Floyd-Warshall  | O(V³)            |

### Dijkstra

Dijkstra always expands the unvisited node with the smallest known distance. A min-heap gives that node quickly.

```java
// Dijkstra with a min-heap and lazy deletion; adj holds [to, weight]
long[] dijkstra(List<List<int[]>> adj, int src) {
    long[] dist = new long[adj.size()];
    Arrays.fill(dist, Long.MAX_VALUE);
    dist[src] = 0;
    PriorityQueue<long[]> pq = new PriorityQueue<>(Comparator.comparingLong(a -> a[1]));
    pq.offer(new long[] {src, 0});
    while (!pq.isEmpty()) {
        long[] top = pq.poll();
        int u = (int) top[0];
        if (top[1] > dist[u]) continue;   // old entry; a shorter path was found
        for (int[] e : adj.get(u)) {
            if (dist[u] + e[1] < dist[e[0]]) {
                dist[e[0]] = dist[u] + e[1];
                pq.offer(new long[] {e[0], dist[e[0]]});
            }
        }
    }
    return dist;
}
```

**Why negative weights break it:** Dijkstra treats a node's distance as final when it leaves the heap. A negative edge found later could make that distance shorter.

Bellman-Ford relaxes every edge V − 1 times instead. If a further pass still improves a distance, there is a **negative cycle**.

## Minimum spanning tree (MST)

A **spanning tree** connects all V nodes with V − 1 edges and no cycles. The **minimum** spanning tree has the smallest total weight. Uses include laying cable or connecting cities at the lowest cost.

- **Kruskal:** sort edges by weight. Add each edge unless it would make a cycle. Union-find checks this quickly. O(E log E).
- **Prim:** start from one node, and keep adding the cheapest edge that reaches a new node. Use a min-heap. O(E log V).

```java
// Kruskal: sort edges, join components with union-find
long kruskal(int n, int[][] edges) {   // edge = [u, v, weight]
    Arrays.sort(edges, Comparator.comparingInt(e -> e[2]));
    UnionFind uf = new UnionFind(n);
    long total = 0;
    int used = 0;
    for (int[] e : edges) {
        if (uf.union(e[0], e[1])) {   // false if already connected
            total += e[2];
            if (++used == n - 1) break;
        }
    }
    return used == n - 1 ? total : -1;   // -1: the graph is not connected
}
```

An MST does not give shortest paths. It minimises the total cost of connecting everything, not the cost of one route.

## Other patterns worth knowing

- **Bipartite check:** colour nodes with two colours using BFS. If an edge joins two nodes of the same colour, the graph is not bipartite.
- **Multi-source BFS:** start BFS from many nodes at once, like "rotting oranges" or "distance to the nearest exit".
- **Clone a graph:** DFS or BFS with a map from each old node to its copy.
- **Strongly connected components:** groups of nodes in a directed graph where each can reach the others. Kosaraju's and Tarjan's algorithms find them in O(V + E).

## Common mistakes

- **Marking BFS nodes when you poll them.** Nodes get added many times. Mark them when you add them.
- **Adding an undirected edge only once.** Add it to both nodes' lists.
- **Using Dijkstra with negative weights.** It can return wrong answers. Use Bellman-Ford.
- **Skipping the stale-entry check in Dijkstra.** It still works, but it does much more work than needed.
- **Starting the search from only one node.** In a disconnected graph, loop over all nodes and start from each unvisited one.
- **Comparators that subtract, like `a[1] - b[1]`.** Large distances overflow. Use `Comparator.comparingLong` or `Integer.compare`.

## How to answer in the interview

_Q: When do you use BFS and when DFS?_
A: I use BFS for the shortest path when every edge has the same cost, because it visits nodes in order of distance. I use DFS for cycle detection, topological sort with finish order, and exploring all paths. For simply visiting everything, either works in O(V + E). On very deep graphs I avoid recursive DFS to prevent a stack overflow.

_Q: How does Dijkstra's algorithm work, and what are its limits?_
A: It keeps the best known distance to each node and a min-heap of candidates. It always expands the closest unvisited node, then tries to improve its neighbours' distances through it. This is correct only with non-negative weights, because a node's distance is treated as final when it leaves the heap. The time is O((V + E) log V) with a binary heap.

_Q: How do you find a valid build order for modules with dependencies?_
A: I model each module as a node, with an edge from a dependency to the module that needs it. Then I run Kahn's algorithm: start with modules that have no dependencies, and when a module is done, decrease the in-degree of the modules that need it. If some modules are never processed, there is a cycle. I report those modules as the problem.

_Q: How do you detect a cycle in a directed graph?_
A: I use DFS with three states: not visited, on the current path, and finished. If I reach a node that is on the current path, I have found a back edge, which means a cycle. Kahn's algorithm also detects it, because nodes in a cycle never reach in-degree zero. Both take O(V + E).

_Q: What is the difference between a minimum spanning tree and a shortest path tree?_
A: A minimum spanning tree connects all nodes with the lowest total edge weight. A shortest path tree gives the cheapest route from one source to each node. They can be different trees for the same graph. I use an MST for network design and shortest paths for routing.

_Q: How do you check if a graph is bipartite?_
A: I colour the start node, then BFS and give each neighbour the opposite colour. If I find an edge whose two ends have the same colour, the graph is not bipartite. I repeat from every uncoloured node, in case the graph is not connected. This takes O(V + E).

## Words to know

| Term              | Meaning                                                                   |
| ----------------- | ------------------------------------------------------------------------- |
| Vertex (node)     | A point in a graph.                                                       |
| Edge              | A connection between two nodes; it can have a direction and a weight.     |
| Adjacency list    | For each node, a list of its neighbours.                                  |
| Sparse graph      | A graph with far fewer edges than V².                                     |
| DAG               | A directed graph with no cycles.                                          |
| In-degree         | The number of edges coming into a node.                                   |
| Topological order | An order of nodes where every edge points forward.                        |
| Relaxation        | Improving a node's best distance through a neighbour.                     |
| Dijkstra          | Shortest paths with non-negative weights, using a min-heap.               |
| Bellman-Ford      | Shortest paths that allow negative weights.                               |
| Spanning tree     | A tree that connects every node of a graph.                               |
| MST               | The spanning tree with the lowest total weight.                           |
| Bipartite         | A graph whose nodes split into two groups with edges only between groups. |
