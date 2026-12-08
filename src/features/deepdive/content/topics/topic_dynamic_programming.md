# Dynamic Programming: knapsack, LCS, LIS, edit distance, MCM

## In one line

Dynamic programming (DP) solves each smaller version of a problem once and saves the answer. It then builds the final answer from those saved answers.

## Why interviewers ask this

- DP questions are common in medium and hard rounds, and many people fear them. A clear method stands out.
- They test whether you can define a **state** and a **recurrence** in plain words before you code.
- DP also shows up in real work: diff tools use edit distance and LCS, and spell checkers use edit distance.

## When DP applies

A problem fits DP when it has both of these:

1. **Optimal substructure:** the best answer is built from the best answers to smaller sub-problems.
2. **Overlapping sub-problems:** the same smaller problem appears many times in a plain recursion.

For example, plain recursive Fibonacci calls `fib(3)` many times. Saving each result once makes it O(n) instead of exponential.

Signs in the question: "minimum", "maximum", "number of ways", "is it possible", together with choices at each step.

## Top-down and bottom-up

| Style                  | How it works                                 | Good points                                       | Watch out for                         |
| ---------------------- | -------------------------------------------- | ------------------------------------------------- | ------------------------------------- |
| Top-down (memoization) | Recursion plus a cache of answers            | Close to how you think; solves only needed states | Deep recursion can overflow the stack |
| Bottom-up (tabulation) | Fill a table from the smallest states upward | No recursion; easy to save memory                 | You must get the fill order right     |

Both give the same answer and usually the same Big-O. In an interview, start with the one you can explain fastest.

## A method that works

1. **Write the plain recursion.** It can be slow; it just needs to be correct.
2. **Define the state in one sentence.** For example: "`dp[i]` is the most money we can rob from the first `i` houses."
3. **Write the recurrence.** How does `dp[i]` come from smaller states?
4. **Set the base cases.** Check them by hand with the smallest input.
5. **Choose the fill order** so every state you read is already computed.
6. **Reduce memory** if each row only needs the previous one or two.

## 1D DP

### House robber

You cannot rob two neighbouring houses. Find the most money you can take.

State: `dp[i]` is the best total using houses `0..i`. For each house, skip it (`dp[i - 1]`), or rob it and skip its neighbour (`dp[i - 2] + nums[i]`).

```java
// House robber: dp[i] = max(dp[i-1], dp[i-2] + nums[i]), kept in two variables
int rob(int[] nums) {
    int prev2 = 0, prev1 = 0;      // dp[i-2] and dp[i-1]
    for (int x : nums) {
        int curr = Math.max(prev1, prev2 + x);
        prev2 = prev1;
        prev1 = curr;
    }
    return prev1;
}
```

### Coin change

Find the fewest coins that add up to `amount`. Each coin can be used many times.

```java
// Coin change: dp[a] = fewest coins for amount a
int coinChange(int[] coins, int amount) {
    int[] dp = new int[amount + 1];
    Arrays.fill(dp, amount + 1);   // "infinity": more than any real answer
    dp[0] = 0;
    for (int a = 1; a <= amount; a++) {
        for (int c : coins) {
            if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);
        }
    }
    return dp[amount] > amount ? -1 : dp[amount];
}
```

A greedy "take the biggest coin" approach fails for coins like `[1, 3, 4]` and amount `6`. Greedy gives 4 + 1 + 1, which is three coins, but 3 + 3 is two.

## Longest increasing subsequence (LIS)

A **subsequence** keeps the order of the items but may skip some. For `[10, 9, 2, 5, 3, 7, 101, 18]`, the LIS has length 4, for example `[2, 3, 7, 18]`.

- **O(n²) DP:** `dp[i]` is the longest increasing subsequence that ends at `i`. It is 1 plus the best `dp[j]` for an earlier `j` with a smaller value.
- **O(n log n):** keep `tails[k]`, the smallest possible last value of an increasing subsequence of length `k + 1`. For each value, binary search for its place in `tails`.

```java
// LIS in O(n log n): tails stays sorted, so binary search finds the slot
int lengthOfLIS(int[] nums) {
    int[] tails = new int[nums.length];
    int len = 0;
    for (int x : nums) {
        int i = Arrays.binarySearch(tails, 0, len, x);
        if (i < 0) i = -(i + 1);   // not found: convert to the insertion point
        tails[i] = x;              // x is a smaller tail for length i + 1
        if (i == len) len++;       // x extends the longest one
    }
    return len;
}
```

`tails` is not the subsequence itself. Only its length is the answer.

## 2D DP on two strings

### Longest common subsequence (LCS)

State: `dp[i][j]` is the LCS length of the first `i` characters of `a` and the first `j` characters of `b`.

- If `a[i-1] == b[j-1]`, the characters match: `dp[i][j] = dp[i-1][j-1] + 1`.
- Otherwise, drop one character from either string: `dp[i][j] = max(dp[i-1][j], dp[i][j-1])`.

```java
// LCS: O(n × m) time and space
int lcs(String a, String b) {
    int[][] dp = new int[a.length() + 1][b.length() + 1];   // row 0 and column 0 are 0
    for (int i = 1; i <= a.length(); i++) {
        for (int j = 1; j <= b.length(); j++) {
            dp[i][j] = (a.charAt(i - 1) == b.charAt(j - 1))
                ? dp[i - 1][j - 1] + 1
                : Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
    }
    return dp[a.length()][b.length()];
}
```

Diff tools like `git diff` solve a closely related problem. Lines outside the common subsequence are the changes.

### Edit distance

The **edit distance** is the fewest inserts, deletes and replaces that turn one string into another.

```mermaid
flowchart LR
  D["dp[i][j]"] --> R["Replace: dp[i-1][j-1] + 1"]
  D --> Del["Delete from a: dp[i-1][j] + 1"]
  D --> Ins["Insert into a: dp[i][j-1] + 1"]
  D --> M["Characters match: dp[i-1][j-1]"]
```

```java
// Edit distance: base cases are "delete all" and "insert all"
int minDistance(String a, String b) {
    int n = a.length(), m = b.length();
    int[][] dp = new int[n + 1][m + 1];
    for (int i = 0; i <= n; i++) dp[i][0] = i;
    for (int j = 0; j <= m; j++) dp[0][j] = j;
    for (int i = 1; i <= n; i++) {
        for (int j = 1; j <= m; j++) {
            if (a.charAt(i - 1) == b.charAt(j - 1)) dp[i][j] = dp[i - 1][j - 1];
            else dp[i][j] = 1 + Math.min(dp[i - 1][j - 1], Math.min(dp[i - 1][j], dp[i][j - 1]));
        }
    }
    return dp[n][m];
}
```

## 0/1 knapsack

**Problem:** each item has a weight and a value, and the bag holds at most weight `W`. Each item can be taken once or not at all. Find the highest total value.

State: `dp[c]` is the best value with capacity `c`, using the items seen so far. For each item, either skip it or take it.

```java
// 0/1 knapsack in one row: loop capacity DOWN so each item is used once
int knapsack(int W, int[] weight, int[] value) {
    int[] dp = new int[W + 1];
    for (int i = 0; i < weight.length; i++) {
        for (int c = W; c >= weight[i]; c--) {
            dp[c] = Math.max(dp[c], dp[c - weight[i]] + value[i]);
        }
    }
    return dp[W];
}
```

- Looping `c` **downward** means `dp[c - weight[i]]` still holds the value from before this item. So each item is used at most once.
- Looping **upward** lets an item be used many times. That is the **unbounded knapsack**, which coin change also uses.
- Time is O(n × W). If `W` is huge, like a billion, this table is too big.

## Interval DP: matrix chain multiplication

Some problems choose where to **split a range**. The state is a range `[i, j]`, and you try every split point `k` inside it.

**Matrix chain multiplication (MCM):** multiplying matrices in a different order gives the same result, but at a very different cost. Find the cheapest order.

```text
dp[i][j] = min over k in [i, j) of
           dp[i][k] + dp[k+1][j] + rows(i) × cols(k) × cols(j)
```

- Fill the table by range length: first all ranges of length 2, then 3, and so on.
- Time is O(n³), and space is O(n²).
- "Burst balloons" and "minimum cost to cut a stick" use the same shape.

## Other DP types

| Type          | State example                                     | Example problems                    |
| ------------- | ------------------------------------------------- | ----------------------------------- |
| Grid          | `dp[r][c]` = ways or cost to reach a cell         | Unique paths, minimum path sum      |
| Tree          | Each node returns a small result to its parent    | House robber III, max path sum      |
| Bitmask       | `dp[mask][i]` for subsets of up to about 20 items | Travelling salesman for small n     |
| State machine | `dp[i][holding]` for "holding a stock or not"     | Stock trading with cooldown or fees |

## Common mistakes

- **Coding before you can state the state.** If you cannot say what `dp[i]` means in one sentence, stop and think.
- **Wrong base cases.** Test the empty string, zero capacity and a single item by hand.
- **Off-by-one between `dp` and string indexes.** With a table of size `n + 1`, row `i` uses `charAt(i - 1)`.
- **Wrong loop direction in a one-row knapsack.** Down for 0/1, up for unbounded.
- **Memoization on very deep recursion.** For large n, use bottom-up to avoid `StackOverflowError`.
- **Using greedy where DP is needed.** Test greedy on a small tricky input, like coin change with `[1, 3, 4]`.

## How to answer in the interview

_Q: How do you recognise a DP problem?_
A: I look for a question about a minimum, a maximum, a count of ways, or "is it possible". I also look for choices at each step that lead to smaller versions of the same problem. If a plain recursion would solve the same sub-problem many times, DP applies. Then I define the state and the recurrence before writing code.

_Q: What is the difference between memoization and tabulation?_
A: Memoization keeps the recursive code and caches each result, so it computes only the states it needs. Tabulation fills a table from the smallest states up, with loops and no recursion. Tabulation avoids stack overflow and makes it easy to keep only the last row. I often start top-down to find the recurrence, then switch to bottom-up if the input is large.

_Q: Explain the edit distance recurrence._
A: `dp[i][j]` is the edit distance between the first `i` characters of one string and the first `j` of the other. If the last characters match, it equals `dp[i-1][j-1]`. Otherwise it is one plus the minimum of replace, delete and insert, which are the diagonal, upper and left cells. The base cases are `dp[i][0] = i` and `dp[0][j] = j`.

_Q: Why does the 0/1 knapsack loop go downward over capacity?_
A: With one row, `dp[c - w]` must still hold the value from before the current item. Going downward, I update large capacities first, so the smaller cells I read are still old values. Going upward would read cells already updated for this item, so the item could be used twice. That upward version is exactly the unbounded knapsack.

_Q: How does the O(n log n) LIS work?_
A: I keep an array `tails`, where `tails[k]` is the smallest last value of any increasing subsequence of length `k + 1`. This array stays sorted. For each number, I binary search for the first tail that is greater or equal and replace it, or I append if the number is larger than all tails. The length of `tails` is the answer.

_Q: How do you get the actual solution, not just its value?_
A: I keep the full table, then walk back from the final cell. At each cell I check which choice produced its value, like a match on the diagonal in LCS, and move to that cell. I collect the choices along the way and reverse them at the end. This needs the full table, so I cannot use the one-row memory trick.

_Q: When is greedy enough, and when do you need DP?_
A: Greedy works when a local best choice is always part of a best overall answer, and I can prove it with an exchange argument. Activity selection is an example. Coin change with arbitrary coins is not, because greedy can give more coins than needed. If I find one small counterexample, I switch to DP.

## Words to know

| Term                     | Meaning                                                       |
| ------------------------ | ------------------------------------------------------------- |
| Dynamic programming      | Solving each sub-problem once, saving it, and building on it. |
| State                    | The values that identify one sub-problem, like `i` and `j`.   |
| Recurrence               | The formula that builds a state from smaller states.          |
| Base case                | The smallest states, whose answers are known directly.        |
| Optimal substructure     | The best answer is built from best answers to sub-problems.   |
| Overlapping sub-problems | The same sub-problem appears many times.                      |
| Memoization              | Caching results of a recursive function.                      |
| Tabulation               | Filling a DP table bottom-up with loops.                      |
| Subsequence              | Items in their original order, with some skipped.             |
| Edit distance            | The fewest inserts, deletes and replaces between two strings. |
| Knapsack                 | Choosing items under a weight limit to get the highest value. |
| Interval DP              | DP over ranges `[i, j]`, trying every split point.            |
