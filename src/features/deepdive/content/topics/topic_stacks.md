# Stacks: expression evaluation, monotonic stack, min-stack

## In one line

A stack is "last in, first out" (LIFO): you add and remove items only at the top. In interviews, a stack usually holds the work you have started but not finished yet.

## Why interviewers ask this

- Stacks solve nested problems: brackets, expressions, undo history and depth-first search.
- The **monotonic stack** pattern turns many O(n²) "next greater" problems into O(n). Interviewers like it because it is not obvious.
- It shows whether you know the right Java class: `ArrayDeque`, not the old `Stack`.

## The basics

```mermaid
flowchart LR
  A["[ ]"] -->|push 1| B["[1]"] -->|push 2| C["[1, 2]"] -->|push 3| D["[1, 2, 3]"] -->|pop gives 3| E["[1, 2]"]
```

| Operation | What it does                  | Cost |
| --------- | ----------------------------- | ---- |
| `push(x)` | Put `x` on top                | O(1) |
| `pop()`   | Remove and return the top     | O(1) |
| `peek()`  | Return the top, do not remove | O(1) |

In Java, use `Deque<Integer> stack = new ArrayDeque<>()`. The old `java.util.Stack` class extends `Vector`, locks on every call, and is slower.

## Balanced brackets

**Problem:** check that every `(`, `[` and `{` is closed in the right order.

The invariant: the stack holds the open brackets that are not closed yet. Each closing bracket must match the top.

```java
// Valid brackets: O(n) time, O(n) space
boolean isValid(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) {
        switch (c) {
            case '(' -> stack.push(')');   // push the closer we expect
            case '[' -> stack.push(']');
            case '{' -> stack.push('}');
            default -> {
                if (stack.isEmpty() || stack.pop() != c) return false;
            }
        }
    }
    return stack.isEmpty();   // nothing left open
}
```

Pushing the expected closing bracket makes the check one comparison. The `char` comparison here is safe, because `c` is a primitive `char`.

## Expression evaluation

### Postfix (Reverse Polish notation)

In **postfix**, the operator comes after its two values: `3 4 + 2 *` means `(3 + 4) * 2`. A stack evaluates it in one pass.

```java
// Evaluate postfix tokens like ["3", "4", "+", "2", "*"]
int evalRPN(String[] tokens) {
    Deque<Integer> stack = new ArrayDeque<>();
    for (String t : tokens) {
        switch (t) {
            case "+" -> stack.push(stack.pop() + stack.pop());
            case "*" -> stack.push(stack.pop() * stack.pop());
            case "-" -> { int b = stack.pop(), a = stack.pop(); stack.push(a - b); }
            case "/" -> { int b = stack.pop(), a = stack.pop(); stack.push(a / b); }
            default -> stack.push(Integer.parseInt(t));
        }
    }
    return stack.pop();
}
```

For `-` and `/`, order matters. The first pop is the right-hand value.

### Infix with precedence

**Infix** is normal notation, like `3 + 4 * 2`. There are two common ways to evaluate it:

- **Two stacks:** one for numbers and one for operators. Before you push an operator, apply any operators on the stack with higher or equal precedence.
- **Shunting-yard:** first convert infix to postfix, then evaluate the postfix.

For a calculator with only `+`, `-` and brackets, keep a running result and a sign. Push both on a stack when you see `(`, and pop them at `)`.

## Monotonic stack

A **monotonic stack** keeps its items in increasing or decreasing order. When a new item breaks the order, you pop until the order holds again. Each popped item has just found its answer.

**Problem:** for each element, find the next element to its right that is bigger. Use `-1` if there is none.

```java
// Next greater element: O(n) time, O(n) space
int[] nextGreater(int[] nums) {
    int[] result = new int[nums.length];
    Arrays.fill(result, -1);
    Deque<Integer> stack = new ArrayDeque<>();   // indexes; values decrease
    for (int i = 0; i < nums.length; i++) {
        while (!stack.isEmpty() && nums[stack.peek()] < nums[i]) {
            result[stack.pop()] = nums[i];   // nums[i] is its next greater
        }
        stack.push(i);
    }
    return result;   // items left on the stack keep -1
}
```

Trace for `[2, 1, 3]`:

| i   | nums[i] | Action                                     | Stack (indexes) |
| --- | ------- | ------------------------------------------ | --------------- |
| 0   | 2       | Push 0                                     | [0]             |
| 1   | 1       | 1 is smaller than 2, so push 1             | [0, 1]          |
| 2   | 3       | Pop 1 (answer 3), pop 0 (answer 3), push 2 | [2]             |

Result: `[3, 3, -1]`.

**Why it is O(n):** each index is pushed once and popped at most once. The inner `while` loop does at most `n` pops in total.

### The same pattern solves

| Problem                        | Stack order | What a pop means                           |
| ------------------------------ | ----------- | ------------------------------------------ |
| Daily temperatures             | Decreasing  | Days until a warmer day                    |
| Next smaller element           | Increasing  | The current item is its next smaller       |
| Stock span                     | Decreasing  | Count of earlier days with a lower price   |
| Largest rectangle in histogram | Increasing  | The popped bar's widest rectangle is known |
| Trapping rain water            | Decreasing  | Water is trapped above the popped bar      |

Store **indexes**, not values, when you need distances or widths.

## Min-stack

**Problem:** build a stack with `push`, `pop`, `top` and `getMin`, all O(1).

The trick: each entry stores its value and the minimum of the stack at the time it was pushed.

```java
// Min-stack: every entry remembers the minimum below it
class MinStack {
    private record Entry(int val, int min) {}
    private final Deque<Entry> stack = new ArrayDeque<>();

    public void push(int val) {
        int min = stack.isEmpty() ? val : Math.min(val, stack.peek().min());
        stack.push(new Entry(val, min));
    }
    public void pop() { stack.pop(); }
    public int top() { return stack.peek().val(); }
    public int getMin() { return stack.peek().min(); }
}
```

A second stack that only holds minimums also works. Both use O(n) extra space in the worst case.

## Recursion uses a stack

Each recursive call adds a **frame** to the call stack, with its parameters and local variables. Very deep recursion causes `StackOverflowError`.

To avoid that, replace recursion with your own stack:

```java
// Iterative pre-order DFS with an explicit stack
void preorder(TreeNode root) {
    if (root == null) return;
    Deque<TreeNode> stack = new ArrayDeque<>();
    stack.push(root);
    while (!stack.isEmpty()) {
        TreeNode node = stack.pop();
        visit(node);
        if (node.right != null) stack.push(node.right);
        if (node.left != null) stack.push(node.left);   // popped first
    }
}
```

## Queue with two stacks

- Push goes onto the `in` stack.
- To pop, if `out` is empty, move all items from `in` to `out`. This reverses their order. Then pop from `out`.
- Each item moves at most once, so every operation is amortised O(1).

## Common mistakes

- **Using `java.util.Stack`.** Use `ArrayDeque`, which is faster and has no locking.
- **Pushing values when you need indexes.** Widths and distances need indexes.
- **Popping from an empty stack.** Check `isEmpty()` first, especially for bad input like `")("`.
- **Forgetting items left on the stack.** After the loop, they still need a default answer, like `-1`.
- **Wrong operand order for `-` and `/`.** The first pop is the right-hand value.
- **Comparing `Character` or `Integer` objects with `==`.** It compares references. Use primitives or `equals`.

## How to answer in the interview

_Q: Why is a monotonic stack O(n) when it has a nested loop?_
A: Each index is pushed exactly once and popped at most once. So across the whole run, the inner loop does at most `n` pops in total. The total work is O(n), not O(n²). I explain this as amortised cost: one push and one pop per element.

_Q: How do you check balanced brackets?_
A: I scan the string and push the expected closing bracket for each opening one. For a closing bracket, I check that the stack is not empty and that the top matches. At the end, the stack must be empty. This is O(n) time and O(n) space.

_Q: How would you design a stack with O(1) `getMin`?_
A: Each entry stores its value and the minimum at the time of the push. The new minimum is the smaller of the new value and the minimum below it. Then `getMin` just reads the top entry. Popping restores the old minimum automatically, because it is stored in the entry below.

_Q: How do you solve trapping rain water with a stack?_
A: I keep a stack of indexes with decreasing heights. When I see a bar taller than the top, the top is a valley floor, so I pop it. The new top is the left wall, and the current bar is the right wall. The water above that floor is the smaller wall height minus the floor height, times the distance between the walls.

_Q: How do you build a queue from two stacks?_
A: New items go onto an input stack. To remove an item, I first check the output stack, and if it is empty, I move all items from input to output. Moving reverses the order, so the oldest item is on top. Each item moves only once, so each operation is amortised O(1).

_Q: Why should you not use `java.util.Stack`?_
A: It extends `Vector`, so every method is synchronised, which adds locking cost. It also exposes index-based methods that break the stack idea. `ArrayDeque` is faster and is the class the Java docs recommend. I use `push`, `pop` and `peek` on a `Deque`.

## Words to know

| Term                 | Meaning                                                         |
| -------------------- | --------------------------------------------------------------- |
| Stack                | A last in, first out (LIFO) collection.                         |
| Push / pop / peek    | Add to the top / remove from the top / look at the top.         |
| `ArrayDeque`         | Java's fast, array-based stack and queue class.                 |
| Postfix              | Notation where the operator comes after its values.             |
| Infix                | Normal notation, with the operator between its values.          |
| Shunting-yard        | An algorithm that converts infix to postfix.                    |
| Monotonic stack      | A stack that keeps its items in increasing or decreasing order. |
| Min-stack            | A stack that returns its minimum in O(1).                       |
| Call stack           | The stack of frames for active method calls.                    |
| `StackOverflowError` | The Java error when the call stack is too deep.                 |
