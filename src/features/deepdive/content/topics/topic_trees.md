# Trees: BFS/DFS, LCA, diameter, BST validation, AVL rotations, Trie

## In one line

A tree is a set of nodes connected without cycles, with one **root** at the top. Most tree problems are solved by choosing the right traversal and deciding what each recursive call returns.

## Why interviewers ask this

- Trees are the most common topic in coding rounds after arrays and strings.
- They test recursion: what to return, what to pass down, and what to keep in a variable outside the call.
- Real systems use trees all the time: the DOM, file systems, database indexes (B-trees) and Java's `TreeMap`.

## Basic terms

```mermaid
flowchart TD
  A((1)) --> B((2))
  A --> C((3))
  B --> D((4))
  B --> E((5))
  C --> F((6))
```

- **Root:** the top node (1). **Leaf:** a node with no children (4, 5, 6).
- **Height:** the number of edges on the longest path from a node down to a leaf. Some problems count nodes instead, so check.
- **Binary tree:** each node has at most two children, `left` and `right`.
- A **balanced** tree has height O(log n). A very unbalanced tree can have height O(n), like a linked list.

```java
// The node class used in this page
class TreeNode {
    int val;
    TreeNode left, right;
    TreeNode(int val) { this.val = val; }
}
```

## Traversals

| Order             | Visit order         | Good for                                         |
| ----------------- | ------------------- | ------------------------------------------------ |
| Pre-order         | node, left, right   | Copying or serialising a tree                    |
| In-order          | left, node, right   | Sorted output from a BST                         |
| Post-order        | left, right, node   | Heights, diameters, deleting; anything bottom-up |
| Level order (BFS) | one level at a time | Shortest depth, views of a tree, per-level work  |

**DFS** (depth-first search) means pre-, in- or post-order. It goes deep before it goes wide, and recursion is the natural way to write it.

```java
// In-order without recursion: go left as far as possible, then visit
List<Integer> inorder(TreeNode root) {
    List<Integer> out = new ArrayList<>();
    Deque<TreeNode> stack = new ArrayDeque<>();
    TreeNode curr = root;
    while (curr != null || !stack.isEmpty()) {
        while (curr != null) { stack.push(curr); curr = curr.left; }
        curr = stack.pop();
        out.add(curr.val);
        curr = curr.right;
    }
    return out;
}
```

```java
// Level order: read the queue size to process one level per round
List<List<Integer>> levelOrder(TreeNode root) {
    List<List<Integer>> result = new ArrayList<>();
    Deque<TreeNode> queue = new ArrayDeque<>();
    if (root != null) queue.offer(root);
    while (!queue.isEmpty()) {
        List<Integer> level = new ArrayList<>();
        for (int i = queue.size(); i > 0; i--) {
            TreeNode node = queue.poll();
            level.add(node.val);
            if (node.left != null) queue.offer(node.left);
            if (node.right != null) queue.offer(node.right);
        }
        result.add(level);
    }
    return result;
}
```

## How to think about recursion on trees

Ask three questions before you write code:

1. **What does the call return for a node?** For example, the height of that subtree.
2. **What is the base case?** Usually `node == null`.
3. **How do I combine the left and right answers?** For example, `1 + max(left, right)`.

Some problems need a second value that is not the return value, like the best path seen anywhere. Keep that in a field or a one-element array, and update it on the way up.

## Lowest common ancestor (LCA)

The **LCA** of nodes `p` and `q` is the deepest node that has both of them below it. A node counts as below itself.

```java
// LCA in a binary tree: O(n)
TreeNode lca(TreeNode root, TreeNode p, TreeNode q) {
    if (root == null || root == p || root == q) return root;
    TreeNode left = lca(root.left, p, q);
    TreeNode right = lca(root.right, p, q);
    if (left != null && right != null) return root;   // p and q are on both sides
    return (left != null) ? left : right;             // both are on one side
}
```

Each call reports if it found `p` or `q` below it. The first node where both sides found one is the LCA.

In a **BST**, the LCA is simpler to find:

- If both values are smaller than the node, go left.
- If both are bigger, go right.
- Otherwise, the current node is the LCA.

## Diameter

The **diameter** is the longest path between any two nodes, counted in edges. The path does not have to pass through the root.

```java
// Diameter: return height, and update the best path on the side
private int best = 0;

int diameterOfBinaryTree(TreeNode root) {
    height(root);
    return best;
}

private int height(TreeNode node) {   // height in nodes; 0 for null
    if (node == null) return 0;
    int left = height(node.left), right = height(node.right);
    best = Math.max(best, left + right);   // longest path through this node
    return 1 + Math.max(left, right);
}
```

The same shape solves "maximum path sum" and "longest path with the same value". Only the combine step changes.

## Binary search trees (BST)

In a **binary search tree**, every value in a node's left subtree is smaller than the node. Every value in its right subtree is bigger. An in-order traversal of a BST gives sorted values.

```mermaid
flowchart TD
  R((8)) --> L((3))
  R --> RR((10))
  L --> LL((1))
  L --> LR((6))
  LR --> LRL((4))
  LR --> LRR((7))
  RR --> RRR((14))
```

### Validating a BST

Checking each node only against its parent is a common bug. For example, a `9` as the right child of `6` passes that check. But it sits in 8's left subtree, so the tree is invalid.

```java
// Validate a BST by passing down the allowed range
boolean isValidBST(TreeNode root) {
    return valid(root, Long.MIN_VALUE, Long.MAX_VALUE);
}

private boolean valid(TreeNode node, long low, long high) {
    if (node == null) return true;
    if (node.val <= low || node.val >= high) return false;
    return valid(node.left, low, node.val) && valid(node.right, node.val, high);
}
```

Using `long` bounds handles nodes with the value `Integer.MIN_VALUE` or `Integer.MAX_VALUE`.

### Cost of BST operations

| Tree shape              | Search, insert, delete |
| ----------------------- | ---------------------- |
| Balanced                | O(log n)               |
| Unbalanced (worst case) | O(n)                   |

Inserting sorted data `1, 2, 3, 4, 5` into a plain BST builds a chain that is really a linked list. Self-balancing trees prevent this.

## Self-balancing trees: AVL and red-black

An **AVL tree** stores a **balance factor** for each node: left height minus right height. If it becomes 2 or -2 after an insert or delete, the tree fixes it with **rotations**.

```mermaid
flowchart LR
  subgraph Before["Right-heavy chain"]
    A1((1)) --> B1((2)) --> C1((3))
  end
  subgraph After["After a left rotation at 1"]
    B2((2)) --> A2((1))
    B2 --> C2((3))
  end
  Before --> After
```

- There are four cases: left-left, right-right, left-right and right-left. The last two need two rotations.
- A rotation keeps the in-order (sorted) order. It only changes which node is the parent.
- You rarely code rotations in an interview. You should explain why they keep height at O(log n).

A **red-black tree** allows a bit more imbalance, so inserts and deletes need fewer rotations. Java's `TreeMap` and `TreeSet` use red-black trees. Java's `HashMap` also turns a long bucket into a red-black tree.

Databases use **B-trees** instead, which have many children per node to reduce disk reads.

## Trie (prefix tree)

A **trie** stores strings one character per level. Words that share a prefix share the same path.

```mermaid
flowchart TD
  Root(("root")) --> A["a"] --> P1["p"] --> P2["p (word: app)"]
  P2 --> L["l"] --> E["e (word: apple)"]
  L --> Y["y (word: apply)"]
```

```java
// Trie: insert and lookup are O(L), where L is the word length
class Trie {
    private static final class Node {
        Node[] next = new Node[26];   // lowercase a-z only
        boolean isWord;
    }
    private final Node root = new Node();

    void insert(String word) {
        Node n = root;
        for (char c : word.toCharArray()) {
            if (n.next[c - 'a'] == null) n.next[c - 'a'] = new Node();
            n = n.next[c - 'a'];
        }
        n.isWord = true;
    }
```

```java
    // Trie, part 2: search and prefix check share one walk
    boolean search(String word) { Node n = walk(word); return n != null && n.isWord; }
    boolean startsWith(String prefix) { return walk(prefix) != null; }

    private Node walk(String s) {
        Node n = root;
        for (char c : s.toCharArray()) {
            n = n.next[c - 'a'];
            if (n == null) return null;
        }
        return n;
    }
}
```

An array of 26 children is fast, but uses more memory. Use a `HashMap<Character, Node>` when the alphabet is large, like Unicode.

Tries power autocomplete, spell checkers, "word search II" and longest-prefix matching in IP routing.

## Common mistakes

- **Validating a BST against the parent only.** Pass down the allowed range from all ancestors.
- **Deep recursion on unbalanced trees.** A chain of 100,000 nodes can cause `StackOverflowError`. Use an iterative version when the input can be that deep.
- **Counting height or diameter in nodes when the problem wants edges.** Read the definition, and test with a single node.
- **Forgetting the `queue.size()` snapshot in level order.** Levels then mix together.
- **Assuming a BST is balanced.** Search is O(h), and h can be n.
- **Rebuilding a tree from in-order only.** Different trees can share an in-order sequence. You need pre-order or post-order as well.

## How to answer in the interview

_Q: How do you find the lowest common ancestor in a binary tree?_
A: I recurse into both children. If the current node is null, `p` or `q`, I return it. If both children return a node, then `p` and `q` are on different sides, so the current node is the LCA. Otherwise I pass up the non-null result, which gives O(n) time.

_Q: How do you validate a binary search tree?_
A: I pass down a lower and an upper bound. The root can be any value, a left child must be below its parent, and a right child must be above it. Every node must fit the range set by all its ancestors, not only its parent. I use `long` bounds so that extreme `int` values work.

_Q: How do you compute the diameter of a binary tree?_
A: I use a helper that returns the height of each subtree. At each node, the longest path through it is the left height plus the right height. I keep the best value in a field and return the height to the parent. Every node is visited once, so it is O(n).

_Q: Why does Java's `TreeMap` use a red-black tree instead of an AVL tree?_
A: Both keep the height at O(log n). AVL trees are more strictly balanced, so lookups can be a little faster. Red-black trees need fewer rotations on insert and delete, so they are better for general use with many writes. That is why most standard libraries choose red-black trees.

_Q: When would you use a trie instead of a hash set?_
A: I use a trie when I need prefix queries, like autocomplete. A hash set only answers exact lookups, so it cannot list all words with a prefix. A trie also finds the longest matching prefix, which IP routing needs. Its cost is more memory per character.

_Q: How do you serialise and rebuild a binary tree?_
A: I write a pre-order traversal with a marker, like `#`, for every null child. To rebuild, I read the tokens in the same order with a recursive function. A `#` returns null, and any other token makes a node whose left and right come from the next calls. The null markers make the shape unique.

_Q: When would you use BFS instead of DFS on a tree?_
A: I use BFS when the answer depends on levels, like the minimum depth or the right-side view. BFS can stop at the first leaf it finds for minimum depth. I use DFS for most other problems, because recursion is short and needs only O(h) memory. BFS can need O(width) memory, which is about n/2 at the last level of a full tree.

## Words to know

| Term           | Meaning                                                         |
| -------------- | --------------------------------------------------------------- |
| Root           | The top node of a tree.                                         |
| Leaf           | A node with no children.                                        |
| Height         | Edges on the longest path from a node down to a leaf.           |
| DFS            | Depth-first search: go deep before going wide.                  |
| BFS            | Breadth-first search: visit one level at a time.                |
| BST            | Binary search tree: left values smaller, right values bigger.   |
| LCA            | Lowest common ancestor: the deepest node above two given nodes. |
| Diameter       | The longest path between any two nodes.                         |
| Balance factor | Left height minus right height of a node.                       |
| Rotation       | A local change that rebalances a tree and keeps sorted order.   |
| Red-black tree | A self-balancing BST used by `TreeMap`.                         |
| B-tree         | A wide, balanced tree used for database indexes.                |
| Trie           | A prefix tree that stores strings by character.                 |
