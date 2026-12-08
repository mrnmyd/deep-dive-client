# Arrays: static vs dynamic, Kadane, Boyer-Moore, Dutch National Flag

## In one line

An array keeps elements next to each other in memory, so you can read any position in constant time. Most array problems are solved by one scan that keeps a simple rule true.

## Why interviewers ask this

- Arrays are the most common input in coding rounds. Many "hard-looking" problems are one scan with two pointers or a running total.
- They test if you can state an **invariant**: a rule that stays true at every step of a loop.
- Kadane, Boyer-Moore and Dutch National Flag are short, so interviewers expect bug-free code and clear reasoning.

## Static vs dynamic arrays

| Point               | Static array (`int[10]`)       | Dynamic array (`ArrayList`, JS array)          |
| ------------------- | ------------------------------ | ---------------------------------------------- |
| Size                | Fixed when created             | Grows when needed                              |
| Read by index       | O(1)                           | O(1)                                           |
| Add at the end      | Not possible                   | Amortised O(1)                                 |
| Insert at the front | O(n): shift everything         | O(n): shift everything                         |
| Memory              | One block; very cache-friendly | One block; copied to a new block when it grows |

**Big-O** describes how the work grows with the input size `n`. O(1) means constant work, and O(n) means work grows in line with `n`.

### Why adding is "amortised O(1)"

- When a dynamic array is full, it makes a bigger block and copies all elements. That one add costs O(n).
- The new block is much bigger. Java's `ArrayList` grows by about 1.5 times, and other languages often double.
- So many cheap adds follow each expensive copy. The **amortised** cost, the average over many adds, stays O(1).

If you know the final size, create the list with that capacity. This avoids the copies.

## Find the invariant

Before you code, say in one sentence what is true after each step. For example: "`best` is the largest sum of any subarray seen so far."

The invariant tells you how to start, what to update, and when you are done. It also makes your code easy to explain.

## Kadane's algorithm: maximum subarray sum

**Problem:** find the contiguous subarray with the largest sum. For `[-2, 1, -3, 4, -1, 2, 1, -5, 4]` the answer is `6`, from `[4, -1, 2, 1]`.

Trying every start and end is O(n²). Kadane does it in O(n) with one idea:

> The best subarray that ends at index `i` is either `nums[i]` alone, or the best subarray ending at `i - 1` plus `nums[i]`.

```java
// Kadane: O(n) time, O(1) space
int maxSubArray(int[] nums) {
    int current = nums[0];   // best sum of a subarray ending here
    int best = nums[0];      // best sum seen anywhere
    for (int i = 1; i < nums.length; i++) {
        current = Math.max(nums[i], current + nums[i]);
        best = Math.max(best, current);
    }
    return best;
}
```

Trace for `[-2, 1, -3, 4, -1, 2, 1, -5, 4]`:

| i       | 0   | 1   | 2   | 3   | 4   | 5   | 6   | 7   | 8   |
| ------- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| nums[i] | -2  | 1   | -3  | 4   | -1  | 2   | 1   | -5  | 4   |
| current | -2  | 1   | -2  | 4   | 3   | 5   | 6   | 1   | 5   |
| best    | -2  | 1   | 1   | 4   | 4   | 5   | 6   | 6   | 6   |

At `i = 3`, `current + 4 = 2` is less than `4` alone. So the subarray starts again at index 3.

Start both values at `nums[0]`, not `0`. For an all-negative array like `[-3, -1, -4]`, the answer is `-1`, not `0`.

## Boyer-Moore voting: majority element

**Problem:** find the element that appears more than `n / 2` times.

- A hash map of counts works in O(n) time, but uses O(n) extra space.
- Boyer-Moore uses O(1) space. The idea is **cancelling**: pair each majority element with a different element and remove both. The majority has more than half, so it is what remains.

```java
// Boyer-Moore voting: O(n) time, O(1) space
int majorityElement(int[] nums) {
    int candidate = 0, count = 0;
    for (int n : nums) {
        if (count == 0) candidate = n;
        count += (n == candidate) ? 1 : -1;
    }
    return candidate;   // valid only if a majority is guaranteed
}
```

If the problem does not promise a majority, do a second pass. Count `candidate` and check that it appears more than `n / 2` times.

## Dutch National Flag: three-way partition

**Problem:** sort an array that holds only `0`, `1` and `2`, in one pass with O(1) extra space. This is LeetCode "Sort Colors".

Three pointers split the array into four regions:

```text
[ 0 0 0 | 1 1 1 | ? ? ? | 2 2 2 ]
          ^low    ^mid  ^high
```

- Everything before `low` is `0`.
- From `low` to `mid - 1` is `1`.
- From `mid` to `high` is not checked yet.
- Everything after `high` is `2`.

```java
// Dutch National Flag: one pass, O(1) space
void sortColors(int[] nums) {
    int low = 0, mid = 0, high = nums.length - 1;
    while (mid <= high) {
        if (nums[mid] == 0) {
            swap(nums, low++, mid++);
        } else if (nums[mid] == 1) {
            mid++;
        } else {
            swap(nums, mid, high--);   // do not move mid: new value is unchecked
        }
    }
}
```

The common bug is moving `mid` after swapping with `high`. The value that came from `high` has not been checked yet, so `mid` must look at it again.

## Prefix sums

A **prefix sum** array stores the running total. Then any range sum takes O(1).

```java
// prefix[i] = sum of nums[0..i-1]; range sum l..r = prefix[r + 1] - prefix[l]
int[] prefix = new int[nums.length + 1];
for (int i = 0; i < nums.length; i++) {
    prefix[i + 1] = prefix[i] + nums[i];
}
```

Combine prefix sums with a hash map to count subarrays that sum to `k`:

```java
// Count subarrays with sum k: O(n) time, O(n) space
int subarraySum(int[] nums, int k) {
    Map<Integer, Integer> seen = new HashMap<>(Map.of(0, 1));
    int sum = 0, count = 0;
    for (int n : nums) {
        sum += n;
        count += seen.getOrDefault(sum - k, 0);   // earlier prefix that leaves k
        seen.merge(sum, 1, Integer::sum);
    }
    return count;
}
```

This works with negative numbers, unlike a sliding window.

## Two pointers

Two pointers move toward each other, or in the same direction, to avoid a nested loop.

```java
// Two Sum on a sorted array: O(n) time, O(1) space
int[] twoSumSorted(int[] a, int target) {
    int l = 0, r = a.length - 1;
    while (l < r) {
        int sum = a[l] + a[r];
        if (sum == target) return new int[] {l, r};
        if (sum < target) l++;   // need a bigger sum
        else r--;                // need a smaller sum
    }
    return new int[] {-1, -1};
}
```

The array must be sorted. On an unsorted array, use a hash map of the values seen so far.

## Sliding window

A **sliding window** is a range `[left, right]` that grows on the right and shrinks on the left. Use it for "longest" or "shortest" subarrays or substrings that meet a rule.

```java
// Longest substring without repeating characters: O(n)
int lengthOfLongestSubstring(String s) {
    Map<Character, Integer> lastSeen = new HashMap<>();
    int best = 0, left = 0;
    for (int right = 0; right < s.length(); right++) {
        char c = s.charAt(right);
        if (lastSeen.getOrDefault(c, -1) >= left) {
            left = lastSeen.get(c) + 1;   // jump past the repeat
        }
        lastSeen.put(c, right);
        best = Math.max(best, right - left + 1);
    }
    return best;
}
```

A sliding window needs a **monotonic** rule. If a window breaks the rule, any bigger window breaks it too. Negative numbers often break this for sums.

## Which technique to try

```mermaid
flowchart TD
  Q["Array problem"] --> S{"Is the input sorted?"}
  S -->|Yes| TP["Two pointers or binary search"]
  S -->|No| C{"Contiguous subarray or substring?"}
  C -->|"Yes, sum with negatives"| PS["Prefix sum + hash map"]
  C -->|"Yes, longest or shortest with a rule"| SW["Sliding window"]
  C -->|"Yes, max sum"| K["Kadane"]
  C -->|No| H{"Need to find pairs or counts?"}
  H -->|Yes| HM["Hash map or set"]
  H -->|No| SO["Sort first, then scan"]
```

## Common mistakes

- **Starting Kadane with `best = 0`.** All-negative input then returns `0`, which is wrong.
- **Moving `mid` after the `2` swap in Dutch National Flag.** An unchecked value is skipped.
- **Using a sliding window when values can be negative.** The window rule is no longer monotonic; use prefix sums.
- **Off-by-one errors in ranges.** Decide if `right` is inclusive or exclusive, and keep it the same everywhere.
- **Removing items from a list while looping forward by index.** The next item shifts into the current index and is skipped. Loop backwards, or use an iterator.
- **Integer overflow on large sums.** Use `long` when values and counts can be large.

## How to answer in the interview

_Q: Why is adding to an `ArrayList` amortised O(1)?_
A: When the list is full, it copies all elements into a bigger array, which costs O(n) once. Java grows the array by about 1.5 times, so many cheap adds follow each copy. Spread over all the adds, the cost per add stays constant. If I know the final size, I set the capacity up front to skip the copies.

_Q: Explain Kadane's algorithm._
A: I keep two values: the best sum of a subarray ending at the current index, and the best sum seen so far. At each element, I either extend the previous subarray or start a new one at this element, whichever is bigger. Then I update the overall best. It is O(n) time and O(1) space, and I start both values at the first element to handle all-negative arrays.

_Q: How would you find the maximum product subarray?_
A: I use the same idea as Kadane, but I track both the largest and the smallest product ending at each index. A negative number turns the smallest product into the largest one. So at each step I compute both from the previous pair and the current value. The answer is the largest value seen.

_Q: How does Boyer-Moore voting work, and when do you need a second pass?_
A: It keeps a candidate and a count. A matching element adds one, a different element subtracts one, and at zero we pick a new candidate. This works because the majority element cannot be fully cancelled out. If the problem does not guarantee a majority, I do a second pass to confirm the candidate's count.

_Q: When would you use a sliding window, and when prefix sums?_
A: I use a sliding window for longest or shortest subarrays where the rule is monotonic, like all values positive. If values can be negative, growing the window can make the sum smaller, so the window logic breaks. Then I use prefix sums with a hash map. That handles any values in O(n) time.

_Q: When would you choose a linked list over an array?_
A: Rarely in practice. A linked list helps when I insert or remove in the middle often and already hold a reference to the node. Arrays win in most other cases, because reads by index are O(1) and memory is cache-friendly. Even many middle inserts are often faster on an array for small sizes.

## Words to know

| Term                | Meaning                                                 |
| ------------------- | ------------------------------------------------------- |
| Big-O               | How the work grows as the input size grows.             |
| Amortised cost      | The average cost per operation over many operations.    |
| Invariant           | A rule that stays true at every step of a loop.         |
| Subarray            | A contiguous part of an array.                          |
| Kadane's algorithm  | An O(n) way to find the maximum subarray sum.           |
| Boyer-Moore voting  | An O(1)-space way to find a majority element.           |
| Dutch National Flag | A one-pass partition of an array into three groups.     |
| Prefix sum          | A running total that gives any range sum in O(1).       |
| Two pointers        | Two indexes that move to avoid a nested loop.           |
| Sliding window      | A range that grows and shrinks while scanning an array. |
