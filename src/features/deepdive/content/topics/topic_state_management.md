# State management: TanStack Query, Redux Toolkit, Zustand, Context API

## In one line

State management is deciding **where** each piece of data lives and **who** can change it. The main rule: server data, URL data and browser-only data each need a different tool.

## Why interviewers ask this

- Wrong state choices cause many frontend bugs: stale data, too many re-renders, and the same data stored in three places.
- "Redux or Zustand or Context?" is a classic interview question. A good answer explains the trade-offs, not a favourite library.
- With React 19 and Server Components, some data loading moved to the server. Interviewers check that you know what changed.

## Kinds of state

| Kind                    | Examples                                   | Best tool                                           |
| ----------------------- | ------------------------------------------ | --------------------------------------------------- |
| **Local UI state**      | An open menu, a form field, the active tab | `useState`, `useReducer`                            |
| **Server state**        | Orders, user profile, search results       | TanStack Query (or Server Components, RTK Query)    |
| **URL state**           | Filters, sort order, page number, tab      | The URL search params                               |
| **Global client state** | Theme, cart before checkout, UI settings   | Context (rarely changes) or Zustand (often changes) |
| **Form state**          | Values, errors, dirty fields               | react-hook-form or React 19 form Actions            |

**Server state** is different from the rest. The server owns it, other users can change it, and your copy can go out of date at any time. So it needs caching and refetching, not just storage.

```mermaid
flowchart TD
  Q["Where does this data come from?"] --> S{"From the server?"}
  S -- yes --> TQ["TanStack Query or a Server Component"]
  S -- no --> U{"Should a link or a reload keep it?"}
  U -- yes --> URL["URL search params"]
  U -- no --> M{"Used by many distant components?"}
  M -- no --> L["useState in the nearest common parent"]
  M -- yes --> G["Context if it rarely changes, Zustand if it changes often"]
```

## Server state with TanStack Query

**TanStack Query** (version 5) fetches, caches and refreshes server data for you.

```tsx
// Load orders, and refresh them after a new order is created
function Orders({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const { data, isPending, error } = useQuery({
    queryKey: ['orders', userId],
    queryFn: () => api.getOrders(userId),
    staleTime: 30_000, // treat data as fresh for 30 seconds
  })
  const createOrder = useMutation({
    mutationFn: api.createOrder,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['orders', userId] }),
  })
  if (isPending) return <Spinner />
  if (error) return <ErrorMessage error={error} />
  return <OrderList orders={data} onCreate={(o) => createOrder.mutate(o)} />
}
```

What it gives you:

- **A shared cache.** Every component that asks for `['orders', userId]` gets the same data and one request.
- **Stale-while-revalidate.** It shows cached data at once, refetches in the background, then shows fresh data.
- **Automatic refetch** when the window gets focus or the network comes back.
- **Invalidation.** After a change, you mark related queries as old, and they refetch.
- **Request deduplication, retries and cancellation**, with no extra code.

Two settings to know:

- `staleTime` (default `0`): how long data counts as fresh. Fresh data is not refetched.
- `gcTime` (default 5 minutes): how long unused data stays in the cache before it is removed.

## Global client state with Zustand

**Zustand** (version 5) is a small store. Components subscribe with a **selector**, so a component re-renders only when the part it reads changes.

```tsx
// A cart store: each component subscribes only to what it needs
type CartState = {
  items: CartItem[]
  add: (item: CartItem) => void
  clear: () => void
}

const useCart = create<CartState>()((set) => ({
  items: [],
  add: (item) => set((s) => ({ items: [...s.items, item] })),
  clear: () => set({ items: [] }),
}))

const count = useCart((s) => s.items.length) // re-renders only when the count changes
```

- No provider is needed.
- If a selector returns a new object or array, wrap it with `useShallow`. Otherwise the component re-renders every time.
- The `persist` middleware saves the store to `localStorage`.

## Redux Toolkit

**Redux Toolkit** (RTK, version 2) is the modern way to write Redux. It uses `createSlice` for state and actions, and Immer, so you can write "mutating" code safely.

Choose Redux Toolkit when:

- A large team needs strict rules: every change is an action, and reducers are pure.
- You need the Redux DevTools time-travel debugging, or complex middleware.
- The app already uses Redux. Then **RTK Query** is the built-in tool for server state.

For a new small or medium app, Zustand is usually simpler, with less **boilerplate** (repeated setup code).

## Context is not a state manager

- Context only **passes** a value down the tree. It does not store state, and it has no selectors.
- Every component that reads a context re-renders when the value changes.
- So use Context for values that **rarely** change: theme, locale, the logged-in user, or a service object.
- For state that changes often, like a cart or a live filter, use Zustand.

## React 19: Actions and optimistic updates

React 19 adds built-in tools for **mutations**, which are changes you send to the server.

- An **Action** is an async function run inside a transition or a form. React tracks its pending state.
- `useActionState` keeps the result of the last Action, like an error message.
- `useOptimistic` shows the expected result right away. If the request fails, React goes back to the real state.

```jsx
// Show the new message at once, before the server confirms it
function Chat({ messages, sendMessage }) {
  const [optimistic, addOptimistic] = useOptimistic(messages, (state, text) => [
    ...state,
    { id: `temp-${state.length}`, text, sending: true },
  ])
  async function send(formData) {
    addOptimistic(formData.get('text'))
    await sendMessage(formData.get('text'))
  }
  return (
    <form action={send}>
      {optimistic.map((m) => (
        <p key={m.id}>
          {m.text}
          {m.sending && ' (sending)'}
        </p>
      ))}
      <input name="text" />
    </form>
  )
}
```

- `use(promise)` reads a promise during render and suspends until it resolves. The promise must be created outside the component, for example by a framework or a cache. A new promise on every render would never finish.
- With **Server Components**, a page can load its data on the server. Then much of the server state never reaches a client-side cache.

## URL state

Put state in the URL when a user should be able to **share, bookmark or reload** the view.

- Good examples: search text, filters, sort order, page number, selected tab.
- Read and write it with your router's search params, for example `useSearchParams`.
- Then the back button works as users expect, and you do not need a store for it.

## Keep state close

**State colocation** means keeping state in the lowest component that needs it.

- Start with `useState` in the component itself.
- Lift it to a common parent only when a sibling really needs it.
- Use a global store only for data that many distant parts of the app need.

State that is too high causes extra re-renders, and makes components harder to move or delete.

## Common mistakes

- **Copying server data into Redux or Zustand.** You must rebuild caching, refetching and invalidation yourself. Use TanStack Query.
- **Using Context for data that changes often.** Every reader re-renders. Use a store with selectors.
- **Storing derived data.** If you can calculate it from other state, calculate it during render.
- **The same data in two places.** They drift apart. Keep one **source of truth**.
- **Lifting state "just in case".** Lift it when the need is real.
- **Filters that are not in the URL.** Users lose them on reload and cannot share the link.
- **`staleTime: 0` everywhere without thinking.** The app refetches more than it needs to. Set it per query.

## How to answer in the interview

_Q: How do you decide where a piece of state should live?_
A: First I ask where the data comes from. Server data goes into TanStack Query or a Server Component, because it needs caching and refetching. Data that should survive a reload or a shared link goes into the URL. Everything else starts as local state, and I move it up or into a store only when distant components really need it.

_Q: What problems does TanStack Query solve?_
A: It treats server data as a cache, not as normal state. It shares one request between components, shows cached data at once, and refetches in the background. It also handles loading and error states, retries, and invalidation after a mutation. Without it, teams usually rebuild all of this badly with `useEffect` and a global store.

_Q: Why is Context not a state management library?_
A: Context only passes a value down the tree. It has no selectors, so every component that reads it re-renders when the value changes. That is fine for values that rarely change, like the theme or the current user. For state that changes often, I use a store like Zustand, where each component subscribes to only the part it needs.

_Q: When do you choose Redux Toolkit over Zustand?_
A: I choose Redux Toolkit for a large team that needs strict structure, where every change is an action and easy to trace in the DevTools. It is also the natural choice if the app already uses Redux, with RTK Query for server data. For a new small or medium app, I prefer Zustand, because it has much less boilerplate. In both cases, server data stays in a query library, not in the store.

_Q: How do you do an optimistic update?_
A: An optimistic update shows the expected result before the server confirms it, so the UI feels instant. In React 19, I use `useOptimistic` inside an Action, and React goes back to the real state if the request fails. With TanStack Query, I update the cache in `onMutate`, and roll it back in `onError`. I use it only when failures are rare and easy to explain to the user.

_Q: Which state do you put in the URL?_
A: I put anything that describes what the user is looking at in the URL: search text, filters, sort order, page number and the selected tab. Then the user can reload, bookmark or share the link and see the same view. The back button also works as expected. Short-lived UI state, like an open dropdown, stays in local state.

_Q: What changes with React Server Components for state management?_
A: With Server Components, a page can load its data on the server and send ready HTML. So much of the server data never needs a client-side cache. I still use TanStack Query for data that changes while the user is on the page, like live lists or infinite scroll. Client state, like a cart or UI settings, works the same way as before.

## Words to know

| Term              | Meaning                                                                   |
| ----------------- | ------------------------------------------------------------------------- |
| Server state      | Data that the server owns, like orders or a profile.                      |
| Client state      | Data that only the browser knows, like an open menu.                      |
| Source of truth   | The one place where a piece of data officially lives.                     |
| Cache             | A stored copy of data that can be reused without asking the server again. |
| Stale data        | Cached data that may be out of date.                                      |
| Invalidation      | Marking cached data as old, so it is fetched again.                       |
| Selector          | A function that picks one part of a store for a component.                |
| Mutation          | A request that changes data on the server.                                |
| Optimistic update | Showing the expected result before the server confirms it.                |
| Boilerplate       | Repeated setup code that adds little value.                               |
| State colocation  | Keeping state in the lowest component that needs it.                      |
| Trade-off         | What you gain and what you give up with a choice.                         |
