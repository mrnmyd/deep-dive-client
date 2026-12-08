# Hooks: effects, refs, reducer, context, memoization

## In one line

Hooks are functions like `useState` and `useEffect` that give a function component state, side effects and shared logic. Since React 19, the React Compiler also handles most memoization for you.

## Why interviewers ask this

- Almost every React bug in production touches a hook: a missing cleanup, a stale value in an effect, or an effect that runs in a loop.
- Interviewers check that you know **when** each hook runs, not only what it does.
- With React 19 and the React Compiler, they also want to see that your knowledge is current, for example when you still need `useMemo`.

## The rules of hooks

```mermaid
flowchart LR
  R1["Render 1"] --> A1["useState: slot 0"] --> B1["useState: slot 1"] --> C1["useEffect: slot 2"]
  R2["Render 2"] --> A2["useState: slot 0"] --> B2["useState: slot 1"] --> C2["useEffect: slot 2"]
```

- React does not know your hooks by name. It knows them by **call order**. It stores one slot per hook call, in a list.
- If a hook is skipped on one render, every hook after it reads the wrong slot.

So there are two rules:

1. Call hooks only at the **top level** of a component or a custom hook. Never inside `if`, loops or after an early `return`.
2. Call hooks only from React components or from other hooks.

`eslint-plugin-react-hooks` checks these rules. Its recommended setup now also includes the React Compiler's checks, so always turn it on.

The one exception is **`use()`**, new in React 19. It reads a promise or a context, and you may call it inside an `if`.

## useState

```jsx
// Use an update function when the new value depends on the old one
const [count, setCount] = useState(0)

function addTwoWrong() {
  setCount(count + 1) // both calls see the same old count
  setCount(count + 1) // result: +1, not +2
}

function addTwoRight() {
  setCount((c) => c + 1) // each call gets the latest value
  setCount((c) => c + 1) // result: +2
}
```

- A state update does not change the variable right away. It asks React for a new render.
- React **batches** updates: several `setState` calls in one event cause only one render.
- Pass a function for an expensive first value: `useState(() => readSavedFilters())`. Then it runs only on the first render.

## useEffect

`useEffect` keeps your component **in sync with something outside React**, like a browser API, a timer or a WebSocket.

```mermaid
flowchart LR
  Render["Render"] --> Commit["React updates the DOM"]
  Commit --> Paint["Browser paints"]
  Paint --> Effect["Effect runs"]
  Effect --> Change["Dependencies change"]
  Change --> Cleanup["Old cleanup runs"]
  Cleanup --> Effect2["New effect runs"]
```

```jsx
// Subscribe on mount, unsubscribe on unmount or when roomId changes
useEffect(() => {
  const connection = createConnection(roomId)
  connection.connect()
  return () => connection.disconnect()
}, [roomId])
```

- The effect runs **after** the browser paints, so it does not slow down the first view.
- The **cleanup** function runs before the next effect and when the component unmounts.
- In development, Strict Mode runs every effect twice on mount (mount, cleanup, mount). This finds effects that are missing a cleanup.

### You might not need an effect

Many effects are not needed. They add an extra render and make the code harder to follow.

| Instead of an effect that…             | Do this                                                   |
| -------------------------------------- | --------------------------------------------------------- |
| Calculates a value from props or state | Calculate it during render                                |
| Resets state when a prop changes       | Give the component a `key`, so React creates it fresh     |
| Reacts to a button click               | Put the code in the click handler                         |
| Fetches data for the screen            | Use a data library (TanStack Query) or a framework loader |

### useLayoutEffect

- It has the same shape as `useEffect`, but it runs **before** the browser paints.
- Use it only when you must measure the DOM and change it before the user sees the frame, for example to place a tooltip.
- It blocks painting, so `useEffect` is the default.

## useEffectEvent: read the latest value without re-running

Sometimes an effect needs the **latest** value of a prop, but should not re-run when that prop changes. `useEffectEvent` is stable since React 19.2 and solves this.

```jsx
// The effect reconnects only when roomId changes, but always logs the current theme
const onConnected = useEffectEvent(() => {
  showNotification('Connected!', theme)
})

useEffect(() => {
  const connection = createConnection(roomId)
  connection.on('connected', () => onConnected())
  connection.connect()
  return () => connection.disconnect()
}, [roomId]) // theme is not a dependency
```

- Call the effect event only from inside effects. Do not pass it to other components.
- Before this hook, people kept the latest value in a ref. That still works, but `useEffectEvent` is clearer.

## useRef

`useRef` gives you a box (`ref.current`) that keeps its value between renders. Changing it does **not** cause a render.

Use a ref for:

- A DOM element, for example to focus an input.
- A timer id from `setTimeout` or `setInterval`.
- Any value that does not affect what is shown on screen.

Do not show `ref.current` in the UI. React does not know when it changes, so the screen will not update.

### Refs in React 19

- **`ref` is a normal prop** for function components. You no longer need `forwardRef`.
- A **ref callback can return a cleanup function**. React calls it when the element is removed.

```jsx
// React 19: ref is a plain prop, and the ref callback can clean up
function TextInput({ ref, ...props }) {
  return <input ref={ref} {...props} />
}

function Measured({ onResize }) {
  return (
    <div
      ref={(node) => {
        const observer = new ResizeObserver(onResize)
        observer.observe(node)
        return () => observer.disconnect()
      }}
    />
  )
}
```

## useReducer

When state has many fields that change together, a **reducer** keeps all the update rules in one place. A reducer is a pure function: `(state, action) => newState`.

```tsx
// All state changes for a request in one pure function
type State = { status: 'idle' | 'loading' | 'error'; items: Item[] }
type Action = { type: 'started' } | { type: 'succeeded'; items: Item[] } | { type: 'failed' }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'started':
      return { ...state, status: 'loading' }
    case 'succeeded':
      return { status: 'idle', items: action.items }
    case 'failed':
      return { ...state, status: 'error' }
  }
}
```

- A reducer is easy to unit test, because it is just inputs and outputs.
- TypeScript checks that every action type is handled.

## useContext

**Context** passes a value to any component below it, without passing props through every level. This problem is called **prop drilling**.

```tsx
// React 19: render the context itself as the provider
const ThemeContext = createContext<'light' | 'dark'>('light')

function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('dark')
  return (
    <ThemeContext value={theme}>
      <Toolbar />
    </ThemeContext>
  )
}

function Toolbar() {
  const theme = useContext(ThemeContext) // or use(ThemeContext), which works inside if
  return <div className={theme}>...</div>
}
```

### The cost of context

- Every component that reads a context **re-renders** when the context value changes.
- If you pass a new object each render, like `value={{ user, setUser }}`, every reader re-renders every time.

How to keep it cheap:

- **Split contexts** by how often they change, for example `UserContext` and `ThemeContext`.
- Keep the value stable. Without the React Compiler, wrap it in `useMemo`.
- For values that change often, use a store like Zustand. It lets each component subscribe to only the part it needs.

## Memoization and the React Compiler

**Memoization** means caching a result, so React can skip work when the inputs did not change.

| Tool          | Caches             | Classic use                                    |
| ------------- | ------------------ | ---------------------------------------------- |
| `useMemo`     | A calculated value | An expensive calculation, or a stable object   |
| `useCallback` | A function         | A callback passed to a child wrapped in `memo` |
| `memo`        | A whole component  | Skip a re-render when the props did not change |

### What changed with the React Compiler

- The **React Compiler** (stable since version 1.0, in October 2025) runs at build time. It adds memoization to components and hooks automatically.
- With the compiler on, you rarely write `useMemo`, `useCallback` or `memo` by hand.
- It only works on code that follows the **Rules of React**: pure renders, no changing props or state directly, and the rules of hooks.
- Manual memoization is still useful without the compiler, and as an escape hatch. An example is a value used as an effect dependency, where you need exact control.

Memoization has a cost too: memory and a dependency check on every render. Without the compiler, add it only where the React DevTools Profiler shows a real problem.

## Custom hooks

A **custom hook** is a function whose name starts with `use` and that calls other hooks. It shares **logic**, not state.

```tsx
// Each component that calls this hook gets its own debounced value
function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(id)
  }, [value, delayMs])
  return debounced
}
```

## Common mistakes

- **Forgetting the cleanup.** Listeners, timers and sockets keep running after unmount. This leaks memory.
- **Stale closures.** An effect or a timer uses an old value, because the value is missing from the dependency array. Follow the lint rule, or use `useEffectEvent`.
- **Copying props into state with an effect.** Calculate the value during render instead.
- **Setting state in an effect that changes its own dependency.** This creates an endless render loop.
- **Keeping UI data in a ref.** The screen will not update. Use state.
- **Wrapping everything in `useMemo` and `useCallback`.** It adds overhead and noise. Let the compiler do it, or measure first.
- **A new object as a context value on every render.** Every reader re-renders.

## How to answer in the interview

_Q: Why must hooks always be called in the same order?_
A: React does not know hooks by name, it knows them by their call order. It keeps one slot for each hook call and matches them on every render. If one call is skipped, for example inside an `if`, every hook after it reads the wrong slot. The lint plugin catches this, and the only exception is `use()`, which can be called in a condition.

_Q: When does `useEffect` run, and when does the cleanup run?_
A: The effect runs after React updates the DOM and the browser paints. When a dependency changes, React first runs the old cleanup and then the new effect. On unmount, only the cleanup runs. In development, Strict Mode runs the effect twice on mount, which helps me find effects without a cleanup.

_Q: When do you not need an effect?_
A: I do not need an effect when I can calculate the value from props or state during render. I also do not use one to react to a click, because that code belongs in the event handler. To reset state when a prop changes, I use a `key`. I use effects only to sync with something outside React, like a subscription or a browser API.

_Q: What is a stale closure, and how do you fix it?_
A: A stale closure is a function that still sees an old value from an earlier render. It happens when an effect or a timer uses a value that is not in its dependency array. The first fix is to add the value as a dependency and let the lint rule guide me. If the effect should not re-run for that value, I read it through `useEffectEvent`, which always sees the latest value.

_Q: When does context cause performance problems?_
A: Every component that reads a context re-renders when its value changes. The common bug is passing a new object on each render, so all readers re-render every time. I split contexts by how often they change and keep the value stable. For data that changes very often, I use a store like Zustand with selectors.

_Q: Do you still need `useMemo` and `useCallback` in React 19?_
A: With the React Compiler turned on, mostly not, because it adds memoization at build time. The compiler needs the code to follow the Rules of React, so the lint plugin is important. Without the compiler, I add memoization only where the Profiler shows slow renders. Memoization is not free, because it costs memory and a dependency check on every render.

_Q: What is the difference between `useRef` and `useState`?_
A: Both keep a value between renders. Changing state triggers a new render, and changing a ref does not. So I use state for anything the user sees, and refs for DOM nodes, timer ids and other values that do not affect the UI. In React 19, `ref` is also a normal prop, so I no longer need `forwardRef`.

## Words to know

| Term             | Meaning                                                                |
| ---------------- | ---------------------------------------------------------------------- |
| Hook             | A React function, starting with `use`, that adds state or effects.     |
| Render           | React calling your component function to get the UI.                   |
| Commit           | React applying the changes to the real DOM.                            |
| Side effect      | Work that touches something outside React, like a timer or an API.     |
| Cleanup          | The function an effect returns, to stop what the effect started.       |
| Dependency array | The list of values that decide when an effect runs again.              |
| Batching         | Grouping several state updates into one render.                        |
| Stale closure    | A function that still uses an old value from an earlier render.        |
| Prop drilling    | Passing a prop through many levels just to reach a deep child.         |
| Memoization      | Caching a result so the work is skipped when inputs did not change.    |
| React Compiler   | A build-time tool that adds memoization automatically.                 |
| Rules of React   | Pure renders, no direct changes to props or state, and the hook rules. |
| Overhead         | The extra cost (CPU, memory, time) that something adds.                |
