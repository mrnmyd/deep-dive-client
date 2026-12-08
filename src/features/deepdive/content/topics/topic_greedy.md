# Greedy: interval scheduling, Huffman, Jump Game, when greedy is provably correct

## In one line

A greedy algorithm makes the best-looking choice at each step and never goes back. It is fast and short. But it is only correct when local best choices lead to the best overall answer.

## Why interviewers ask this

- Greedy solutions are short, so interviewers focus on **why** they are correct, not only on the code.
- Many interval problems, like meeting rooms and merging ranges, are greedy after sorting.
- A strong candidate can spot when greedy fails and switch to dynamic programming.

## How greedy works

1. Choose a rule for the next step, like "take the interval that ends first".
2. Often, sort the input so the rule is easy to apply.
3. Apply the rule once per item. Never undo a choice.

Greedy is usually O(n log n) for the sort, plus O(n) for the scan.

## Proving a greedy choice is safe

The common tool is the **exchange argument**:

1. Take any optimal solution that differs from the greedy one.
2. Find the first place where they differ.
3. Show that you can swap in the greedy choice without making the solution worse.
4. Repeat. The optimal solution turns into the greedy one, so greedy is optimal too.

In an interview, a short version is enough. For example: taking the earliest end time never leaves less room for later meetings.

If you cannot make this argument, test greedy on small tricky inputs. One counterexample means you need another approach, often DP.

## Where greedy works

| Problem               | Greedy rule                                | Why it is safe                                     |
| --------------------- | ------------------------------------------ | -------------------------------------------------- |
| Activity selection    | Take the interval that ends first          | It leaves the most time for the rest               |
| Merge intervals       | Sort by start, extend the current range    | Sorted order means overlaps are next to each other |
| Jump Game             | Track the farthest index you can reach     | Any reachable index can only extend the reach      |
| Gas station           | Restart after the tank goes negative       | No start inside a failed stretch can work          |
| Huffman coding        | Merge the two least frequent symbols       | They belong deepest in an optimal tree             |
| Fractional knapsack   | Take items by value per kilo               | Items can be split, so the best ratio always wins  |
| Minimum spanning tree | Take the cheapest edge that makes no cycle | The cut property of spanning trees                 |
| Dijkstra              | Expand the closest unvisited node          | Safe only with non-negative weights                |

## Interval scheduling

**Problem:** given meetings with start and end times, attend as many as possible without overlap.

| Meeting | Start | End |
| ------- | ----- | --- |
| A       | 0     | 4   |
| B       | 1     | 3   |
| C       | 3     | 5   |
| D       | 4     | 6   |
| E       | 5     | 8   |

Sort by end time: B, A, C, D, E. Then:

- Take B, which ends at 3. A starts at 0, before 3, so skip it.
- Take C, which starts at 3. D starts at 4, before C ends, so skip it.
- Take E. The answer is 3 meetings: B, C and E.

```java
// Most non-overlapping intervals: sort by end, take each one that fits
int maxMeetings(int[][] intervals) {
    Arrays.sort(intervals, Comparator.comparingInt(a -> a[1]));
    int count = 0;
    long lastEnd = Long.MIN_VALUE;
    for (int[] in : intervals) {
        if (in[0] >= lastEnd) {   // starts after the last chosen one ends
            count++;
            lastEnd = in[1];
        }
    }
    return count;
}
```

- Sorting by **start** time fails. A long early meeting can block many short ones.
- Sorting by **length** also fails. A short meeting can overlap two others that would both fit.
- "Minimum intervals to remove so the rest do not overlap" is the same problem: total minus this count.

### Related interval problems

- **Merge intervals:** sort by start. If the next interval starts before the current one ends, extend the current end. Otherwise start a new range.
- **Meeting rooms II (minimum rooms):** sort by start, and keep a min-heap of end times. If the earliest end is before the new start, reuse that room.
- **Minimum arrows to burst balloons:** sort by end and shoot at the end of the first balloon. Skip every balloon that the arrow hits.

## Jump Game

**Jump Game I:** `nums[i]` is the longest jump from index `i`. Can you reach the last index?

```java
// Can we reach the end? Track the farthest reachable index
boolean canJump(int[] nums) {
    int farthest = 0;
    for (int i = 0; i < nums.length; i++) {
        if (i > farthest) return false;   // we can never get to i
        farthest = Math.max(farthest, i + nums[i]);
    }
    return true;
}
```

**Jump Game II:** find the fewest jumps to reach the end. Treat it like BFS by levels: all indexes you can reach with `k` jumps form one level.

```java
// Fewest jumps: each "level" is the range reachable with one more jump
int jump(int[] nums) {
    int jumps = 0, levelEnd = 0, farthest = 0;
    for (int i = 0; i < nums.length - 1; i++) {
        farthest = Math.max(farthest, i + nums[i]);
        if (i == levelEnd) {   // used up this jump's range
            jumps++;
            levelEnd = farthest;
        }
    }
    return jumps;
}
```

## Gas station

**Problem:** stations sit on a circle. `gas[i]` is the fuel at station `i`, and `cost[i]` is the fuel to drive to the next one. Find a start station that lets you go all the way round, or return `-1`.

- If total gas is less than total cost, no start works.
- Otherwise, drive from station 0. When the tank goes below zero at station `i`, no station from the start to `i` can work. So start again at `i + 1`.

```java
// Gas station: one pass, O(n)
int canCompleteCircuit(int[] gas, int[] cost) {
    int total = 0, tank = 0, start = 0;
    for (int i = 0; i < gas.length; i++) {
        int diff = gas[i] - cost[i];
        total += diff;
        tank += diff;
        if (tank < 0) {   // cannot reach i + 1 from start
            start = i + 1;
            tank = 0;
        }
    }
    return total >= 0 ? start : -1;
}
```

## Huffman coding

**Huffman coding** gives short bit codes to frequent symbols and long codes to rare ones. It is used in compression formats like DEFLATE (ZIP, gzip, PNG).

1. Put every symbol in a min-heap, ordered by frequency.
2. Take the two least frequent nodes. Join them under a new node whose frequency is their sum.
3. Put the new node back. Repeat until one node, the root, is left.
4. Each left edge is `0` and each right edge is `1`. A symbol's code is the path from the root.

```mermaid
flowchart TD
  R["100"] -->|0| A["a: 45"]
  R -->|1| N1["55"]
  N1 -->|0| N2["25"]
  N1 -->|1| N3["30"]
  N2 -->|0| C["c: 12"]
  N2 -->|1| B["b: 13"]
  N3 -->|0| N4["14"]
  N3 -->|1| D["d: 16"]
  N4 -->|0| F["f: 5"]
  N4 -->|1| E["e: 9"]
```

Here `a` is the most frequent and gets the 1-bit code `0`, while the rare `f` and `e` get 4-bit codes.

No code is the start of another code, so the bits decode without separators. This is called a **prefix code**.

With a heap, building the tree takes O(n log n) for `n` symbols.

## When greedy fails

| Problem                                  | Greedy idea                  | Counterexample                                                               |
| ---------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------- |
| Coin change, coins `[1, 3, 4]`, amount 6 | Take the biggest coin        | Greedy: 4 + 1 + 1 = 3 coins. Best: 3 + 3 = 2 coins.                          |
| 0/1 knapsack, capacity 50                | Take the best value per kilo | Items (10 kg, 60), (20 kg, 100), (30 kg, 120): greedy gets 160, best is 220. |
| Shortest path with negative edges        | Dijkstra                     | A negative edge found later can shorten a "final" distance.                  |
| Travelling salesman                      | Go to the nearest city       | It can be far from the best tour.                                            |

In each case, use DP, Bellman-Ford or another exact method instead.

Coin change with standard coins like 1, 5, 10 and 25 works with greedy. That is a property of those coin values, not of the problem in general.

## Common mistakes

- **Using greedy without a reason.** State why the choice is safe, or test it on small tricky inputs.
- **Sorting by the wrong key.** Interval scheduling needs end time, not start time or length.
- **Inclusive or exclusive ends.** Decide if a meeting ending at 3 overlaps one starting at 3, and use `>=` or `>` to match.
- **Comparators that subtract, like `a[1] - b[1]`.** They overflow with large values. Use `Comparator.comparingInt`.
- **Calling a heuristic "greedy" and assuming it is optimal.** Nearest-city routing is a heuristic, not an exact method.

## How to answer in the interview

_Q: How do you decide between greedy and dynamic programming?_
A: I first look for a simple local rule, like "earliest end time" or "largest reach". Then I try to justify it with an exchange argument: swapping the greedy choice into any optimal answer never makes it worse. I also test small tricky inputs. If I find a counterexample, or the choice depends on future decisions, I use DP.

_Q: Why does interval scheduling sort by end time?_
A: The meeting that ends first leaves the most time for all the others. If an optimal schedule starts with a different meeting, I can swap in the earliest-ending one, and nothing else is blocked. Sorting by start time fails, because one long early meeting can block many short ones. After the sort, one pass takes every meeting that starts after the last chosen one ends.

_Q: Explain the gas station solution._
A: If total gas is less than total cost, no start works. Otherwise, I drive from station 0 and track the tank. When it drops below zero at station `i`, no start between the current start and `i` can work, because each would arrive at `i` with even less fuel. So I restart at `i + 1`, and one pass finds the answer in O(n).

_Q: How does Huffman coding work, and why is it optimal?_
A: I put all symbols in a min-heap by frequency and keep merging the two least frequent into a new node. The finished tree gives each symbol a code from its path, with rare symbols deeper. It is optimal because the two rarest symbols can always be siblings at the deepest level of some best tree. Merging them reduces the problem to a smaller one of the same kind.

_Q: How do you find the minimum number of meeting rooms?_
A: I sort the meetings by start time and keep a min-heap of end times for rooms in use. For each meeting, if the smallest end time is at or before its start, I reuse that room by removing it from the heap. Then I add the new meeting's end time. The largest heap size during the scan is the answer, in O(n log n).

_Q: Where do greedy algorithms appear in real systems?_
A: Compression uses Huffman coding in formats like gzip and PNG. Routing protocols like OSPF use Dijkstra, which is greedy. Kruskal and Prim build minimum spanning trees for network design. Schedulers often use greedy rules like "shortest job first", which are simple and fast even when not perfectly optimal.

## Words to know

| Term                | Meaning                                                              |
| ------------------- | -------------------------------------------------------------------- |
| Greedy algorithm    | An algorithm that takes the best-looking choice at each step.        |
| Exchange argument   | A proof that swapping in the greedy choice never makes things worse. |
| Counterexample      | An input where a method gives a wrong answer.                        |
| Interval scheduling | Choosing the most non-overlapping intervals.                         |
| Huffman coding      | A compression method that gives short codes to frequent symbols.     |
| Prefix code         | A code where no code word is the start of another one.               |
| Fractional knapsack | Knapsack where items can be split; greedy is optimal.                |
| Heuristic           | A rule that often works well but has no proof of being optimal.      |
