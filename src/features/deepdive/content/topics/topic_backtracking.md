# Backtracking: N-Queens, Sudoku, subset sum, rat in a maze

## In one line

Backtracking builds a solution one choice at a time. When a choice cannot lead to a valid answer, it undoes that choice and tries the next one.

## Why interviewers ask this

- "Generate all subsets, permutations or combinations" is a very common question family.
- It tests clean recursion: choose, explore, undo. A missing undo step is an easy bug to spot.
- Good **pruning** (cutting branches early) separates a slow answer from a fast one, and shows how you think about search.

## The idea: a tree of choices

Each level of recursion makes one choice. Each path from the root to a leaf is one candidate solution.

```mermaid
flowchart TD
  R["[ ]"] --> A["[1]"]
  R --> B["[2]"]
  R --> C["[3]"]
  A --> AB["[1, 2]"] --> ABC["[1, 2, 3]"]
  A --> AC["[1, 3]"] --> ACB["[1, 3, 2]"]
  B --> BA["[2, 1]"] --> BAC["[2, 1, 3]"]
  B --> BC["[2, 3]"] --> BCA["[2, 3, 1]"]
  C --> CA["[3, 1]"] --> CAB["[3, 1, 2]"]
  C --> CB["[3, 2]"] --> CBA["[3, 2, 1]"]
```

This tree builds all permutations of `[1, 2, 3]`. The six leaves are the six permutations.

## The template

```java
// Backtracking template: choose, explore, undo
void backtrack(State state, List<Answer> results) {
    if (isComplete(state)) {
        results.add(snapshot(state));   // copy; the state will keep changing
        return;
    }
    for (Choice c : choicesFor(state)) {
        if (!isValid(state, c)) continue;   // prune this branch early
        apply(state, c);                     // choose
        backtrack(state, results);           // explore
        undo(state, c);                      // undo
    }
}
```

Answer these questions before you code:

1. What choice does each level make?
2. What state do I need to check if a choice is valid?
3. When is a solution complete?
4. What can I check early to skip a whole branch?

## Subsets

Every element is either in the subset or not, so there are 2ⁿ subsets.

```java
// All subsets: record at every node, not only at leaves
void subsets(int[] nums, int start, List<Integer> path, List<List<Integer>> out) {
    out.add(new ArrayList<>(path));
    for (int i = start; i < nums.length; i++) {
        path.add(nums[i]);
        subsets(nums, i + 1, path, out);   // i + 1: never reuse earlier items
        path.remove(path.size() - 1);      // undo
    }
}
```

The `start` index stops the code from making the same subset in a different order, like `[2, 1]` after `[1, 2]`.

### When the input has duplicates

For input like `[1, 2, 2]`, sort it first. Then, at the same level of the loop, skip a value that equals the one before it:

```java
// Inside the loop, for subsets or combinations with duplicate values
if (i > start && nums[i] == nums[i - 1]) continue;
```

## Permutations

Order matters, so every unused element can come next. A `used` array tracks which elements are already in the path.

```java
// All permutations: O(n × n!) time
void permute(int[] nums, boolean[] used, List<Integer> path, List<List<Integer>> out) {
    if (path.size() == nums.length) {
        out.add(new ArrayList<>(path));
        return;
    }
    for (int i = 0; i < nums.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        path.add(nums[i]);
        permute(nums, used, path, out);
        path.remove(path.size() - 1);
        used[i] = false;
    }
}
```

## Combination sum (subset sum)

**Problem:** find all combinations of numbers that add up to a target. Each number can be used many times.

```java
// Combination sum: candidates sorted, so we can stop early
void combine(int[] cands, int start, int remaining, List<Integer> path, List<List<Integer>> out) {
    if (remaining == 0) { out.add(new ArrayList<>(path)); return; }
    for (int i = start; i < cands.length; i++) {
        if (cands[i] > remaining) break;      // sorted: every later one is too big
        path.add(cands[i]);
        combine(cands, i, remaining - cands[i], path, out);   // i: may reuse
        path.remove(path.size() - 1);
    }
}
```

The `break` is pruning. Because the array is sorted, once one candidate is too big, all the later ones are too.

If you only need to know **whether** a subset reaches the target, not list them all, use dynamic programming instead. It runs in O(n × target).

## N-Queens

**Problem:** place `n` queens on an `n × n` board so that no two attack each other.

- Each row holds exactly one queen. So each level of recursion picks a column for one row.
- Three boolean arrays make each check O(1): one for columns, and one for each diagonal direction.
- On one diagonal, `row - col` is the same for every cell. On the other, `row + col` is the same.

```java
// N-Queens: count solutions with O(1) conflict checks
int solve(int row, int n, boolean[] cols, boolean[] d1, boolean[] d2) {
    if (row == n) return 1;
    int count = 0;
    for (int c = 0; c < n; c++) {
        int a = row + c, b = row - c + n;   // shift by n so the index is not negative
        if (cols[c] || d1[a] || d2[b]) continue;
        cols[c] = d1[a] = d2[b] = true;
        count += solve(row + 1, n, cols, d1, d2);
        cols[c] = d1[a] = d2[b] = false;    // undo
    }
    return count;
}
```

Call it with `solve(0, n, new boolean[n], new boolean[2 * n], new boolean[2 * n])`. Without the arrays, each check would scan earlier rows, which costs O(n) per check.

## Sudoku

The same pattern, with two extra tricks:

- **Fast checks:** keep a bitmask for each row, column and 3×3 box. A set bit means that digit is used there.
- **Best cell first:** fill the empty cell with the fewest legal digits first. This makes the tree much smaller.

```java
// Sudoku: return true as soon as one solution is found
boolean solve(char[][] board) {
    int[] cell = emptyCellWithFewestOptions(board);
    if (cell == null) return true;            // no empty cells: solved
    int r = cell[0], c = cell[1];
    for (char d = '1'; d <= '9'; d++) {
        if (!canPlace(board, r, c, d)) continue;
        board[r][c] = d;
        if (solve(board)) return true;        // stop at the first solution
        board[r][c] = '.';                    // undo
    }
    return false;
}
```

Returning `true` right away stops the search after the first solution. To count all solutions, add them up instead.

## Rat in a maze

**Problem:** find a path from the top-left to the bottom-right of a grid. Cells with `0` are blocked.

```java
// Maze path: mark the cell on the way in, unmark on the way out
boolean findPath(int[][] maze, int r, int c, boolean[][] onPath) {
    int n = maze.length;
    if (r < 0 || c < 0 || r >= n || c >= n || maze[r][c] == 0 || onPath[r][c]) return false;
    onPath[r][c] = true;
    if (r == n - 1 && c == n - 1) return true;
    if (findPath(maze, r + 1, c, onPath) || findPath(maze, r, c + 1, onPath)
            || findPath(maze, r - 1, c, onPath) || findPath(maze, r, c - 1, onPath)) {
        return true;
    }
    onPath[r][c] = false;   // dead end: undo
    return false;
}
```

Backtracking finds **a** path, or all paths. For the **shortest** path in a grid, use BFS instead.

## Cost of backtracking

| Problem                | Number of results | Typical time                   |
| ---------------------- | ----------------- | ------------------------------ |
| Subsets                | 2ⁿ                | O(n × 2ⁿ)                      |
| Permutations           | n!                | O(n × n!)                      |
| Combinations of size k | n choose k        | O(k × n choose k)              |
| N-Queens               | Few               | Below O(n!), thanks to pruning |

The extra `n` or `k` factor is the cost of copying each result. When the output itself is exponential, no algorithm can be faster than the output size.

## Backtracking vs dynamic programming

- If the same sub-problem appears in many branches, add **memoization**: cache the answer for each sub-problem.
- Example: "word break" asks if a string can be split into dictionary words. The sub-problem is "can the rest of the string from index `i` be split?" There are only `n` of these.
- With a cache, the time drops from exponential to O(n²) or so. This is the step from backtracking to dynamic programming.

## Common mistakes

- **Forgetting to undo a choice.** The state leaks into the next branch and corrupts results.
- **Adding the path itself to the results.** `out.add(path)` stores a reference that keeps changing. Add `new ArrayList<>(path)`.
- **Checking validity too late.** Check before you recurse, not at the leaf, or you explore dead branches.
- **Duplicate results.** Sort the input and skip equal neighbours at the same level.
- **Using backtracking for "shortest" or "count" questions.** BFS gives the shortest path, and DP usually counts faster.
- **Mixing up `i` and `i + 1` in the recursive call.** `i` allows reusing an item, while `i + 1` does not.

## How to answer in the interview

_Q: How is backtracking different from plain DFS?_
A: Both go deep first. Backtracking also builds a partial solution as it goes, and it undoes each choice when it returns. It prunes branches that cannot lead to a valid answer, so it often skips most of the tree. Plain DFS usually visits every reachable node once.

_Q: How do you generate subsets without duplicates when the input has repeated values?_
A: I sort the input first so that equal values are next to each other. In the loop, I skip a value if it equals the previous one and it is not the first choice at this level. This keeps one branch for each distinct value at each level. The result has each subset exactly once.

_Q: What is the time complexity of generating all permutations?_
A: There are n! permutations, and copying each one costs O(n). So the total is O(n × n!). No algorithm can do better, because the output itself is that big. I mention this to show that the cost is in the output, not in waste.

_Q: How do you make N-Queens fast?_
A: I place one queen per row, so I only choose a column at each level. I keep three boolean arrays for used columns and the two diagonal directions, using `row + col` and `row - col` as indexes. That makes each conflict check O(1) instead of scanning earlier rows. Pruning like this keeps the search far below the n! worst case.

_Q: When does backtracking become dynamic programming?_
A: When the same sub-problem appears in many branches. Word break is an example: many split choices lead to the same remaining suffix. If I cache the answer for each suffix, each one is solved once. That turns an exponential search into polynomial time, which is what top-down DP is.

_Q: When would you use BFS instead of backtracking?_
A: When the question asks for the shortest sequence of steps and every step costs the same. BFS finds the shortest answer first, while backtracking may find a long one first. Word ladder and "open the lock" are BFS problems. I use backtracking when I need all solutions, or any valid one.

## Words to know

| Term         | Meaning                                                           |
| ------------ | ----------------------------------------------------------------- |
| Backtracking | Building a solution step by step and undoing steps that fail.     |
| Choice tree  | The tree of all possible choices; each path is a candidate.       |
| Pruning      | Skipping a branch early because it cannot lead to a valid answer. |
| Undo         | Reversing a choice after exploring it.                            |
| Subset       | Any selection of items, in no particular order.                   |
| Permutation  | An ordering of all the items.                                     |
| Combination  | A selection of items where order does not matter.                 |
| Bitmask      | An integer whose bits record which values are used.               |
| Memoization  | Caching the answer to a sub-problem so it is solved only once.    |
