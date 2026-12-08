# Searching & Sorting: binary search on answer, quick sort, merge sort

## In one line

Binary search finds a boundary in O(log n) by halving the range each step. Sorting puts data in order so that other steps, like two pointers or binary search, become possible.

## Why interviewers ask this

- Binary search looks easy, but off-by-one bugs are very common. Interviewers watch how you choose the bounds and the loop condition.
- "Binary search on the answer" is a strong pattern for medium and hard problems. Many people do not spot it.
- Knowing how quick sort and merge sort work explains real choices, like why Java sorts objects with a stable algorithm.

## Binary search

Binary search needs a **monotonic condition**. This is a test that is `false` at first, then `true` to the end. You search for the point where it switches.

```text
index:      0      1      2      3     4     5
a[i] >= 7:  false  false  false  true  true  true
                                 ^ first true: the answer
```

A sorted array is the classic case. But the same idea works on any range where such a test exists.

### One template for everything

This template finds the **first index where the condition is true**. It uses a half-open range `[lo, hi)`.

```java
// First index i in [0, n) where a[i] >= target; returns n if none
int lowerBound(int[] a, int target) {
    int lo = 0, hi = a.length;           // answer is somewhere in [lo, hi]
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;    // avoids int overflow
        if (a[mid] >= target) hi = mid;  // mid could be the answer
        else lo = mid + 1;               // the answer is to the right
    }
    return lo;
}
```

- To find an exact value, call `lowerBound` and check `a[i] == target`.
- To find the last occurrence, find the first index where `a[i] > target`, then subtract one.
- `(lo + hi) / 2` can overflow when both are large. `lo + (hi - lo) / 2` cannot.

Learn one template well and use it every time. Mixing `lo <= hi` and `lo < hi` styles is the main source of bugs.

### Rotated sorted arrays

In a sorted array rotated at some point, like `[4, 5, 6, 7, 0, 1, 2]`, one half around `mid` is always sorted.

- Compare `a[mid]` with `a[hi]` to find which half is sorted.
- If the target is inside the sorted half's range, search there. Otherwise, search the other half.
- To find the minimum, use the same comparison: if `a[mid] > a[hi]`, the minimum is to the right of `mid`.

## Binary search on the answer

Sometimes you do not search an array. You search the range of **possible answers**.

Ask: "Is the answer at most `x`?" If yes for `x`, then also yes for every value above `x`. That is a monotonic condition, so binary search works.

**Example: Koko eating bananas.** Koko eats `k` bananas per hour from one pile. Find the smallest `k` that lets her finish all piles in `h` hours.

```java
// Smallest speed k that finishes all piles within h hours
int minEatingSpeed(int[] piles, int h) {
    int lo = 1, hi = Arrays.stream(piles).max().getAsInt();
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (hoursNeeded(piles, mid) <= h) hi = mid;   // fast enough; try slower
        else lo = mid + 1;                            // too slow
    }
    return lo;
}

long hoursNeeded(int[] piles, int k) {
    long hours = 0;
    for (int p : piles) hours += (p + k - 1) / k;     // ceiling of p / k
    return hours;
}
```

The search is always the same. The real work is the **check function**, here `hoursNeeded`.

Signs that a problem uses this pattern:

- "Find the minimum largest..." or "the maximum smallest..."
- The answer is a number in a known range, and checking one candidate is easy.

Examples are "ship packages within D days" and "split an array to minimise the largest sum".

**Cost:** O(n × log(range)). For Koko, that is O(n × log(max pile)).

## Sorting algorithms

| Algorithm     | Average    | Worst      | Extra space | Stable | Notes                                 |
| ------------- | ---------- | ---------- | ----------- | ------ | ------------------------------------- |
| Quick sort    | O(n log n) | O(n²)      | O(log n)    | No     | Fast in practice; works in place      |
| Merge sort    | O(n log n) | O(n log n) | O(n)        | Yes    | Good for linked lists and huge files  |
| Heap sort     | O(n log n) | O(n log n) | O(1)        | No     | Guaranteed bound; slower in practice  |
| Timsort       | O(n log n) | O(n log n) | O(n)        | Yes    | Very fast on partly sorted data       |
| Counting sort | O(n + k)   | O(n + k)   | O(n + k)    | Yes    | Only for small integer keys (range k) |

A **stable** sort keeps equal items in their original order. This matters when you sort by one field after another, like by date and then by name.

### What Java uses

- `Arrays.sort(int[])` and other primitive arrays use **dual-pivot quick sort**. Recent JDKs fall back to heap sort when the recursion gets too deep, which avoids the O(n²) worst case.
- `Arrays.sort(Object[])`, `List.sort` and `Collections.sort` use **Timsort**, which is stable.
- Stability does not matter for primitives, because two equal `int` values cannot be told apart.

Comparison sorts cannot beat O(n log n) in the worst case. Counting sort and radix sort are faster only because they do not compare items.

## Quick sort

Pick a **pivot**. Move smaller items to its left and bigger items to its right. Then sort each side the same way.

```java
// Quick sort with a random pivot (Hoare-style partition)
void quickSort(int[] a, int lo, int hi) {
    if (lo >= hi) return;
    int pivot = a[ThreadLocalRandom.current().nextInt(lo, hi + 1)];
    int i = lo, j = hi;
    while (i <= j) {
        while (a[i] < pivot) i++;
        while (a[j] > pivot) j--;
        if (i <= j) swap(a, i++, j--);
    }
    quickSort(a, lo, j);   // left part: values <= pivot
    quickSort(a, i, hi);   // right part: values >= pivot
}
```

- The worst case, O(n²), happens when the pivot is always the smallest or largest item. A fixed first-element pivot on sorted input does exactly this.
- A **random pivot** makes the worst case very unlikely for any input.
- **Quickselect** uses the same partition but recurses into one side only. It finds the k-th smallest item in O(n) on average.

## Merge sort

Split the array in half, sort each half, then **merge** the two sorted halves.

```mermaid
flowchart TD
  A["[7, 3, 5, 1]"] --> B["[7, 3]"]
  A --> C["[5, 1]"]
  B --> D["[3, 7]"]
  C --> E["[1, 5]"]
  D --> F["merge: [1, 3, 5, 7]"]
  E --> F
```

```java
// Merge sort: sorts a[lo..hi) using a shared buffer
void mergeSort(int[] a, int[] buf, int lo, int hi) {
    if (hi - lo < 2) return;
    int mid = lo + (hi - lo) / 2;
    mergeSort(a, buf, lo, mid);
    mergeSort(a, buf, mid, hi);
    int i = lo, j = mid, k = lo;
    while (i < mid && j < hi) {
        buf[k++] = (a[i] <= a[j]) ? a[i++] : a[j++];   // <= keeps it stable
    }
    while (i < mid) buf[k++] = a[i++];
    while (j < hi) buf[k++] = a[j++];
    System.arraycopy(buf, lo, a, lo, hi - lo);
}
```

- It is always O(n log n): there are log n levels, and each level does O(n) work to merge.
- It needs O(n) extra memory for arrays. For linked lists it needs no extra array, so it is the usual way to sort a list.
- The merge step can also **count inversions**: pairs where a bigger item comes before a smaller one.

### Sorting data that does not fit in memory

**External merge sort** handles files bigger than RAM:

1. Read a chunk that fits in memory, sort it, and write it to disk as a sorted "run".
2. Repeat until the whole file is in sorted runs.
3. Merge all runs at once with a min-heap that holds the next item from each run.

Databases use this for large `ORDER BY` queries.

## Choosing a sort

- Use the built-in sort by default. It is well tested and fast.
- Need equal items to keep their order? Use a stable sort, like Timsort for objects.
- Sorting a linked list? Use merge sort.
- Need only the top k items? Use a heap, which is O(n log k), not a full sort.
- Keys are small integers, like ages from 0 to 120? Use counting sort, which is O(n + k).

## Common mistakes

- **Mixing binary search templates.** Choose one style of bounds and loop condition, and use it everywhere.
- **Overflow in `(lo + hi) / 2`.** Use `lo + (hi - lo) / 2`.
- **Infinite loops.** With `lo < hi` and `hi = mid`, always use `lo = mid + 1` on the other side.
- **A check function that is not monotonic.** Binary search on the answer then gives wrong results.
- **Sorting the whole list for "top k".** A heap of size k is faster.
- **A comparator that subtracts values, like `a - b`.** It can overflow. Use `Integer.compare(a, b)`.

## How to answer in the interview

_Q: How do you avoid off-by-one errors in binary search?_
A: I use one template every time: find the first index where a condition is true, over a half-open range. The loop runs while `lo < hi`. If the condition holds at `mid`, I set `hi = mid`, and otherwise `lo = mid + 1`. When the loop ends, `lo` is the answer, and I test the template on arrays of size zero, one and two.

_Q: What is binary search on the answer?_
A: Instead of searching an array, I search the range of possible answers. It works when a check like "can we finish with capacity x?" is monotonic: once true, it stays true for bigger x. I binary search for the smallest x where the check passes. The cost is the check time multiplied by the log of the range.

_Q: When is quick sort O(n²), and how do you avoid it?_
A: It happens when each pivot is the smallest or largest item, so each split removes only one item. A fixed first-element pivot on sorted input causes this. A random pivot makes it very unlikely for any input. Java's primitive sort also switches to heap sort if the recursion gets too deep.

_Q: Why does Java use a stable sort for objects but not for primitives?_
A: For objects, stability matters, because equal items can still differ in other fields. Users expect a sort by one field to keep an earlier order for ties. For primitives, two equal values cannot be told apart, so stability changes nothing. That lets Java use a faster quick sort for primitive arrays.

_Q: How would you sort 1 TB of data with 8 GB of RAM?_
A: I would use external merge sort. I read chunks that fit in memory, sort each one, and write it to disk as a sorted run. Then I merge all runs in one pass with a min-heap holding the next item of each run. This reads and writes the data only a few times, which matters because disk is the slow part.

_Q: How do you find the minimum in a rotated sorted array?_
A: I binary search and compare `a[mid]` with `a[hi]`. If `a[mid]` is bigger, the rotation point is to the right, so `lo = mid + 1`. Otherwise the minimum is at `mid` or to its left, so `hi = mid`. When the loop ends, `lo` points to the minimum, in O(log n) time.

## Words to know

| Term                        | Meaning                                                      |
| --------------------------- | ------------------------------------------------------------ |
| Binary search               | Finding a value or boundary by halving the range each step.  |
| Monotonic condition         | A test that switches from false to true once and stays true. |
| Lower bound                 | The first index whose value is at least the target.          |
| Binary search on the answer | Binary search over possible answers, using a check function. |
| Pivot                       | The item quick sort uses to split the array.                 |
| Partition                   | Moving items to the correct side of the pivot.               |
| Quickselect                 | Finding the k-th smallest item with quick sort's partition.  |
| Stable sort                 | A sort that keeps equal items in their original order.       |
| Timsort                     | The stable merge-based sort Java uses for objects.           |
| External sort               | Sorting data that is bigger than memory, using disk.         |
| Inversion                   | A pair of items that is in the wrong order.                  |
