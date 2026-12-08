# React engine: Virtual DOM, reconciliation, Fiber, lanes, concurrency, hydration

## In one line

This is how React turns state changes into DOM updates. It renders, compares the result with the last one, and changes only what is different. It can also pause less important work to keep the page responsive.

## Why interviewers ask this

- Performance problems and hydration errors make sense only when you know how React renders and commits.
- Interviewers use questions about keys, Fiber and transitions to separate people who use React from people who understand it.
- React 19 and Server Components changed how apps load data and HTML. Senior candidates are expected to explain the new model.

## Render and commit

```mermaid
flowchart LR
  Trigger["State or props change"] --> Render["Render: call components, get a new tree"]
  Render --> Diff["Reconcile: compare with the previous tree"]
  Diff --> Commit["Commit: change the real DOM"]
  Commit --> Paint["Browser paints"]
  Paint --> Effects["Effects run"]
```

- **Render** means React calls your component functions. They return a description of the UI. Nothing on the screen changes yet.
- **Commit** means React applies the differences to the real DOM. This step is short, and it cannot be paused.
- The render phase can run more than once for one update, or be thrown away. So render code must be **pure**: no API calls, no timers, no changes to outside variables.

## The Virtual DOM and reconciliation

The **Virtual DOM** is a tree of plain JavaScript objects that describes the UI. Creating and comparing these objects is cheap. Changing the real DOM is expensive.

```jsx
// JSX is only a description of the UI, turned into plain objects
<button className="primary">Save</button>
// becomes roughly: { type: 'button', props: { className: 'primary', children: 'Save' } }
```

**Reconciliation** is the comparison between the new tree and the previous one. React uses simple rules, so it can compare trees quickly:

| Change between renders          | What React does                                          |
| ------------------------------- | -------------------------------------------------------- |
| Same component type, same place | Keeps the component and its state, updates the props     |
| Different component type        | Removes the old one (state is lost), creates the new one |
| Same DOM tag                    | Keeps the element, updates only changed attributes       |
| Different DOM tag               | Removes the whole subtree and builds a new one           |

## Keys

In a list, React uses the **key** to match each item with its previous version.

```mermaid
flowchart LR
  subgraph "Index as key"
    A1["0: Anna, 1: Bob"] --> A2["add Zoe at the top"]
    A2 --> A3["0: Zoe gets Anna's input state"]
  end
  subgraph "Stable id as key"
    B1["a: Anna, b: Bob"] --> B2["add Zoe at the top"]
    B2 --> B3["each row keeps its own state"]
  end
```

- Use a stable id from the data: `items.map((item) => <Row key={item.id} item={item} />)`.
- With the array index as the key, state stays at the **position**, not with the item. When the list is sorted, filtered or gets a new first item, rows show the wrong input values.
- A key also resets a component: change the `key`, and React creates a fresh component with fresh state.

## Fiber and lanes

Before React 16, React compared the whole tree in one long, recursive call. It could not stop in the middle, so a big update froze the page.

**Fiber** is the engine that replaced it. Each component in the tree is a **fiber**. A fiber is a small unit of work, with links to its parent, child and sibling.

- React works through the fibers in a loop. It can **pause** between fibers, let the browser handle input, and continue later.
- It can also **throw away** unfinished work if a more important update arrives.

**Lanes** are React's priority levels.

| Lane (simplified) | Example update                             | Priority |
| ----------------- | ------------------------------------------ | -------- |
| Sync              | A click or a key press                     | Highest  |
| Default           | Updates from a network response            | Normal   |
| Transition        | Updates inside `startTransition`           | Low      |
| Idle              | Work that can wait until nothing else runs | Lowest   |

## Concurrent rendering

With `createRoot` (React 18 and later), React **can** render in the background. It does this only for updates you mark as non-urgent. Normal updates, like typing in an input, still render right away.

### Transitions

A **transition** marks an update as non-urgent. If the user types again, React drops the old background render and starts from the new state.

```jsx
// Typing stays fast. The heavy list updates in the background.
const [query, setQuery] = useState('')
const [results, setResults] = useState(allItems)
const [isPending, startTransition] = useTransition()

function handleChange(e) {
  setQuery(e.target.value) // urgent: the input updates right away
  startTransition(() => {
    setResults(filterItems(e.target.value)) // non-urgent
  })
}
```

- In React 19, `startTransition` also accepts an **async** function. This is called an **Action**. React tracks the pending state for you while the request runs.
- `useDeferredValue(value)` gives a copy of a value that can lag behind during heavy renders. Use it when you do not control the code that sets the value.

### Batching

Since React 18, all state updates in the same event are **batched** into one render. This also works inside `setTimeout`, promises and native event handlers.

## Server rendering and hydration

With **server-side rendering (SSR)**, the server sends ready HTML. The user sees content before the JavaScript loads. Then **hydration** attaches React to that HTML: React adds event handlers and takes over, without rebuilding the DOM.

```mermaid
sequenceDiagram
    participant Server
    participant Browser
    Server->>Browser: HTML for the page
    Browser->>Browser: Shows the content
    Server->>Browser: JavaScript bundle
    Browser->>Browser: React hydrates and the page becomes interactive
```

- **Streaming SSR** sends HTML in pieces. `<Suspense>` boundaries mark the pieces, so slow parts do not block the rest of the page.
- **Selective hydration** hydrates the part the user clicks first.

### Hydration mismatches

A **hydration mismatch** happens when the first client render produces different HTML than the server did.

Common causes:

- `Date.now()`, `Math.random()` or the user's time zone during render.
- Reading `window` or `localStorage` during render.
- Invalid HTML, like a `<div>` inside a `<p>`, which the browser fixes in its own way.

In React 19, a mismatch is reported as **one error with a diff** of the different content. React then re-renders that part on the client, up to the nearest `<Suspense>` boundary. So you lose the SSR benefit there.

Fix it by keeping the first render the same on both sides, and moving browser-only values into an effect.

## Server Components

**React Server Components (RSC)** are components that run **only on the server** (or at build time). They became stable in React 19. You use them through a framework, such as Next.js.

| Type                              | Runs on                  | Can use                                      | Sends JavaScript to the browser? |
| --------------------------------- | ------------------------ | -------------------------------------------- | -------------------------------- |
| Server Component (default)        | Server                   | `async`/`await`, database, secrets, files    | No                               |
| Client Component (`'use client'`) | Server (SSR) and browser | State, effects, event handlers, browser APIs | Yes                              |

- Server Components can be `async` and load data directly, without an API layer in between.
- Their code is never sent to the browser, so the JavaScript bundle is smaller.
- They cannot use state, effects or event handlers. For interactive parts, you import a Client Component.
- **Server Functions** (`'use server'`) are server functions that the client can call, for example from a form.
- RSC is not the same as SSR. SSR turns components into HTML. RSC decides **where** a component runs.

## Activity

**`<Activity>`** (React 19.2) hides a part of the UI while keeping its state. When you show it again, the user finds it as they left it.

```jsx
// The hidden tab keeps its state, and its effects are cleaned up while hidden
<Activity mode={tab === 'details' ? 'visible' : 'hidden'}>
  <DetailsTab />
</Activity>
```

## Common mistakes

- **Side effects in the render body.** Render can run many times, so logs, API calls and mutations happen more than once. Put them in event handlers or effects.
- **Using the index as a key in lists that change order.** State moves to the wrong rows.
- **Changing state directly**, like `items.push(x)`. React compares references, so it does not see the change.
- **Defining a component inside another component.** It is a new type on every render, so React destroys and recreates it, and its state is lost.
- **Expecting a transition to make slow code fast.** It keeps the page responsive, but the work still takes the same time.
- **Browser-only values in the first render with SSR.** This causes hydration mismatches.
- **Confusing Server Components with SSR.** They solve different problems and work together.

## How to answer in the interview

_Q: What happens when you call `setState`?_
A: React schedules a new render for that component. In the render phase, it calls the component and its children to get a new tree. Then it compares the new tree with the previous one and commits only the differences to the DOM. After the browser paints, the effects run.

_Q: Why do keys matter in lists?_
A: React uses the key to match each list item with its previous version. With a stable id, an item keeps its state when the list is sorted or filtered. With the index as key, state stays at the position, so an input can show the value from a different row. I use the id from the data, and I also change a key on purpose when I want to reset a component.

_Q: What is Fiber, and what problem does it solve?_
A: Fiber is the React engine since React 16. Each component is a unit of work, and React works through them in a loop that can pause. Before Fiber, a big update ran in one go and froze the page. With Fiber, React can stop, handle a click, and continue or drop the old work.

_Q: How does `useTransition` help, and does it make the work faster?_
A: `useTransition` marks a state update as non-urgent, so React renders it in the background. Urgent updates, like typing, interrupt it, so the input stays fast. It does not make the work itself faster, it only keeps the page responsive. In React 19, I can also pass an async function, and React tracks the pending state of that Action for me.

_Q: What causes a hydration mismatch, and how do you fix it?_
A: It happens when the first client render produces different HTML than the server did. Typical causes are dates, random values, the user's time zone, or reading `window` during render. React 19 reports one error with a diff and re-renders that part on the client, so we lose the SSR benefit there. I fix it by keeping the first render the same on both sides and moving browser-only values into an effect.

_Q: What are React Server Components, and how are they different from SSR?_
A: Server Components run only on the server, so they can read the database directly and send no JavaScript to the browser. SSR is different, because it turns components into HTML for the first load, and those components still hydrate in the browser. In an RSC app, most components are Server Components, and I mark interactive ones with `'use client'`. The trade-off is that Server Components cannot use state or effects.

_Q: Why must components be pure?_
A: React may call a component many times for one update, or throw a render away. If the render body has side effects, like an API call or a log, they can run zero, one or many times. Pure components make concurrent rendering, Strict Mode and the React Compiler safe. So I keep side effects in event handlers and effects.

## Words to know

| Term               | Meaning                                                           |
| ------------------ | ----------------------------------------------------------------- |
| Virtual DOM        | A tree of JavaScript objects that describes the UI.               |
| Reconciliation     | Comparing the new tree with the old one to find the changes.      |
| Render phase       | React calls components to get the new tree. Can pause or restart. |
| Commit phase       | React applies the changes to the real DOM. Cannot pause.          |
| Fiber              | One unit of work for one component in React's engine.             |
| Lane               | A priority level for an update.                                   |
| Transition         | An update marked as non-urgent.                                   |
| Action             | An async function run inside a transition (React 19).             |
| Hydration          | Attaching React to HTML that the server already rendered.         |
| Hydration mismatch | The client's first render does not match the server's HTML.       |
| Server Component   | A component that runs only on the server and sends no JavaScript. |
| Client Component   | A component marked `'use client'`. It can use state and effects.  |
| Latency            | How long it takes from an action to the visible result.           |
| Trade-off          | What you gain and what you give up with a choice.                 |
