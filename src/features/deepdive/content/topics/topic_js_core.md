# JavaScript core: types, scope, closures, this, prototypes, modules

## In one line

These are the basic rules of the JavaScript language: values, scope, closures, `this`, prototypes and modules. React, Node and every framework are built on them.

## Why interviewers ask this

- Many frontend bugs come from the language, not the framework. Examples are a stale closure, a lost `this`, or a shared object that changes by accident.
- Interviewers use short code snippets ("what does this print?") to check that you really understand the rules.
- With 4–6 years of experience, you are expected to explain **why** the code behaves that way, not just guess the output.

## Types and values

JavaScript has 7 **primitive** types and one object type.

| Type        | Example               | Note                                      |
| ----------- | --------------------- | ----------------------------------------- |
| `string`    | `'hello'`             | Text. Strings cannot be changed in place. |
| `number`    | `42`, `3.14`, `NaN`   | All numbers are 64-bit floating point.    |
| `bigint`    | `9007199254740993n`   | Whole numbers of any size.                |
| `boolean`   | `true`, `false`       |                                           |
| `undefined` | `undefined`           | A variable with no value yet.             |
| `null`      | `null`                | "No value", set on purpose.               |
| `symbol`    | `Symbol('id')`        | A unique key for object properties.       |
| `object`    | `{}`, `[]`, functions | Everything that is not a primitive.       |

`typeof null` returns `'object'`. This is an old bug in the language, and it was never fixed.

### Values and references

- A primitive is copied by **value**. Changing the copy does not change the original.
- An object variable holds a **reference**, which is like an address. Copying the variable copies the address, not the object.

```js
// Two variables, one object: a change through b is visible through a
const a = { count: 1 }
const b = a
b.count = 2
console.log(a.count) // 2
```

### Equality

| Check       | What it does                                    | Example                         |
| ----------- | ----------------------------------------------- | ------------------------------- |
| `===`       | Same type and same value. No conversion.        | `1 === '1'` is `false`          |
| `==`        | Converts types first, then compares.            | `1 == '1'` is `true`            |
| `Object.is` | Like `===`, but handles `NaN` and `-0` exactly. | `Object.is(NaN, NaN)` is `true` |

- Use `===` by default. The conversion rules of `==` are hard to remember.
- One common exception: `value == null` is `true` for both `null` and `undefined`.
- Objects are equal only if they are the **same** object. `{} === {}` is `false`.

### Truthy and falsy

These values are **falsy**: `false`, `0`, `-0`, `0n`, `''`, `null`, `undefined` and `NaN`. Every other value is truthy, including `[]` and `{}`.

- `a || b` returns `b` when `a` is any falsy value.
- `a ?? b` returns `b` only when `a` is `null` or `undefined`.
- So use `??` for defaults when `0` or `''` are valid values: `const limit = input ?? 10`.

## Scope and hoisting

**Scope** is the part of the code where a variable can be used.

| Keyword | Scope                 | Can you reassign it? | Before the declaration line  |
| ------- | --------------------- | -------------------- | ---------------------------- |
| `var`   | The whole function    | Yes                  | Exists, value is `undefined` |
| `let`   | The block (`{ ... }`) | Yes                  | Error: temporal dead zone    |
| `const` | The block (`{ ... }`) | No                   | Error: temporal dead zone    |

- **Hoisting** means the engine registers declarations before it runs the code. So a `var` exists from the start of its function.
- `let` and `const` are hoisted too, but you cannot touch them before their line. This gap is the **temporal dead zone (TDZ)**.
- Function declarations are hoisted completely, so you can call them before the line where you write them.
- `const` stops you from reassigning the variable. It does not freeze the object inside it.

Use `const` by default, `let` when the value must change, and never `var` in new code.

## Closures

A **closure** is a function together with the variables from the place where it was created. The function keeps access to those variables, even after the outer function has returned.

```js
// The inner function keeps its own private `count`
function makeCounter() {
  let count = 0
  return () => ++count
}
const next = makeCounter()
next() // 1
next() // 2
```

```mermaid
flowchart LR
  Outer["makeCounter() runs"] --> Var["creates count = 0"]
  Var --> Inner["returns the inner function"]
  Inner --> Keep["inner function keeps a link to count"]
  Keep --> Calls["each next() call updates the same count"]
```

### Where closures are used

- **Private state**, like the counter above. Code outside cannot change `count` directly.
- **Callbacks and event handlers**, which run later but still need data from now.
- **Helpers** like `debounce` and `memoize`, which store a timer or a cache between calls.
- **React hooks.** Each render creates new closures over that render's props and state.

### The loop trap

```js
// var has one shared i, so all callbacks print 3; let creates a new i per loop
for (var i = 0; i < 3; i++) setTimeout(() => console.log(i)) // 3 3 3
for (let j = 0; j < 3; j++) setTimeout(() => console.log(j)) // 0 1 2
```

### Stale closures

A closure sees the variables from the time it was created. If the value changes later, an old closure may still use the old value.

In React this is called a **stale closure**. It is a common bug in `useEffect` and timers (see the React hooks topic).

## How `this` works

`this` is decided by **how a function is called**, not where it is written. Arrow functions are the exception.

```mermaid
flowchart TD
  Start["A normal function is called"] --> New{"Called with new?"}
  New -- yes --> R1["this = the new object"]
  New -- no --> Explicit{"Called with call, apply or bind?"}
  Explicit -- yes --> R2["this = the object you passed"]
  Explicit -- no --> Method{"Called as obj.method()?"}
  Method -- yes --> R3["this = obj"]
  Method -- no --> R4["this = undefined in strict mode"]
```

- **Arrow functions** do not have their own `this`. They use the `this` of the code around them.
- Modules and classes always run in **strict mode**. So a plain function call gives `this = undefined`, not the global object.

### Losing `this`

```js
// Taking a method off its object drops `this`
class Timer {
  seconds = 0
  tick() {
    this.seconds++
  }
}
const t = new Timer()
const tick = t.tick
tick() // TypeError: this is undefined
setTimeout(() => t.tick(), 1000) // fix 1: call it as a method
setTimeout(t.tick.bind(t), 1000) // fix 2: bind it to t
```

- The same thing happens when you pass `t.tick` as a callback. The caller decides `this`, so it is not `t`.
- In a React `onClick={t.tick}`, `this` is `undefined`. In a browser `setTimeout(t.tick)`, `this` is `window`, so the method silently changes the wrong object.

## Prototypes and classes

Every object has a hidden link to another object, called its **prototype**.

Sometimes you read a property that the object does not have. Then JavaScript looks at the prototype, then at the prototype's prototype, and so on. This is the **prototype chain**.

```mermaid
flowchart LR
  rex["rex (the object)"] --> DogP["Dog.prototype: bark()"]
  DogP --> AnimalP["Animal.prototype: eat()"]
  AnimalP --> ObjP["Object.prototype: toString()"]
  ObjP --> Null["null (end of chain)"]
```

- Methods live once on the prototype. All instances share them, so they do not use extra memory per object.
- `class` syntax is built on prototypes. It is clearer to read, but the mechanism is the same.
- Fields that start with `#` are truly **private**. Code outside the class cannot read them.

```js
// class syntax, inheritance and a private field
class Animal {
  #energy = 10
  eat() {
    this.#energy++
  }
  get energy() {
    return this.#energy
  }
}
class Dog extends Animal {
  bark() {
    return 'Woof'
  }
}
const rex = new Dog()
rex.eat()
console.log(rex.energy, Object.getPrototypeOf(rex) === Dog.prototype) // 11 true
```

## Modules

A **module** is a file with its own scope. It shares code only through `export` and `import`.

| Feature           | ES modules (`import` / `export`)    | CommonJS (`require` / `module.exports`) |
| ----------------- | ----------------------------------- | --------------------------------------- |
| Where             | Browsers, modern Node, all bundlers | Older Node code                         |
| Imports are       | Static: known before the code runs  | Dynamic: a normal function call         |
| Tree-shaking      | Yes                                 | Mostly no                               |
| Top-level `await` | Yes                                 | No                                      |
| Strict mode       | Always                              | Only if you ask for it                  |

- **Tree-shaking** means the bundler removes exports that nobody imports. It works because ES module imports are static.
- `import()` with brackets loads a module **at runtime** and returns a promise. Bundlers use it for **code splitting**.
- ES modules give **live bindings**: if the exporting module changes a value, importers see the new value.
- Recent Node versions (22 and later) can `require()` most ES modules. Still, write new code as ES modules.

## Copying and changing data safely

| Tool                     | Depth   | Note                                                    |
| ------------------------ | ------- | ------------------------------------------------------- |
| `{ ...obj }`, `[...arr]` | Shallow | Nested objects are still shared.                        |
| `structuredClone(obj)`   | Deep    | Handles `Date`, `Map`, `Set` and cycles. Not functions. |
| `Object.freeze(obj)`     | Shallow | Blocks changes to the top level only.                   |

- Since ES2023, arrays have **non-mutating** methods: `toSorted()`, `toReversed()`, `toSpliced()` and `with()`. They return a new array and leave the original as it is.
- This matters in React, which detects changes by comparing references.

## Newer features worth knowing

| Version | Features you may be asked about                                                        |
| ------- | -------------------------------------------------------------------------------------- |
| ES2022  | Private class fields (`#x`), `at()`, `Object.hasOwn()`, top-level `await`              |
| ES2023  | `toSorted()`, `toReversed()`, `with()`, `findLast()`                                   |
| ES2024  | `Object.groupBy()`, `Map.groupBy()`, `Promise.withResolvers()`                         |
| ES2025  | Set methods (`union`, `intersection`, `difference`), iterator helpers, `Promise.try()` |

## Common mistakes

- **Using `||` for defaults when `0` or `''` are valid.** `0 || 10` gives `10`. Use `??`.
- **Thinking `const` makes an object read-only.** It only blocks reassignment of the variable.
- **Passing a class method as a callback.** The method loses `this`. Use an arrow function or `bind`.
- **Changing a shared object by accident.** A shallow copy still shares nested objects.
- **Using `var` in loops with callbacks.** All callbacks share one variable. Use `let`.
- **Comparing objects with `===` to check their content.** It compares references, not values.
- **Arrow functions as object methods that need `this`.** The arrow takes `this` from outside the object.

## How to answer in the interview

_Q: What is a closure, and where do you use one?_
A: A closure is a function that keeps access to the variables from the place where it was created. It keeps them even after the outer function has returned. I use closures for private state, for event handlers that need data later, and in helpers like `debounce`. React hooks also depend on closures, so I watch for stale values in effects and timers.

_Q: What is the difference between `var`, `let` and `const`?_
A: `var` is scoped to the whole function, and it is `undefined` before its line. `let` and `const` are scoped to the block, and using them before their line throws an error. `const` also blocks reassignment, but the object inside can still change. In new code I use `const` by default, `let` when the value must change, and never `var`.

_Q: How is `this` decided in JavaScript?_
A: For a normal function, `this` depends on how you call it, not where you write it. With `new` it is the new object, with `call` or `bind` it is the object you pass, and with `obj.method()` it is `obj`. A plain call gives `undefined` in strict mode. Arrow functions are different, because they take `this` from the surrounding code.

_Q: Explain the prototype chain._
A: Every object has a hidden link to a prototype object. When a property is missing on the object, JavaScript looks it up on the prototype, then further up the chain, until it reaches `null`. Methods live once on the prototype, so all instances share them. The `class` keyword is built on this same mechanism, so it is mostly clearer syntax.

_Q: What is the difference between `==` and `===`?_
A: `===` compares type and value without any conversion. `==` converts the types first, so `1 == '1'` is `true`. I use `===` everywhere, because the conversion rules of `==` cause surprising bugs. The one place I accept `==` is `value == null`, which checks for both `null` and `undefined`.

_Q: Why do ES modules allow tree-shaking but CommonJS mostly does not?_
A: ES module imports and exports are static, so the bundler knows them before the code runs. It can see which exports nobody uses and remove them from the bundle. `require` is a normal function call, so the bundler cannot be sure what is used. That is why I write ES modules and import only the functions I need.

_Q: How do you copy an object safely?_
A: First I decide if I need a shallow or a deep copy. Spread syntax makes a shallow copy, so nested objects are still shared. For a deep copy I use `structuredClone`, which also handles `Date`, `Map` and cycles. In React state I usually build a new object with spread at each level I change, because React compares references.

## Words to know

| Term               | Meaning                                                                  |
| ------------------ | ------------------------------------------------------------------------ |
| Primitive          | A simple value like a string or number. Copied by value.                 |
| Reference          | The address of an object. Copying it does not copy the object.           |
| Scope              | The part of the code where a variable can be used.                       |
| Hoisting           | The engine registers declarations before it runs the code.               |
| Temporal dead zone | The time before a `let` or `const` line, when using the variable throws. |
| Closure            | A function plus the variables from where it was created.                 |
| Stale closure      | A closure that still uses an old value.                                  |
| Prototype          | The object another object falls back to when a property is missing.      |
| Prototype chain    | The list of prototypes JavaScript checks, one after another.             |
| Strict mode        | A safer mode of JavaScript. Modules and classes always use it.           |
| Module             | A file with its own scope that shares code with `import` and `export`.   |
| Tree-shaking       | Removing unused exports from the final bundle.                           |
| Code splitting     | Loading parts of the app only when they are needed, with `import()`.     |
| Shallow copy       | A copy of the top level only. Nested objects are still shared.           |
