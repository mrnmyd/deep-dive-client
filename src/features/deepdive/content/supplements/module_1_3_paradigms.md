# Algorithm Paradigms — supplement

## Common mistakes across this module

- **Off-by-one errors in DP tables.** With a table of size `n + 1`, row `i` means "the first `i` items", so it reads item `i - 1`.
- **Backtracking without pruning.** Check constraints before you recurse, not at the leaf.
- **Infinite binary search loops.** With `lo < hi` and `hi = mid`, the other side must be `lo = mid + 1`.
- **Quick sort on sorted input with a fixed pivot.** It becomes O(n²). Use a random pivot.
- **Greedy without a reason.** Test it on a small tricky input first. One counterexample means DP.

## Interview questions across this module

_Q: How do you choose between backtracking, greedy and dynamic programming?_
A: If I need all solutions, or any valid one, I use backtracking with pruning. If I need the best answer and a local choice can be proven safe, I use greedy. If the best answer depends on choices that lead to repeated sub-problems, I use DP. I often start from the plain recursion and see which of these it turns into.

_Q: How do you decide between top-down and bottom-up DP?_
A: Top-down is quick to write from the recursion, and it only computes the states it needs. Bottom-up has no recursion, so it cannot overflow the stack, and it makes it easy to keep only one row. Both have the same Big-O. I often find the recurrence top-down, then switch to bottom-up for large inputs.

_Q: How do you reduce 0/1 knapsack from O(n × W) memory to O(W)?_
A: I keep one row indexed by capacity, and loop over items on the outside. For each item, I loop capacity from `W` down to the item's weight. Going downward means `dp[c - w]` still holds the value from before this item. So each item is used at most once.

_Q: When is greedy better than DP?_
A: When I can show, with an exchange argument, that the greedy choice is always part of some best answer. Then greedy gives the same result with much less work, usually a sort plus one scan. Interval scheduling by earliest end time is an example. If I cannot show this, I test tricky inputs or use DP.
