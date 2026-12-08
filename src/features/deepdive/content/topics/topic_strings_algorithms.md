# Strings: KMP, Rabin-Karp, Z-Algorithm, Manacher

## In one line

Most string problems use simple tools: counting characters, two pointers and sliding windows. For pattern search, KMP, Rabin-Karp and the Z-algorithm reuse earlier work. They run in O(n + m) instead of O(n × m).

## Why interviewers ask this

- String problems are very common: anagrams, palindromes and "longest substring with a rule".
- Pattern-search algorithms test if you can explain how to avoid repeated work, even if you never code them live.
- Java string details matter in real code: immutability, `StringBuilder`, `equals` and Unicode.

## Everyday string patterns

| Problem shape                             | Tool                                         |
| ----------------------------------------- | -------------------------------------------- |
| Anagram or "same letters" checks          | Count characters in an `int[26]` or a map    |
| Palindrome checks                         | Two pointers from both ends                  |
| Longest or shortest substring with a rule | Sliding window                               |
| Group strings by a shared form            | Map from a key (sorted or counted) to a list |
| Build a string in a loop                  | `StringBuilder`                              |

```java
// Group anagrams: the letter counts make the key
List<List<String>> groupAnagrams(String[] words) {
    Map<String, List<String>> groups = new HashMap<>();
    for (String w : words) {
        int[] count = new int[26];
        for (char c : w.toCharArray()) count[c - 'a']++;
        groups.computeIfAbsent(Arrays.toString(count), k -> new ArrayList<>()).add(w);
    }
    return new ArrayList<>(groups.values());
}
```

Sorting each word also gives a key, but it costs O(k log k) per word instead of O(k).

### Java string facts

- `String` is **immutable**: every change makes a new object. So `s += c` in a loop is O(n²). Use `StringBuilder`.
- Compare text with `equals`, never `==`. `==` compares object references.
- `charAt` returns a 16-bit `char`. Emoji and some other characters need two `char` values, called a **surrogate pair**. For full Unicode, loop over `codePoints()`.

## Pattern search: the naive way

Try every start position in the text, and compare character by character.

```java
// Naive search: O(n × m) in the worst case
int naive(String text, String pat) {
    for (int i = 0; i + pat.length() <= text.length(); i++) {
        int j = 0;
        while (j < pat.length() && text.charAt(i + j) == pat.charAt(j)) j++;
        if (j == pat.length()) return i;
    }
    return -1;
}
```

The waste: after a partial match fails, it starts again one step later. It forgets what it learned about the characters it already compared.

| Algorithm   | Time                                | Good for                                      |
| ----------- | ----------------------------------- | --------------------------------------------- |
| KMP         | O(n + m)                            | One pattern, guaranteed linear time           |
| Rabin-Karp  | O(n + m) on average; O(n × m) worst | Many patterns of one length, duplicate checks |
| Z-algorithm | O(n + m)                            | Prefix questions; easier to derive than KMP   |
| Manacher    | O(n)                                | Longest palindromic substring                 |

`n` is the text length and `m` is the pattern length.

## KMP (Knuth-Morris-Pratt)

KMP first builds an **LPS table** for the pattern. `lps[i]` is the length of the longest **proper prefix** of `pattern[0..i]` that is also a suffix of it. "Proper" means it is not the whole string.

```text
pattern:  A  B  A  B  C
index:    0  1  2  3  4
lps:      0  0  1  2  0
```

`lps[3] = 2` because `ABAB` starts with `AB` and also ends with `AB`.

On a mismatch after `j` matched characters, KMP does not move back in the text. It sets `j = lps[j - 1]`, because those characters are already known to match.

```java
// Build the LPS table in O(m)
int[] buildLps(String p) {
    int[] lps = new int[p.length()];
    for (int i = 1, len = 0; i < p.length(); ) {
        if (p.charAt(i) == p.charAt(len)) lps[i++] = ++len;
        else if (len > 0) len = lps[len - 1];   // try a shorter border
        else lps[i++] = 0;
    }
    return lps;
}
```

```java
// KMP search: the text index i never moves back
int kmp(String text, String p) {
    int[] lps = buildLps(p);
    for (int i = 0, j = 0; i < text.length(); ) {
        if (text.charAt(i) == p.charAt(j)) {
            i++; j++;
            if (j == p.length()) return i - j;   // for all matches: j = lps[j - 1]
        } else if (j > 0) {
            j = lps[j - 1];
        } else {
            i++;
        }
    }
    return -1;
}
```

## Rabin-Karp (rolling hash)

Rabin-Karp compares a **hash** of each text window with the hash of the pattern. A **rolling hash** updates the window's hash in O(1) when it slides by one. It removes the old first character and adds the new one.

```mermaid
flowchart LR
  A["Window 'ABC': hash h1"] -->|"remove A, add D"| B["Window 'BCD': hash h2"]
  B --> C{"h2 equals pattern hash?"}
  C -->|Yes| D["Compare the characters to confirm"]
  C -->|No| E["Slide again"]
```

```java
// Rabin-Karp with a polynomial rolling hash
int rabinKarp(String text, String p) {
    int n = text.length(), m = p.length();
    if (m > n) return -1;
    long B = 256, MOD = 1_000_000_007L, high = 1, hp = 0, ht = 0;
    for (int i = 0; i < m - 1; i++) high = high * B % MOD;   // B^(m-1)
    for (int i = 0; i < m; i++) {
        hp = (hp * B + p.charAt(i)) % MOD;
        ht = (ht * B + text.charAt(i)) % MOD;
    }
    for (int i = 0; ; i++) {
        if (hp == ht && text.regionMatches(i, p, 0, m)) return i;   // confirm: hashes can collide
        if (i + m == n) return -1;
        ht = (ht - text.charAt(i) * high % MOD + MOD) % MOD;        // remove the old first char
        ht = (ht * B + text.charAt(i + m)) % MOD;                   // add the new char
    }
}
```

- Equal hashes do not prove equal strings. Always confirm with a real comparison.
- Many collisions make it O(n × m). A large prime modulus, or two different hashes, makes that very unlikely.
- It is useful for **many patterns of the same length**: put their hashes in a set and slide one window.
- `rsync` uses a rolling checksum in the same spirit to find matching blocks between two files.

## Z-algorithm

`z[i]` is the length of the longest substring starting at `i` that matches the **start** of the string.

```text
s:      a  a  b  a  a  b
index:  0  1  2  3  4  5
z:      -  1  0  3  1  0
```

`z[3] = 3` because `aab` at index 3 matches the first three characters.

To find a pattern, build the Z-array of `pattern + "$" + text`. Any `z[i]` equal to the pattern length is a match. The `$` must not appear in either string, so no match can cross it.

```java
// Z-array in O(n): [l, r) is the rightmost window that matches a prefix
int[] zArray(String s) {
    int n = s.length();
    int[] z = new int[n];
    for (int i = 1, l = 0, r = 0; i < n; i++) {
        if (i < r) z[i] = Math.min(r - i, z[i - l]);   // reuse the mirror value
        while (i + z[i] < n && s.charAt(z[i]) == s.charAt(i + z[i])) z[i]++;
        if (i + z[i] > r) { l = i; r = i + z[i]; }
    }
    return z;
}
```

## Palindromes and Manacher

**Expand around the centre** is the usual interview answer for the longest palindromic substring.

Every palindrome has a centre: one character or the gap between two. Expand from each of the 2n − 1 centres while both ends match. This is O(n²) time and O(1) space.

```java
// Longest palindromic substring: expand around each centre, O(n²)
String longestPalindrome(String s) {
    int bestStart = 0, bestLen = 0;
    for (int c = 0; c < 2 * s.length() - 1; c++) {
        int l = c / 2, r = l + c % 2;   // odd centre, or the gap after l
        while (l >= 0 && r < s.length() && s.charAt(l) == s.charAt(r)) { l--; r++; }
        if (r - l - 1 > bestLen) { bestStart = l + 1; bestLen = r - l - 1; }
    }
    return s.substring(bestStart, bestStart + bestLen);
}
```

**Manacher's algorithm** does it in O(n):

- It puts a separator between all characters, like `a#b#b#a`, so every palindrome has odd length.
- It remembers the palindrome that reaches furthest to the right.
- A new centre inside that palindrome starts with the radius of its **mirror** position, so it does not expand from zero.

You rarely need to code Manacher. Explain the idea, then code expand-around-centre.

## Common mistakes

- **`s += c` in a loop.** It is O(n²) because strings are immutable. Use `StringBuilder`.
- **Comparing strings with `==`.** Use `equals`.
- **Assuming `char` is one character.** Emoji need two `char` values. Use code points for full Unicode.
- **Trusting a hash match in Rabin-Karp.** Confirm with a character comparison.
- **Forgetting even-length palindromes.** Expand from gaps between characters as well as from characters.
- **Sorting each word for anagram keys when counts are enough.** Counting is O(k), sorting is O(k log k).

## How to answer in the interview

_Q: How does KMP avoid going back in the text?_
A: It precomputes, for each prefix of the pattern, the longest proper prefix that is also a suffix. On a mismatch after `j` matched characters, those characters are known, so the pattern can continue from `lps[j - 1]`. The text index only moves forward. That gives O(n + m) time in all cases.

_Q: When would you use Rabin-Karp instead of KMP?_
A: When I search for many patterns of the same length at once. I put all pattern hashes in a set and slide one rolling hash over the text. It is also good for finding repeated substrings, together with binary search on the length. I always confirm hash matches with a real comparison, because hashes can collide.

_Q: How do you find the longest palindromic substring?_
A: I expand around every centre, which means each character and each gap between two characters. For each centre I grow outward while both ends match, and keep the longest. This is O(n²) time and O(1) space, which is usually fine. Manacher's algorithm gets O(n) by reusing mirrored radii, and I can explain it if needed.

_Q: Why is string concatenation in a loop slow in Java?_
A: `String` is immutable, so each `+=` creates a new string and copies all the old characters. Over n steps that copies about n²/2 characters in total. `StringBuilder` keeps a growable buffer, so appending is amortised O(1). The compiler optimises simple one-line concatenation, but not a loop like this.

_Q: How do you check if two strings are anagrams?_
A: I check that the lengths match, then count letters in an `int[26]`. I add one for each letter of the first string and subtract one for each letter of the second. If every count ends at zero, they are anagrams. That is O(n) time and O(1) extra space; for full Unicode I use a map instead.

_Q: Where are these algorithms used in real systems?_
A: Text search tools use fast pattern matching, often variants of Boyer-Moore, which skips ahead using the pattern's last characters. Aho-Corasick extends the KMP idea to many patterns at once, and intrusion-detection systems use it. `rsync` uses a rolling checksum to find matching blocks. Rolling hashes also help find duplicate chunks for deduplication.

## Words to know

| Term                 | Meaning                                                           |
| -------------------- | ----------------------------------------------------------------- |
| Immutable            | Cannot be changed after creation.                                 |
| `StringBuilder`      | A Java class for building strings efficiently.                    |
| Surrogate pair       | Two `char` values that together encode one Unicode character.     |
| LPS table            | For each prefix, the longest proper prefix that is also a suffix. |
| KMP                  | A linear-time pattern search that never moves back in the text.   |
| Rolling hash         | A hash that updates in O(1) when a window slides.                 |
| Hash collision       | Two different strings with the same hash.                         |
| Z-array              | For each index, the length of the match with the string's start.  |
| Palindrome           | A string that reads the same forwards and backwards.              |
| Manacher's algorithm | An O(n) method for the longest palindromic substring.             |
