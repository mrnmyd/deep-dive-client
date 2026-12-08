# Browser internals: rendering pipeline, event loop, V8, web APIs, paint and layout

## In one line

This is what the browser does between receiving HTML and showing pixels, and how it runs your JavaScript. If you know these steps, you can explain why a page is slow and which fix helps.

## Why interviewers ask this

- "What happens when you type a URL and press Enter?" is one of the most common interview questions.
- Slow pages, janky animations and memory leaks all trace back to the rendering pipeline, the event loop or the garbage collector.
- Interviewers want to see that you can connect a symptom, like a stutter while scrolling, to its **root cause**.

## How the browser is built

A modern browser like Chrome runs as several separate **processes**. A process is a running program with its own memory.

| Process  | Job                                                           |
| -------- | ------------------------------------------------------------- |
| Browser  | The window, tabs, address bar, and coordination of the others |
| Renderer | HTML, CSS and JavaScript for one site. Usually one per site.  |
| GPU      | Draws to the screen                                           |
| Network  | Downloads resources                                           |

- If one renderer crashes, other tabs keep working.
- **Site isolation** puts different sites in different processes. One site cannot read another site's memory, even with CPU attacks like Spectre.
- Inside a renderer, one **main thread** runs your JavaScript, style, layout and paint. Other threads handle compositing and parsing.

## From URL to pixels

```mermaid
flowchart TD
  URL["You enter a URL"] --> DNS["DNS: name to IP address"]
  DNS --> Conn["TCP and TLS, or QUIC for HTTP/3"]
  Conn --> Req["HTTP request and response"]
  Req --> Parse["Parse HTML into the DOM"]
  Parse --> CSS["Parse CSS into the CSSOM"]
  CSS --> Style["Style: match rules to elements"]
  Style --> Layout["Layout: size and position of every box"]
  Layout --> Paint["Paint: draw instructions per layer"]
  Paint --> Comp["Composite: GPU joins layers into a frame"]
```

1. **Network:** the browser finds the IP address, opens a secure connection and downloads the HTML.
2. **DOM:** the HTML parser builds the **DOM**, a tree of objects for every element.
3. **CSSOM:** the CSS is parsed into the **CSSOM**, a tree of style rules.
4. **Style:** the browser works out the final styles of each element.
5. **Layout:** it calculates the size and position of every box. This step is also called **reflow**.
6. **Paint:** it records the drawing commands: text, colours, borders, images.
7. **Composite:** the page is split into **layers**. The GPU joins the layers into the final frame.

### What blocks the first render

- **CSS is render-blocking.** The browser does not paint until it has the CSS, so the page does not flash without styles.
- **A normal `<script>` is parser-blocking.** The HTML parser stops until the script is downloaded and run.
- So add `defer` to scripts, or use `type="module"`, which is deferred by default. Use `async` only for independent scripts, like analytics.
- The **preload scanner** looks ahead in the HTML and starts downloading images, CSS and scripts early, even while the parser is blocked.

| Script attribute | Downloads         | Runs                                |
| ---------------- | ----------------- | ----------------------------------- |
| none             | Blocks the parser | Right away, blocking the parser     |
| `defer`          | In parallel       | After the HTML is parsed, in order  |
| `async`          | In parallel       | As soon as it arrives, in any order |
| `type="module"`  | In parallel       | Like `defer`                        |

## Layout, paint and composite costs

Changing a style can restart the pipeline from different steps.

| You change                          | Steps that run again        | Cost   |
| ----------------------------------- | --------------------------- | ------ |
| `width`, `height`, `top`, font size | Layout, paint, composite    | High   |
| `color`, `background`, `box-shadow` | Paint, composite            | Medium |
| `transform`, `opacity`              | Composite only (on the GPU) | Low    |

So for animations, change only `transform` and `opacity`. They can run at 60 frames per second even while the main thread is busy.

### Layout thrashing

**Layout thrashing** happens when code reads a layout value, then writes a style, then reads again, in a loop. Each read forces a new layout right away.

```js
// Bad: read, write, read, write. Each read forces a fresh layout.
for (const box of boxes) {
  box.style.height = `${box.offsetWidth * 0.5}px`
}

// Good: read everything first, then write everything
const widths = boxes.map((box) => box.offsetWidth)
boxes.forEach((box, i) => {
  box.style.height = `${widths[i] * 0.5}px`
})
```

## The event loop, briefly

- JavaScript, style, layout and paint all share the **main thread**.
- The event loop runs one task, then all microtasks, and then the browser may render a frame. At 60 Hz there are about 16 ms per frame.
- A **long task** (over 50 ms) blocks input and rendering. Users see it as a frozen page, and it hurts INP.
- The Async JavaScript topic covers tasks, microtasks and long tasks in detail.

## V8: the JavaScript engine

**V8** runs JavaScript in Chrome, Edge and Node.js. Like the JVM, it starts with an interpreter and compiles hot code to machine code.

```mermaid
flowchart LR
  Src["JavaScript source"] --> Parse["Parser: AST"]
  Parse --> Ign["Ignition: bytecode interpreter"]
  Ign --> Spark["Sparkplug: fast baseline compiler"]
  Spark --> Mag["Maglev: mid-tier optimising compiler"]
  Mag --> Turbo["TurboFan: top optimising compiler"]
  Turbo -. "assumption broken" .-> Ign
```

- Each tier makes faster code, but takes longer to compile. Only hot functions reach the top tiers.
- Optimised code depends on assumptions, for example "this function always gets objects of the same shape". If an assumption breaks, V8 **deoptimises**, which means it goes back to slower code.
- V8 gives objects with the same properties, added in the same order, a shared **hidden class** (called a "map"). Inline caches use it to make property access fast.
- So create objects with the same shape, for example with a class or a factory, and do not add or delete properties later.

## Memory and garbage collection

V8's garbage collector is **generational**, like the JVM's.

- New objects go to the **young generation**. It is cleaned often and quickly.
- Objects that survive move to the **old generation**, which is cleaned less often. Most of this work runs on other threads, so pauses stay short.

### Memory leaks in single-page apps

A memory leak means objects stay reachable, so the GC cannot free them. Common causes:

- Event listeners or timers that are never removed when a component unmounts.
- **Detached DOM nodes**: elements removed from the page but still referenced from JavaScript.
- Caches or arrays that only grow.
- Closures that keep large objects alive.

Find them with the DevTools **Memory** panel:

1. Take a heap snapshot.
2. Repeat the action several times.
3. Take another snapshot and compare the two.

## Storage in the browser

| Storage          | Size (about)                | API   | Notes                                                 |
| ---------------- | --------------------------- | ----- | ----------------------------------------------------- |
| Cookies          | 4 KB each                   | Sync  | Sent with every request. Use `HttpOnly` for sessions. |
| `localStorage`   | About 5 MB                  | Sync  | Strings only. Blocks the main thread. Kept forever.   |
| `sessionStorage` | About 5 MB                  | Sync  | One tab only. Cleared when the tab closes.            |
| IndexedDB        | Large (a share of the disk) | Async | Structured data, indexes, works in workers.           |
| Cache API        | Large                       | Async | Stores HTTP responses. Used by service workers.       |
| OPFS             | Large                       | Async | A private file system, fast for big files.            |

- Never store tokens in `localStorage`. Any script on the page, including an XSS attack, can read it. Use `HttpOnly` cookies.
- Browsers increasingly block or **partition** third-party storage, which means a site embedded on another site gets separate storage there.

## Workers

| Worker         | Runs                                | Use it for                                              |
| -------------- | ----------------------------------- | ------------------------------------------------------- |
| Web Worker     | Its own thread, for one page        | Heavy calculation, parsing, image processing            |
| Service Worker | Between the page and the network    | Offline support, caching strategies, push notifications |
| Shared Worker  | One thread shared by tabs of a site | Sharing one connection between tabs                     |

- Workers cannot touch the DOM. They talk to the page with `postMessage`.
- A service worker is like a programmable proxy inside the browser. It can answer requests from a cache when the network is slow or offline.

## Browser caching

- The **HTTP cache** follows the `Cache-Control` header. With `max-age`, the browser reuses the file without asking the server.
- When the cache time ends, the browser asks again with an `ETag`. If nothing changed, the server answers `304 Not Modified` with no body.
- The **back/forward cache (bfcache)** keeps a whole page in memory, so the back button is instant. Pages that use `unload` handlers or keep open connections may not get it.

## Common mistakes

- **Scripts without `defer` in the `<head>`.** The HTML parser stops and the first render is late.
- **Animating `top`, `left` or `width`.** Every frame needs a new layout. Animate `transform` and `opacity`.
- **Reading and writing layout values in a loop.** This causes layout thrashing.
- **Long tasks on the main thread.** Input and rendering freeze. Split the work or use a worker.
- **Forgetting to remove listeners and timers.** Memory grows until the tab becomes slow.
- **Tokens in `localStorage`.** Any injected script can steal them.
- **Changing object shapes in hot code.** V8 deoptimises, and the code gets slower.

## How to answer in the interview

_Q: What happens between typing a URL and seeing the page?_
A: The browser looks up the IP address with DNS, opens a TCP and TLS connection, and sends the HTTP request. It parses the HTML into the DOM and the CSS into the CSSOM, and starts downloading other resources early. Then it calculates styles, does layout to find every box's size and position, and paints. Finally the GPU composites the layers into the frame I see.

_Q: Why is `transform` faster to animate than `top`?_
A: Changing `top` changes the layout, so the browser must run layout, paint and composite on every frame. Changing `transform` only affects compositing, which the GPU does on its own thread. So a `transform` animation stays smooth even when the main thread is busy. For the same reason, I use `opacity` for fades.

_Q: What is layout thrashing?_
A: Layout thrashing happens when code reads a layout value, like `offsetWidth`, right after changing a style, again and again in a loop. Each read forces the browser to calculate layout immediately. I fix it by reading all the values first and writing all the styles after that. In DevTools, it shows up as many purple "Layout" blocks inside one task.

_Q: What is the difference between `defer` and `async`?_
A: Both download the script without blocking the HTML parser. A `defer` script runs after the HTML is parsed, and deferred scripts keep their order. An `async` script runs as soon as it arrives, in any order, so it can interrupt parsing. I use `defer` or modules for app code, and `async` only for independent scripts like analytics.

_Q: How does V8 make JavaScript fast?_
A: V8 starts by running bytecode in the Ignition interpreter, and watches which functions are hot. Hot functions are compiled by faster tiers: Sparkplug, then Maglev, and finally TurboFan for the hottest code. The optimised code relies on assumptions, like objects always having the same shape. If an assumption breaks, V8 deoptimises, so I keep object shapes stable in hot code.

_Q: How do you find a memory leak in a single-page app?_
A: I repeat the action that I suspect, like opening and closing a page, several times. In the DevTools Memory panel, I compare heap snapshots before and after, and look for objects that keep growing. Typical causes are listeners or timers that are never removed, detached DOM nodes, and caches without a limit. In React, the fix is usually a missing effect cleanup.

_Q: Where would you store data in the browser?_
A: It depends on the size and how sensitive the data is. Session tokens go in `HttpOnly` cookies, so JavaScript cannot read them. Small preferences can go in `localStorage`, but it is synchronous and readable by any script. For larger or structured data, like offline data, I use IndexedDB, which is async and works in workers.

## Words to know

| Term              | Meaning                                                                  |
| ----------------- | ------------------------------------------------------------------------ |
| Process           | A running program with its own memory.                                   |
| Main thread       | The thread that runs JavaScript, style, layout and paint for a page.     |
| DOM               | The tree of objects the browser builds from the HTML.                    |
| CSSOM             | The tree of style rules the browser builds from the CSS.                 |
| Layout (reflow)   | Calculating the size and position of every box.                          |
| Paint             | Recording how to draw text, colours, borders and images.                 |
| Composite         | Joining the page's layers into one frame on the GPU.                     |
| Render-blocking   | A resource the browser must load before it can show the page.            |
| Layout thrashing  | Forcing many layouts by mixing layout reads and style writes.            |
| Deoptimise        | Going back to slower code when an assumption breaks.                     |
| Hidden class      | V8's internal description of an object's shape.                          |
| Detached DOM node | An element removed from the page but still kept in memory.               |
| Service worker    | A script between the page and the network, used for caching and offline. |
| Root cause        | The real reason for a problem, not just the symptom.                     |
