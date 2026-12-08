# Optimisation: memo, windowing, code splitting, image optimisation

## In one line

Frontend optimisation makes a page load fast, respond fast to input, and stay stable while it loads. You measure first, find the real **bottleneck**, and fix that one thing.

## Why interviewers ask this

- Slow pages lose users and sales. Google also uses page speed in search ranking.
- "The app feels slow, what do you do?" is a very common senior question. Interviewers want a method, not a list of tricks.
- Interviewers check that you know the Core Web Vitals and the current tools, like the React Compiler.

## Measure first

| Tool                         | What it tells you                                      |
| ---------------------------- | ------------------------------------------------------ |
| Chrome DevTools: Performance | What the main thread does, frame by frame. Long tasks. |
| React DevTools: Profiler     | Which components rendered, why, and how long it took   |
| Lighthouse                   | A lab test of loading speed, with suggestions          |
| Real-user monitoring (RUM)   | Real numbers from your users' devices, in production   |
| Bundle analyser              | Which libraries make the JavaScript bundle big         |

- **Lab data** comes from a test on one machine. It is good for finding causes.
- **Field data** comes from real users. It shows the real experience, on slow phones and slow networks.

### Core Web Vitals

Google's three main page-speed metrics. A page passes when 75% of visits meet the target.

| Metric                              | Measures                          | Good     | Usual causes when bad                                  |
| ----------------------------------- | --------------------------------- | -------- | ------------------------------------------------------ |
| **LCP** (Largest Contentful Paint)  | When the main content appears     | ≤ 2.5 s  | Slow server, big hero image, render-blocking CSS or JS |
| **INP** (Interaction to Next Paint) | How fast the page reacts to input | ≤ 200 ms | Long tasks, heavy re-renders after a click             |
| **CLS** (Cumulative Layout Shift)   | How much content jumps around     | ≤ 0.1    | Images without size, late ads, late web fonts          |

INP replaced FID (First Input Delay) as a Core Web Vital in March 2024.

## Make the bundle smaller

Every kilobyte of JavaScript must be downloaded, parsed and run. On a slow phone, this is often the biggest cost.

### Code splitting

**Code splitting** loads code only when the user needs it. The best place to start is per route.

```jsx
// Each page becomes its own chunk, loaded when the user opens it
const ReportsPage = lazy(() => import('./pages/ReportsPage'))

function App() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Routes>
        <Route path="/reports" element={<ReportsPage />} />
      </Routes>
    </Suspense>
  )
}
```

- Also split large parts that most users never open: a chart library, a rich text editor, an admin panel.
- Do not split very small components. Each chunk is an extra request.

### Other ways to cut size

- **Tree-shaking:** import only what you use, from libraries that ship ES modules. For example, `import { format } from 'date-fns'`.
- **Smaller libraries:** replace Moment.js with date-fns or Day.js, and Lodash with native JavaScript.
- **Check what you ship:** run a bundle analyser in CI, and set a size budget that fails the build.
- **Load third-party scripts late:** chat widgets and analytics should not block the first view.

## Make rendering faster

### Avoid work React does not need to do

- Turn on the **React Compiler**. It memoizes components and values for you at build time.
- Without the compiler, use `memo`, `useMemo` and `useCallback` only where the Profiler shows slow re-renders.
- Keep state low in the tree, so a change re-renders only the part that uses it.
- Do not create components inside other components. React rebuilds them on every render.

### Keep input responsive

- Mark heavy updates as non-urgent with `useTransition`. Typing stays fast, and the heavy list updates in the background.
- Use `useDeferredValue` when you cannot change the code that sets the value.
- Debounce search input, so you do not filter or fetch on every key press.

### Windowing

**Windowing** (also called **virtualization**) renders only the rows that are visible, plus a few extra.

```mermaid
flowchart LR
  Data["10,000 rows in memory"] --> Win["About 30 visible rows in the DOM"]
  Win --> Scroll["On scroll, rows are reused for new data"]
```

- A list of 10,000 DOM rows is slow to render and slow to scroll. With windowing, the DOM stays small.
- Use a library like TanStack Virtual or react-window.
- The trade-off: the browser's "find in page" cannot see hidden rows, and rows of different heights need extra work.

### Move heavy work off the main thread

- A task longer than 50 ms blocks input. Split long work into chunks and yield between them.
- Use a **Web Worker** for parsing, sorting large data or image processing.

## Load data without waterfalls

A **request waterfall** is a chain of requests where each one starts only after the previous one ends.

```mermaid
sequenceDiagram
    participant Page
    participant API
    Page->>API: load user
    API-->>Page: user
    Page->>API: load orders (waited for user)
    API-->>Page: orders
    Page->>API: load reviews (waited for orders)
    API-->>Page: reviews
```

- Start independent requests together, with `Promise.all` or several queries at once.
- Start loading before the component renders: in the route loader, on link hover, or in a Server Component.
- Cache server data with TanStack Query, so going back to a page does not load it again.

## Images and fonts

| Technique              | Why                                                        |
| ---------------------- | ---------------------------------------------------------- |
| AVIF or WebP format    | Usually much smaller than JPEG or PNG at the same quality  |
| `srcset` and `sizes`   | A phone downloads a small image, a desktop a large one     |
| `width` and `height`   | The browser reserves space, so the layout does not shift   |
| `loading="lazy"`       | Images below the fold load only when the user scrolls near |
| `fetchpriority="high"` | The main (LCP) image loads first                           |
| `font-display: swap`   | Text shows at once in a fallback font                      |
| Preload the main font  | The font arrives earlier, so less text jumps when it swaps |

```html
<!-- The hero image: right size per screen, reserved space, loaded first -->
<img
  src="/hero-800.avif"
  srcset="/hero-400.avif 400w, /hero-800.avif 800w, /hero-1600.avif 1600w"
  sizes="(max-width: 600px) 100vw, 800px"
  width="800"
  height="450"
  fetchpriority="high"
  alt="Team planning board on a laptop"
/>
```

Never put `loading="lazy"` on the LCP image. It delays the most important image on the page.

## Network and caching

- **Compression:** serve text files with Brotli or gzip. Most hosting platforms do this by default.
- **HTTP caching:** file names with a content hash, like `app.3f9a1c.js`, can be cached for a year with `Cache-Control: max-age=31536000, immutable`.
- **CDN:** serve static files from servers close to the user.
- **Preconnect:** `<link rel="preconnect" href="https://api.example.com">` opens the connection to an important server early.
- **HTTP/2 and HTTP/3:** many requests share one connection, so many small files cost less than before.

## Common mistakes

- **Optimising without measuring.** You spend time on code that was never slow.
- **Memoizing everything by hand.** It adds overhead and noise. Use the compiler, or measure first.
- **Lazy-loading the LCP image.** The main content appears later.
- **Images without `width` and `height`.** The layout jumps when they load, which hurts CLS.
- **Request waterfalls.** Each request waits for the one before it.
- **Rendering thousands of rows.** Use windowing.
- **Checking only Lighthouse on a fast laptop.** Real users have slower phones and networks. Look at field data.

## How to answer in the interview

_Q: A page feels slow. How do you find the cause?_
A: First I find out which part is slow: loading, reacting to clicks, or layout jumping. I check the Core Web Vitals from real users, and then reproduce the problem with the DevTools Performance panel and the React Profiler. Most of the time the root cause is a big bundle, a request waterfall, or too many re-renders. I fix the biggest problem first and measure again.

_Q: What are the Core Web Vitals?_
A: There are three. LCP measures when the main content appears, and the target is 2.5 seconds or less. INP measures how fast the page reacts to input, with a target of 200 ms or less. CLS measures how much the layout jumps, with a target of 0.1 or less, all measured at the 75th percentile of real visits.

_Q: How do you reduce the size of the JavaScript bundle?_
A: I start with a bundle analyser to see what is big. Then I split code per route with `lazy` and dynamic `import()`, and lazy-load heavy features like charts or editors. I replace heavy libraries and make sure tree-shaking works with ES module imports. I add a size budget in CI, so the bundle does not grow again without anyone noticing.

_Q: When does `memo` help, and does the React Compiler change this?_
A: `memo` skips a re-render when the props have not changed, so it helps for expensive components that often get the same props. It does not help if the props change on every render. With the React Compiler, I rarely write `memo`, `useMemo` or `useCallback` by hand, because the compiler adds memoization at build time. Without the compiler, I add it only where the Profiler shows a real problem.

_Q: Why does windowing improve performance?_
A: The cost of a list grows with the number of DOM nodes, not the number of data items. Windowing renders only the visible rows plus a small buffer, and reuses them while the user scrolls. So a list of 10,000 items keeps about 30 rows in the DOM. The trade-off is that "find in page" does not see hidden rows, and rows with different heights need extra work.

_Q: What is a request waterfall, and how do you avoid it?_
A: A waterfall is a chain of requests where each one waits for the previous one. It often happens when each component fetches its own data after it renders. I start independent requests together, and I start loading earlier, in the route loader or a Server Component. Then the total time is close to the slowest request, not the sum of all of them.

_Q: How do you prevent layout shift?_
A: I give every image and video a `width` and `height`, or an aspect ratio, so the browser reserves the space. I reserve space for content that loads later, like ads or banners. For web fonts, I use `font-display: swap` with a fallback font of a similar size. Then I check CLS in the field data after the release.

## Words to know

| Term                  | Meaning                                                  |
| --------------------- | -------------------------------------------------------- |
| Bottleneck            | The part that limits the speed of the whole system.      |
| Root cause            | The real reason for a problem, not just the symptom.     |
| Core Web Vitals       | Google's three page-speed metrics: LCP, INP and CLS.     |
| Lab data / field data | Results from a test machine / results from real users.   |
| Bundle                | The JavaScript files the browser downloads for your app. |
| Code splitting        | Loading parts of the code only when they are needed.     |
| Tree-shaking          | Removing unused exports from the bundle.                 |
| Windowing             | Rendering only the visible rows of a long list.          |
| Long task             | Main-thread work longer than 50 ms. It blocks input.     |
| Request waterfall     | Requests that run one after another instead of together. |
| Latency               | How long one request or action takes.                    |
| Overhead              | The extra cost (CPU, memory, time) that something adds.  |
| Trade-off             | What you gain and what you give up with a choice.        |
