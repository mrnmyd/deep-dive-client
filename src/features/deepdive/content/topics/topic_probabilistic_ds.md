# Probabilistic data structures: Bloom filter, Count-Min sketch, HyperLogLog, MinHash, LSH

## In one line

Probabilistic data structures give answers that are almost right, with a known error. They need a tiny fraction of the memory of an exact answer.

## Why interviewers ask this

- In system design, "count unique users" or "have we seen this URL?" at large scale often needs one of these.
- They test if you can trade a little accuracy for a lot of memory and speed, and explain when that is safe.
- Real systems use them: Bloom filters in Cassandra and RocksDB, HyperLogLog in Redis.

## Which one for which question

| Question                              | Exact way, and its cost          | Probabilistic way                                               |
| ------------------------------------- | -------------------------------- | --------------------------------------------------------------- |
| Is this item in the set?              | Hash set: grows with every item  | **Bloom filter**: about 10 bits per item for 1% false positives |
| How many distinct items have we seen? | Hash set of all items: gigabytes | **HyperLogLog**: about 12 KB, under 1% error                    |
| How often has this item appeared?     | Hash map of counters             | **Count-Min sketch**: fixed size, may overcount                 |
| Which sets are similar to this one?   | Compare every pair: O(n²)        | **MinHash + LSH**: find likely pairs only                       |

The common idea: **hash** each item, and keep a small summary of the hashes instead of the items.

## Bloom filter

A **Bloom filter** answers "is this item in the set?" with one of two answers:

- **"Definitely not."** This is always correct.
- **"Probably yes."** This is wrong a small, chosen share of the time. That error is a **false positive**.

It never gives a **false negative**: it never says "no" for an item that was added.

```mermaid
flowchart LR
  A["add('apple')"] --> H["k hash functions"]
  H --> B["Set bits 17, 42 and 88"]
  Q["contains('pear')"] --> H2["Same k hash functions"]
  H2 --> C{"Are all k bits set?"}
  C -->|No| N["Definitely not in the set"]
  C -->|Yes| Y["Probably in the set"]
```

```java
// Bloom filter with k hashes made from two base hashes (double hashing)
class BloomFilter {
    private final BitSet bits;
    private final int m, k;   // m bits, k hash functions

    BloomFilter(int m, int k) { this.m = m; this.k = k; this.bits = new BitSet(m); }

    void add(String item) {
        for (int i = 0; i < k; i++) bits.set(index(item, i));
    }

    boolean mightContain(String item) {
        for (int i = 0; i < k; i++) if (!bits.get(index(item, i))) return false;
        return true;   // probably; confirm with the real store if it matters
    }

    private int index(String item, int i) {
        int h1 = item.hashCode(), h2 = Integer.reverse(h1) * 0x9E3779B9;   // two base hashes
        return Math.floorMod(h1 + i * h2, m);
    }
}
```

In production, use a library like Guava's `BloomFilter`, which uses a stronger hash function.

### Sizing

| False positive rate | Bits per item | Hash functions |
| ------------------- | ------------- | -------------- |
| 10%                 | about 4.8     | 3              |
| 1%                  | about 9.6     | 7              |
| 0.1%                | about 14.4    | 10             |

For 1 million items at 1%, that is about 9.6 million bits, or about 1.2 MB. A `HashSet` of 1 million URLs would need many tens of MB.

### Where they are used

- **LSM-tree databases** like Cassandra, RocksDB and HBase keep a Bloom filter per data file. A "definitely not" skips a disk read.
- **Web crawlers** check "have I seen this URL?" before fetching.
- **Caches** can skip a lookup for keys that were never stored.

### Limits

- You cannot remove an item. Clearing its bits could clear bits that other items share. A **counting Bloom filter** stores small counters instead of bits, and supports removal at several times the memory.
- The false positive rate rises as you add more items than planned. Size it for the expected count, and rebuild when it grows.

## Count-Min sketch

A **Count-Min sketch** estimates how often each item appeared in a stream, in fixed memory.

- It is a small grid of counters with `d` rows and `w` columns, and one hash function per row.
- **Add:** in each row, hash the item to a column and add one to that counter.
- **Query:** read the item's counter in every row, and return the **smallest** one.

```mermaid
flowchart LR
  X["add('user42')"] --> R1["Row 1: counter[5] + 1"]
  X --> R2["Row 2: counter[12] + 1"]
  X --> R3["Row 3: counter[8] + 1"]
  Q["count('user42')"] --> M["min of the three counters"]
```

- Other items can land in the same counters, so the estimate can be **too high**. It is never too low.
- Taking the minimum picks the row with the fewest collisions.
- More columns lower the error. More rows lower the chance of a bad estimate.

**Uses:** finding heavy hitters, like the IPs that send the most requests, and top-k items in a stream. For top-k, keep a small min-heap of candidates next to the sketch.

## HyperLogLog

**HyperLogLog** (HLL) estimates the number of **distinct** items, also called the **cardinality**, in a fixed, small amount of memory.

The intuition:

- Hash each item to a random-looking bit string.
- A hash that starts with 10 zeros happens about once in 2¹⁰ items. So if you have seen one, you have probably seen about 1,000 distinct items.
- One such measurement is very noisy. HLL splits hashes into many **buckets** by their first bits. It keeps the longest run of zeros per bucket, and combines the buckets with a harmonic mean.

| Buckets      | Memory      | Typical error |
| ------------ | ----------- | ------------- |
| 2¹⁴ = 16,384 | about 12 KB | about 0.8%    |

The error is about 1.04 divided by the square root of the bucket count. It stays the same whether you count a thousand items or a billion.

**Duplicates do not change the result.** The same item always gives the same hash, so it is counted once.

**Merging:** two HLLs with the same settings merge by taking the maximum of each bucket. So you can count per hour and combine the hours into a day.

### HyperLogLog in Redis

```bash
# Count distinct visitors per day, then combine into a week
PFADD visitors:2026-12-07 user:1 user:2 user:3
PFADD visitors:2026-12-08 user:2 user:4
PFCOUNT visitors:2026-12-08
PFMERGE visitors:week visitors:2026-12-07 visitors:2026-12-08
PFCOUNT visitors:week
```

Each Redis HLL uses at most about 12 KB. Many analytics databases also offer approximate distinct counts based on HLL, like `APPROX_COUNT_DISTINCT`.

HLL cannot list the items, and it cannot remove one.

## MinHash

**MinHash** estimates how similar two sets are, without comparing them item by item.

- **Jaccard similarity** is the size of the intersection divided by the size of the union. For example, `{a, b, c}` and `{b, c, d}` share 2 of 4 items, so the similarity is 0.5.
- MinHash applies a hash function to every item of a set and keeps the **smallest** hash value.
- The chance that two sets have the same minimum equals their Jaccard similarity.
- With 100 different hash functions, each set gets a **signature** of 100 numbers. The share of positions that match estimates the similarity.

To compare documents, first turn each one into a set of **shingles**: overlapping groups of a few words. Similar documents share many shingles.

## Locality-sensitive hashing (LSH)

MinHash makes each comparison cheap, but comparing every pair of a million documents is still far too many comparisons. **LSH** finds likely pairs without checking all of them.

```mermaid
flowchart LR
  D["Document"] --> S["Shingles"]
  S --> M["MinHash signature (100 numbers)"]
  M --> B["Split into 20 bands of 5 numbers"]
  B --> H["Hash each band into a bucket"]
  H --> C["Same bucket in any band: candidate pair"]
  C --> V["Check candidates with full similarity"]
```

- Similar documents probably match in at least one whole band, so they land in a shared bucket.
- Very different documents almost never match a whole band.
- The number of bands and band size set the similarity threshold where pairs start to be found.

Uses include near-duplicate web pages, plagiarism checks and "similar items" features. For dense vectors, like text embeddings, vector databases use related approximate nearest-neighbour indexes, like HNSW.

## Skip lists

A **skip list** is a sorted linked list with extra "express" levels. Each node gets a random height, which gives O(log n) expected search, insert and delete.

- Redis sorted sets use a skip list.
- LevelDB and RocksDB use one for the in-memory table, called the **memtable**, before data is written to disk.
- It is simpler than a balanced tree, and easier to make work well with many threads.

## When not to use them

- **When every answer must be exact,** like account balances or access checks. A Bloom filter "yes" must be confirmed with the real data store.
- **When the data is small.** A `HashSet` with a few thousand items is simpler and exact.
- **When you need to list the items.** These structures only answer questions about them.

## Common mistakes

- **Treating a Bloom filter "yes" as certain.** It means "maybe". Check the real store.
- **Sizing a Bloom filter for today's data.** Too many items raise the false positive rate. Plan for growth.
- **Adding HLL counts together.** Two days of distinct users are not the sum of each day. Merge the HLLs instead.
- **Removing items from a plain Bloom filter.** It is not supported; use a counting Bloom filter.
- **Ignoring Count-Min overcounting.** Small counts can be mostly noise from collisions. Use it for heavy hitters, not rare items.
- **Using weak or related hash functions.** Poor hashes increase collisions and error.

## How to answer in the interview

_Q: When would you use a Bloom filter?_
A: When I need a fast, memory-cheap "have I seen this?" check, and an occasional false "yes" is acceptable. A "no" is always correct, so I can skip expensive work, like a disk read or a database lookup. A "yes" means I still check the real store. LSM-tree databases like Cassandra and RocksDB use Bloom filters per file for this reason.

_Q: How does HyperLogLog count distinct items in 12 KB?_
A: It hashes each item and looks at the number of leading zeros in the hash. Long runs of zeros are rare, so the longest run seen hints at how many distinct items there were. HLL splits hashes into thousands of buckets, keeps the longest run per bucket, and combines them with a harmonic mean. With 16,384 buckets, the error is under 1% at any scale.

_Q: How would you count daily, weekly and monthly active users?_
A: I keep one HyperLogLog per day, for example with Redis `PFADD`. For a week or a month, I merge the daily HLLs with `PFMERGE` and call `PFCOUNT`. Merging takes the maximum of each bucket, so users seen on several days count once. Adding the daily counts would be wrong, because it counts repeat users many times.

_Q: How is a Count-Min sketch different from a Bloom filter?_
A: A Bloom filter answers membership with bits: is the item there or not. A Count-Min sketch keeps counters and answers how often an item appeared. Bloom filters can give false positives, and Count-Min sketches can overcount, both because of hash collisions. Neither one can list the items it has seen.

_Q: How would you find the top 10 IP addresses in a huge request stream?_
A: I add each IP to a Count-Min sketch and read its estimated count. I keep a min-heap of the 10 IPs with the highest estimates. If a new estimate beats the heap's smallest, I replace that entry. The memory is fixed: the sketch plus 10 entries, no matter how many IPs exist.

_Q: How do you find near-duplicate documents among millions?_
A: I turn each document into a set of shingles and compute a MinHash signature, which estimates Jaccard similarity. Then I use LSH: I split each signature into bands and hash each band to a bucket. Documents that share a bucket in any band become candidate pairs, and I check only those. This avoids comparing every pair.

## Words to know

| Term                  | Meaning                                                       |
| --------------------- | ------------------------------------------------------------- |
| False positive        | Saying "yes" when the true answer is "no".                    |
| False negative        | Saying "no" when the true answer is "yes".                    |
| Bloom filter          | A bit array that answers "definitely not" or "probably yes".  |
| Counting Bloom filter | A Bloom filter with small counters, so items can be removed.  |
| Count-Min sketch      | A grid of counters that estimates how often items appear.     |
| Heavy hitter          | An item that appears very often in a stream.                  |
| Cardinality           | The number of distinct items.                                 |
| HyperLogLog           | A small structure that estimates cardinality.                 |
| Jaccard similarity    | Shared items divided by all items of two sets.                |
| MinHash               | A signature whose matches estimate Jaccard similarity.        |
| Shingle               | A short overlapping group of words or characters.             |
| LSH                   | Hashing that puts similar items in the same bucket.           |
| Skip list             | A sorted list with random express levels for O(log n) search. |
