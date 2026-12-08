# Async JavaScript: event loop, promises, async/await, errors, cancellation

## In one line

JavaScript runs your code on one main thread. Async code starts slow work, like a network call, and does not wait for it. The thread does other work until the result is ready.

## Why interviewers ask this

- "What does this code print?" questions about the event loop are very common in frontend interviews.
- Many real bugs are async bugs: a missing `await`, an error nobody catches, or an old response that overwrites a new one.
- Interviewers want to see that you can keep the page fast, handle failures, and cancel work that is no longer needed.

## Why JavaScript needs async code

- The browser runs your JavaScript, handles clicks and draws the page on **one main thread**.
- While your code runs, nothing else can happen on that thread. The page cannot respond to clicks.
- So slow work, like a network request or a timer, is handed to the browser. Your code gets the result later, through a callback or a **promise**.

A **promise** is an object that stands for a result that will arrive later.

## The event loop

The **event loop** is the part of the browser that decides what runs next on the main thread.

```mermaid
flowchart TD
  Task["Take one task from the task queue"] --> Run["Run it until the call stack is empty"]
  Run --> Micro["Run ALL microtasks, including new ones"]
  Micro --> Render{"Time to draw a frame?"}
  Render -- yes --> Paint["requestAnimationFrame, style, layout, paint"]
  Render -- no --> Task
  Paint --> Task
```

- The **call stack** is the list of functions that are running right now.
- A **task** (also called a macrotask) is a unit of work like a `setTimeout` callback, a click handler or a network event.
- A **microtask** is a small job that must run right after the current code. Promise callbacks are microtasks.
- After each task, the browser empties the **whole** microtask queue. Only then can it draw the page.

### Tasks and microtasks

| Queue     | What goes there                                                       | When it runs                              |
| --------- | --------------------------------------------------------------------- | ----------------------------------------- |
| Microtask | `.then` / `await` continuations, `queueMicrotask`, `MutationObserver` | Right after the current code, all of them |
| Task      | `setTimeout`, `setInterval`, events, `MessageChannel`                 | One per loop, after the microtasks        |
| Animation | `requestAnimationFrame`                                               | Just before the next paint                |

### Predict the output

```js
// Sync code first, then every microtask, then the next task
console.log('A')
setTimeout(() => console.log('B'), 0)
Promise.resolve().then(() => console.log('C'))
queueMicrotask(() => console.log('D'))
console.log('E')
// Output: A E C D B
```

- `A` and `E` are normal code, so they run first.
- `C` and `D` are microtasks, so they run as soon as the current code ends.
- `B` is a task. Even with a delay of `0`, it waits for the next loop.

### Long tasks freeze the page

- A task that runs for more than 50 ms is called a **long task**. During a long task, the page cannot react to the user.
- This hurts **INP** (Interaction to Next Paint), the Core Web Vital that measures how fast the page responds to input.
- Async code does not make heavy work faster. A big loop inside an `async` function still blocks the thread.
- To fix it, split the work into small parts and give control back between them. You can use `await scheduler.yield()` in Chromium browsers, or `setTimeout` elsewhere.
- For really heavy work, like parsing a large file, use a **Web Worker**. It runs on a separate thread.

### Node.js is a little different

- Node also has an event loop, with phases for timers, I/O and `setImmediate`.
- `process.nextTick` callbacks run even before promise microtasks.
- The main idea is the same: one thread, and slow work is handed off.

## Promises

A promise is in one of three states: **pending**, **fulfilled** (it has a value) or **rejected** (it has an error). Once it is fulfilled or rejected, it is **settled**, and it never changes again.

- `.then()` always returns a **new** promise. That is why you can chain calls.
- If a `.then` callback returns a value, the next promise gets that value.
- If it throws, the next promise is rejected, and the error moves down to the next `.catch`.

### Running promises together

| Method               | Resolves when          | Rejects when                | Use it for                                  |
| -------------------- | ---------------------- | --------------------------- | ------------------------------------------- |
| `Promise.all`        | All succeed            | The first one fails         | You need every result                       |
| `Promise.allSettled` | All are settled        | Never                       | You want every result, even the failures    |
| `Promise.race`       | The first one settles  | The first one fails         | Timeouts (but prefer `AbortSignal.timeout`) |
| `Promise.any`        | The first one succeeds | All fail (`AggregateError`) | The fastest of several mirrors              |

## async and await

- An `async` function always returns a promise.
- `await` pauses **that function** until the promise settles. It does not block the thread. Other code keeps running.
- Errors from an awaited promise are thrown at the `await` line, so a normal `try` / `catch` works.

### Sequential or parallel

```js
// Sequential: about 2 seconds. Each request waits for the one before it.
const user = await getUser(id) // 1 s
const orders = await getOrders(id) // 1 s

// Parallel: about 1 second. Both requests start at once.
const [user2, orders2] = await Promise.all([getUser(id), getOrders(id)])
```

- Await one after another only when the second call needs the first result.
- If the calls are independent, start them together. This cuts the total **latency**.

### `await` inside loops

- `array.forEach(async (x) => { await save(x) })` does **not** wait. `forEach` ignores the promises it gets back.
- Use `for...of` with `await` to process items one by one.
- Use `Promise.all(items.map(save))` to process them all at once. For hundreds of items, limit how many run together, so you do not overload the server.

## Error handling

- Every promise chain needs an end where errors are handled: a `try` / `catch` around `await`, or a final `.catch()`.
- A rejected promise with no handler is an **unhandled rejection**. Browsers fire an `unhandledrejection` event. Node stops the whole process by default.
- `fetch` rejects only on network errors. A `404` or `500` response still **resolves**. You must check `response.ok` yourself.
- Use `new Error('Could not load orders', { cause: err })` to wrap an error and keep the original one for debugging.

```js
// fetch does not reject on HTTP errors, so check response.ok
async function loadOrders(userId) {
  const response = await fetch(`/api/users/${userId}/orders`)
  if (!response.ok) {
    throw new Error(`Orders request failed: ${response.status}`)
  }
  return response.json()
}
```

## Cancellation and timeouts

Promises cannot be cancelled by themselves. For network calls, you use an **`AbortController`**.

- It gives you a `signal` that you pass to `fetch`.
- Calling `abort()` stops the request.

| Tool                        | What it does                                         |
| --------------------------- | ---------------------------------------------------- |
| `new AbortController()`     | Gives you a `signal` and an `abort()` method         |
| `AbortSignal.timeout(5000)` | A signal that aborts by itself after 5 seconds       |
| `AbortSignal.any([a, b])`   | A signal that aborts when any of the given ones does |

### Race conditions in the UI

A **race condition** is a bug where the result depends on which async task finishes first.

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant API
    User->>UI: types "re"
    UI->>API: search "re" (slow)
    User->>UI: types "react"
    UI->>API: search "react" (fast)
    API-->>UI: results for "react"
    API-->>UI: results for "re" arrive last and overwrite
```

The fix is to cancel the old request when a new one starts. In React, you do this in the effect cleanup:

```jsx
// Cancel the old request when the query changes or the component unmounts
useEffect(() => {
  const controller = new AbortController()
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
  fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal })
    .then((res) => res.json())
    .then(setResults)
    .catch((err) => {
      if (err.name !== 'AbortError') setError(err)
    })
  return () => controller.abort()
}, [query])
```

- An aborted request rejects with an `AbortError`, and a timed-out one with a `TimeoutError`. Ignore `AbortError`, because you caused it on purpose.
- In real apps, a data library like TanStack Query does this cancellation for you.

## Retries

- Retry only on errors that may go away, like a timeout or a `503`. Do not retry a `400`.
- Wait longer before each retry: 1 s, 2 s, 4 s. This is **exponential backoff**. Add a small random delay (**jitter**), so many clients do not retry at the same moment.
- Retry only **idempotent** requests, which are safe to send twice. For a payment, the server needs an idempotency key first.

## Common mistakes

- **Forgetting `await`.** The code continues with a promise instead of the value, and errors go unhandled.
- **Using `await` inside `forEach`.** `forEach` does not wait. Use `for...of` or `Promise.all`.
- **Awaiting independent calls one by one.** The total time adds up. Start them together with `Promise.all`.
- **Not checking `response.ok`.** `fetch` treats a `500` response as a success.
- **Catching an error and doing nothing.** The bug disappears from the logs but still happens.
- **No cancellation for requests in components.** An old, slow response overwrites a new one.
- **Thinking `async` makes heavy work fast.** CPU work still blocks the main thread. Split it or move it to a Web Worker.

## How to answer in the interview

_Q: Explain the event loop._
A: JavaScript runs on one main thread, and the event loop decides what runs next. It takes one task from the task queue, like a timer or a click handler, and runs it to the end. Then it runs every microtask, which includes promise callbacks. After that, the browser can draw a frame, and the loop takes the next task.

_Q: What is the difference between a task and a microtask?_
A: A task is a unit of work like a `setTimeout` callback or an event handler, and the loop runs one task at a time. A microtask is a small job that runs right after the current code, before the next task. Promise callbacks and `queueMicrotask` are microtasks. That is why a resolved promise logs before a `setTimeout` with zero delay.

_Q: How do you run several requests in parallel, and what if one fails?_
A: I start all the requests first and then wait for them with `Promise.all`. This way the total time is about the slowest request, not the sum of all of them. `Promise.all` rejects as soon as one request fails. When I need every result even if some fail, I use `Promise.allSettled` and check each status.

_Q: How do you handle errors with async/await?_
A: I wrap the `await` calls in `try` / `catch`, at the level where I can do something useful, like show a message or retry. With `fetch`, I also check `response.ok`, because HTTP errors do not reject the promise. I never leave a promise without a handler, because an unhandled rejection can crash a Node process. When I rethrow, I pass the original error as `cause` to keep the details.

_Q: How do you cancel a fetch request?_
A: I create an `AbortController` and pass its `signal` to `fetch`. Calling `abort()` stops the request, and the promise rejects with an `AbortError`. For timeouts I use `AbortSignal.timeout`, and `AbortSignal.any` to combine both. In React, I abort in the effect cleanup, so an old response cannot overwrite a newer one.

_Q: Does `async` code make heavy calculations faster?_
A: No. `async` helps when the code waits for something, like a network call, because the thread is free while it waits. Heavy calculation still runs on the main thread and blocks the page. For that, I split the work into small chunks and yield between them, or I move it to a Web Worker. I check the result in the Performance panel by looking for long tasks.

_Q: What is a race condition in a search box, and how do you fix it?_
A: The user types fast, so several requests are in flight at once. If an older request is slower, its response arrives last and shows the wrong results. I fix it by cancelling the previous request when a new search starts, with an `AbortController`. I also debounce the input, so the app sends fewer requests in the first place.

## Words to know

| Term                | Meaning                                                                        |
| ------------------- | ------------------------------------------------------------------------------ |
| Main thread         | The single thread that runs your JavaScript, handles input and draws the page. |
| Event loop          | The part of the browser that decides what code runs next.                      |
| Call stack          | The list of functions that are running right now.                              |
| Task                | A unit of work like a timer callback or event handler.                         |
| Microtask           | A small job that runs right after the current code, like a promise callback.   |
| Promise             | An object for a result that will arrive later.                                 |
| Settled             | A promise that is fulfilled or rejected. It never changes after that.          |
| Unhandled rejection | A rejected promise that no code handles.                                       |
| Long task           | A task that runs for more than 50 ms and blocks the page.                      |
| Latency             | How long one operation takes, from start to result.                            |
| Race condition      | A bug where the result depends on which task finishes first.                   |
| AbortController     | The browser object used to cancel a `fetch` or other async work.               |
| Exponential backoff | Waiting longer and longer between retries.                                     |
| Idempotent          | Safe to run more than once, with the same final result.                        |
| Web Worker          | A separate thread for heavy JavaScript work.                                   |
