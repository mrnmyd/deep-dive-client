# Bit Manipulation: tricks, XOR patterns, bitmask DP, set operations

## In one line

Bit manipulation treats an integer as a row of on/off flags. A few operators test, set and combine those flags in one CPU step. This gives fast tricks and compact sets.

## Why interviewers ask this

- Some classic problems have a short bit trick as the best answer, like "single number" with XOR.
- Bitmask DP is the standard way to handle subsets when there are at most about 20 items.
- Real code uses bits for permission flags, Bloom filters, hashing and network addresses.

## Operators

| Operator | Name                 | Example (4-bit)                       |
| -------- | -------------------- | ------------------------------------- |
| `&`      | AND                  | `1100 & 1010 = 1000`                  |
| `\|`     | OR                   | `1100 \| 1010 = 1110`                 |
| `^`      | XOR (exclusive or)   | `1100 ^ 1010 = 0110`                  |
| `~`      | NOT (flip every bit) | `~1100 = 0011`                        |
| `<<`     | Shift left           | `0011 << 1 = 0110`                    |
| `>>`     | Signed shift right   | Copies the sign bit in from the left  |
| `>>>`    | Unsigned shift right | Fills with zeros from the left (Java) |

Java stores negative numbers in **two's complement**: `-x` equals `~x + 1`. This is why some tricks below work.

## Common tricks

| Task                         | Expression                    | Note                       |
| ---------------------------- | ----------------------------- | -------------------------- |
| Is bit `i` set?              | `((x >> i) & 1) == 1`         | Brackets matter            |
| Set bit `i`                  | `x \| (1 << i)`               |                            |
| Clear bit `i`                | `x & ~(1 << i)`               |                            |
| Flip bit `i`                 | `x ^ (1 << i)`                |                            |
| Keep only the lowest set bit | `x & -x`                      | Used by Fenwick trees      |
| Remove the lowest set bit    | `x & (x - 1)`                 | Loop until 0 to count bits |
| Is x a power of two?         | `x > 0 && (x & (x - 1)) == 0` | Exactly one bit is set     |
| Count set bits               | `Integer.bitCount(x)`         | Often one CPU instruction  |

```text
x         = 0101 1000
x - 1     = 0101 0111   (the lowest 1 becomes 0, the zeros below become 1)
x & (x-1) = 0101 0000   (lowest 1 removed)
-x        = 1010 1000
x & -x    = 0000 1000   (only the lowest 1 kept)
```

## XOR patterns

XOR has three useful rules:

- `a ^ a = 0`: a value cancels itself.
- `a ^ 0 = a`: zero changes nothing.
- Order does not matter: `a ^ b ^ a = b`.

### Single number

Every value appears twice except one. XOR all of them: the pairs cancel, and the single value remains.

```java
// Single number: O(n) time, O(1) space
int singleNumber(int[] nums) {
    int x = 0;
    for (int n : nums) x ^= n;
    return x;
}
```

### Two single numbers

Every value appears twice except two, `a` and `b`.

1. XOR everything to get `a ^ b`. It is not zero, because `a` and `b` differ.
2. Take any set bit of that result, like `diff = xor & -xor`. At this bit, `a` and `b` differ.
3. Split the numbers by whether that bit is set. XOR each group to get `a` and `b`.

```mermaid
flowchart LR
  A["XOR all numbers"] --> B["x = a ^ b"]
  B --> C["diff = x & -x"]
  C --> D["Group 1: bit set"]
  C --> E["Group 2: bit not set"]
  D --> F["XOR group 1 = a"]
  E --> G["XOR group 2 = b"]
```

### Missing number

The array holds `0..n` with one value missing. XOR all indexes `0..n` with all values. Every present value cancels, and the missing one remains.

## Sets as bitmasks

With up to 32 items, an `int` can be a set. Bit `i` is 1 if item `i` is in the set. Use `long` for up to 64 items.

| Set operation       | Bitmask               |
| ------------------- | --------------------- |
| Union               | `a \| b`              |
| Intersection        | `a & b`               |
| Difference (a − b)  | `a & ~b`              |
| Size                | `Integer.bitCount(a)` |
| Full set of n items | `(1 << n) - 1`        |

```java
// Every subset of n items: masks from 0 to 2^n - 1
List<List<Integer>> subsets(int[] nums) {
    List<List<Integer>> out = new ArrayList<>();
    for (int mask = 0; mask < (1 << nums.length); mask++) {
        List<Integer> s = new ArrayList<>();
        for (int i = 0; i < nums.length; i++) {
            if (((mask >> i) & 1) == 1) s.add(nums[i]);
        }
        out.add(s);
    }
    return out;
}
```

To loop over every subset of a given mask `m`, use `for (int s = m; s > 0; s = (s - 1) & m)`. Doing this for every mask costs O(3ⁿ) in total.

## Bitmask DP

When the state is "which items have I used so far?", a bitmask can be the DP index. With n items there are 2ⁿ masks, so this works for n up to about 20.

**Travelling salesman (TSP):** visit every city once and return to the start, with the lowest total distance.

State: `dp[mask][last]` is the cheapest route from city 0 that visits exactly the cities in `mask` and ends at `last`.

```java
// TSP with bitmask DP: O(n² × 2^n) time
int tsp(int[][] d) {
    int n = d.length, FULL = (1 << n) - 1, INF = Integer.MAX_VALUE / 2;
    int[][] dp = new int[1 << n][n];
    for (int[] row : dp) Arrays.fill(row, INF);
    dp[1][0] = 0;                                   // only city 0 visited, standing at 0
    for (int mask = 1; mask <= FULL; mask++)
        for (int last = 0; last < n; last++) {
            if (dp[mask][last] == INF) continue;
            for (int next = 0; next < n; next++) {
                if ((mask & (1 << next)) != 0) continue;   // already visited
                int nm = mask | (1 << next);
                dp[nm][next] = Math.min(dp[nm][next], dp[mask][last] + d[last][next]);
            }
        }
    int best = INF;
    for (int last = 1; last < n; last++) best = Math.min(best, dp[FULL][last] + d[last][0]);
    return best;
}
```

For n = 16 this is about 16 million steps, which is fast. For n = 30 it is far too slow, and you need another method.

## Bits in real systems

- **Flags and permissions:** Unix file modes, like `rwx`, are bits. Many APIs pack options into one integer.
- **Bloom filters:** a large bit array where each item sets a few bits. The probabilistic data structures page covers them.
- **Hash tables:** Java's `HashMap` keeps its size a power of two. It finds the bucket with `hash & (size - 1)` instead of a slower `%`.
- **Networking:** a subnet mask like `/24` is a bitmask. `ip & mask` gives the network address.
- **Bitmap indexes:** some databases keep one bit per row for each value, and answer filters with AND and OR.

## Common mistakes

- **`1 << 31` and above with `int`.** `1 << 31` is negative, and `1 << 32` wraps to `1`. Use `1L << i` for 64-bit masks.
- **Missing brackets.** `==` binds tighter than `&`. In Java, `x & 1 == 1` does not compile; in C or JavaScript it is a silent bug. Write `(x & 1) == 1`.
- **`>>` on negative numbers.** It copies the sign bit, so the result stays negative. Use `>>>` to shift in zeros.
- **Checking `(x & (x - 1)) == 0` without `x > 0`.** Zero passes the check, but it is not a power of two.
- **Bitmask DP with too many items.** 2ⁿ grows very fast. Check the limit on n first.
- **Clever bit tricks in normal business code.** Prefer clear code, like `EnumSet`, unless speed or memory really matters.

## How to answer in the interview

_Q: How does `x & (x - 1)` work, and what is it used for?_
A: Subtracting one turns the lowest set bit into 0 and all the zeros below it into 1. ANDing with the original clears that lowest bit and leaves the rest. Repeating it until x is zero counts the set bits in O(number of set bits). It also tests for a power of two: the result is zero only when exactly one bit was set.

_Q: How do you find the one number that appears once when all others appear twice?_
A: I XOR all the numbers together. Equal numbers cancel because `a ^ a` is zero, and XOR order does not matter. What remains is the single number. This is O(n) time and O(1) space, with no hash set.

_Q: How do you find two numbers that each appear once?_
A: XOR of everything gives `a ^ b`, which is not zero. I take its lowest set bit with `x & -x`; `a` and `b` differ at that bit. I split all numbers into two groups by that bit and XOR each group. Each group then holds exactly one of the two numbers.

_Q: When is bitmask DP the right tool?_
A: When the state is a subset of a small set of items, usually 20 or fewer. Examples are the travelling salesman problem, assigning n workers to n jobs, and splitting items into groups. The table has 2ⁿ rows, so I check the limit on n first. If n is larger, I look for another structure in the problem.

_Q: Why does Java's `HashMap` use a power-of-two size?_
A: With a power-of-two size, `hash & (size - 1)` gives the bucket index, which is cheaper than `hash % size`. To make low bits well mixed, `HashMap` also XORs the high 16 bits of the hash into the low bits. Doubling the size on resize also splits each bucket cleanly into two. It is a good example of a bit trick in production code.

_Q: What is the difference between `>>` and `>>>` in Java?_
A: `>>` is a signed shift: it fills from the left with copies of the sign bit, so negative numbers stay negative. `>>>` is an unsigned shift: it always fills with zeros. I use `>>>` when I treat an `int` as raw bits, like in hash functions. I also use `(l + r) >>> 1` as a safe midpoint, because it cannot go negative on overflow.

## Words to know

| Term             | Meaning                                                           |
| ---------------- | ----------------------------------------------------------------- |
| Bit              | A single 0 or 1.                                                  |
| Bitmask          | An integer used as a set of on/off flags.                         |
| XOR              | Exclusive or: 1 when the two bits differ.                         |
| Two's complement | The way computers store negative integers; `-x = ~x + 1`.         |
| Lowest set bit   | The rightmost 1 bit of a number.                                  |
| Popcount         | The number of 1 bits in a number.                                 |
| Signed shift     | A right shift that copies the sign bit (`>>`).                    |
| Unsigned shift   | A right shift that fills with zeros (`>>>`).                      |
| Bitmask DP       | Dynamic programming whose state includes a subset stored as bits. |
| Bitmap index     | A database index with one bit per row for each value.             |
