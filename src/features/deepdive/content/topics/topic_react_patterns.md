# Patterns: HOC, render props, compound components, controlled vs uncontrolled

## In one line

React patterns are standard ways to share behaviour between components and to design component APIs. Custom hooks replaced most of the old patterns, but compound components and controlled inputs are still used everywhere.

## Why interviewers ask this

- Large codebases still contain higher-order components and render props. You must read and change them safely.
- Designing a reusable component, like Tabs or a Select, is a common senior task and a common interview exercise.
- Forms are in every app. Interviewers want to see that you know who owns a form value, and how React 19 Actions change forms.

## The patterns at a glance

| Pattern                     | Problem it solves                                  | Today                                       |
| --------------------------- | -------------------------------------------------- | ------------------------------------------- |
| Higher-order component      | Add behaviour to many components                   | Mostly replaced by custom hooks             |
| Render props                | Let the caller decide what to render with the data | Mostly replaced by custom hooks             |
| Custom hook                 | Share stateful logic                               | The default choice                          |
| Compound components         | Several parts that work together as one component  | Still the best fit (Tabs, Select, Menu)     |
| Composition with `children` | Avoid passing props through many levels            | Very common, often the simplest fix         |
| Controlled vs uncontrolled  | Decide who owns a form value: React or the DOM     | Both are common, plus React 19 form Actions |

## Higher-order components

A **higher-order component (HOC)** is a function that takes a component and returns a new one. The new component has extra props or behaviour.

```jsx
// An HOC that adds the window width to any component
function withWindowWidth(Component) {
  return function WithWindowWidth(props) {
    const width = useWindowWidth()
    return <Component {...props} windowWidth={width} />
  }
}

const ResponsiveTable = withWindowWidth(Table)
```

- You still see HOCs in older code, for example Redux `connect()`. `memo(Component)` is also an HOC.
- Problems: each HOC adds a wrapper to the component tree, props can clash by name, and TypeScript types get complicated.
- Today, you call the hook directly: `const width = useWindowWidth()`.

## Render props

A **render prop** is a prop whose value is a function. The component calls that function with its data, and the caller decides what to show.

```jsx
// The caller decides how to show the mouse position
function MouseTracker({ children }) {
  const [pos, setPos] = useState({ x: 0, y: 0 })
  return <div onMouseMove={(e) => setPos({ x: e.clientX, y: e.clientY })}>{children(pos)}</div>
}

function App() {
  return (
    <MouseTracker>
      {({ x, y }) => (
        <p>
          Mouse at {x}, {y}
        </p>
      )}
    </MouseTracker>
  )
}
```

- Libraries still use render props when they need to control **where** your content goes. An example is react-hook-form's `Controller`.
- Deep nesting of render props is hard to read. A custom hook is usually simpler.

## Custom hooks: the default way to share logic

- A custom hook shares **logic**, not state. Each component that calls it gets its own state.
- It adds nothing to the component tree, and TypeScript types stay simple.
- Rule: if you are about to write an HOC or a render prop just to share logic, write a hook instead.

## Compound components

**Compound components** are a group of components that share state through context. The parent owns the state, and the parts read it. The user of the component composes the parts in their own markup.

```jsx
// Usage: the parts read as one component
<Tabs defaultValue="profile">
  <Tabs.List>
    <Tabs.Tab value="profile">Profile</Tabs.Tab>
    <Tabs.Tab value="billing">Billing</Tabs.Tab>
  </Tabs.List>
  <Tabs.Panel value="profile">Profile form</Tabs.Panel>
  <Tabs.Panel value="billing">Billing details</Tabs.Panel>
</Tabs>
```

```jsx
// The parent owns the state and shares it through context (React 19 syntax)
const TabsContext = createContext(null)

function Tabs({ defaultValue, children }) {
  const [active, setActive] = useState(defaultValue)
  return <TabsContext value={{ active, setActive }}>{children}</TabsContext>
}

function Tab({ value, children }) {
  const { active, setActive } = use(TabsContext)
  return (
    <button role="tab" aria-selected={active === value} onClick={() => setActive(value)}>
      {children}
    </button>
  )
}
// Tabs.List, Tabs.Panel and the keyboard handling follow the same idea
```

```mermaid
flowchart TD
  Tabs["Tabs: owns the active tab"] --> Ctx["TabsContext"]
  Ctx --> Tab["Tabs.Tab reads and sets it"]
  Ctx --> Panel["Tabs.Panel reads it"]
  Tab -- "click" --> Tabs
```

- The user can change the order and add their own markup between the parts.
- Libraries like Radix UI and shadcn/ui use this pattern. They also add keyboard support and ARIA attributes for you.
- Throw a clear error if a part is used outside its parent, for example `Tabs.Tab must be inside Tabs`.

## Composition with `children`

Sometimes a prop goes through four levels of components that do not use it. This is **prop drilling**. Before you add context, try passing **elements** instead.

```jsx
// The page passes the ready-made avatar down, so Layout never needs `user`
<Layout header={<Header avatar={<Avatar user={user} />} />}>
  <Dashboard />
</Layout>
```

- The components in the middle stay simple and reusable.
- This also helps performance. Children passed as props do not re-render when the parent's own state changes.

## Controlled and uncontrolled inputs

| Type             | Who owns the value | How you read it                | Good for                                          |
| ---------------- | ------------------ | ------------------------------ | ------------------------------------------------- |
| **Controlled**   | React state        | The state variable             | Live validation, inputs that depend on each other |
| **Uncontrolled** | The DOM            | A ref, or `FormData` on submit | Simple forms, large forms, file inputs            |

```jsx
// Controlled: React state is the single source of truth
function ControlledEmail() {
  const [email, setEmail] = useState('')
  return <input value={email} onChange={(e) => setEmail(e.target.value)} />
}

// Uncontrolled: the DOM keeps the value until submit
function UncontrolledEmail() {
  return <input name="email" defaultValue="" />
}
```

- A controlled input re-renders on every key press. That is fine for most forms, but large forms can feel slow.
- react-hook-form uses uncontrolled inputs for speed, and gives you validation on top.
- Do not switch an input between the two modes. `value={undefined}` makes it uncontrolled, and React warns when it later gets a value.

### Forms with React 19 Actions

In React 19, a `<form>` can take a function as its `action`. React calls it with the form data and tracks the pending state.

```jsx
// React 19: the form calls an async Action, and useActionState keeps the result
function SubscribeForm() {
  const [state, formAction, isPending] = useActionState(async (prev, formData) => {
    const result = await subscribe(formData.get('email'))
    return result.ok ? { message: 'Subscribed' } : { error: result.error }
  }, {})

  return (
    <form action={formAction}>
      <input name="email" type="email" required />
      <button disabled={isPending}>Subscribe</button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  )
}
```

- The inputs are uncontrolled. React resets them after the Action succeeds.
- A child component can read the form's pending state with `useFormStatus`.
- `useOptimistic` shows the expected result right away, while the request is still running (see State management).

## Error boundaries

An **error boundary** catches errors during render in the components below it. It shows a fallback UI instead of a blank page.

- It must still be a class component, or you use the `react-error-boundary` library.
- It does not catch errors in event handlers or async code. Handle those with `try` / `catch`.
- Place boundaries around independent parts, like a widget or a route, so one error does not break the whole page.

## Common mistakes

- **Writing a new HOC or render prop to share logic.** A custom hook is simpler and easier to type.
- **Adding context for every shared value.** First try composition with `children`.
- **Compound components without a clear error.** Using a part outside its parent fails in a confusing way.
- **Switching an input from uncontrolled to controlled.** Start with `''`, not `undefined`.
- **Copying props into state.** The state does not update when the prop changes. Use the prop, or a `key` to reset.
- **One error boundary for the whole app.** One small error replaces the whole page with a fallback.
- **Building Tabs or a Select from scratch.** Keyboard support and accessibility are easy to get wrong. Use a tested library when you can.

## How to answer in the interview

_Q: What is a higher-order component, and why do we use them less today?_
A: An HOC is a function that takes a component and returns a new one with extra props or behaviour. Redux `connect()` is a well-known example. We use them less because each one adds a wrapper to the tree, and props from different HOCs can clash. A custom hook shares the same logic with no wrapper and simpler TypeScript types.

_Q: When would you still use a render prop?_
A: I use a render prop when a component must decide where or when the caller's content appears. Examples are a virtualized list that renders only visible rows, or react-hook-form's `Controller`. For simple logic sharing, I use a custom hook instead. Deeply nested render props are hard to read.

_Q: How would you build a reusable Tabs component?_
A: I use the compound component pattern. The `Tabs` parent owns the active tab and shares it through context, and `Tab` and `Panel` read from that context. The user composes the parts in their own markup. I also add the ARIA roles and arrow-key support, or I build on a library like Radix that already has them.

_Q: Controlled or uncontrolled inputs: which do you choose?_
A: A controlled input keeps its value in React state, so I can validate on every key press and connect fields. An uncontrolled input keeps the value in the DOM, and I read it on submit. For most forms I use react-hook-form, which uses uncontrolled inputs for speed and adds validation. In React 19, simple forms can also use a form Action and read the values from `FormData`.

_Q: What did React 19 change for forms?_
A: A `<form>` can now take an async function as its `action`. React calls it with the `FormData`, tracks the pending state, and resets the inputs after success. `useActionState` keeps the result, like an error message, and `useFormStatus` gives the pending state to child components. With `useOptimistic`, I can show the result before the server answers.

_Q: How do you avoid prop drilling?_
A: First I try composition: I pass ready-made elements through `children` or other props, so the middle components never see the data. If many distant components really need the same value, I use context. For data that changes often, I use a store like Zustand with selectors. The goal is to keep middle components simple and avoid extra re-renders.

_Q: What is an error boundary, and where do you put it?_
A: An error boundary catches errors during render in its children and shows a fallback instead of a blank page. It does not catch errors in event handlers or async code, so I handle those with `try` / `catch`. I put boundaries around routes and independent widgets. Then one broken widget does not take down the whole page, and I log the error to our monitoring tool.

## Words to know

| Term                   | Meaning                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| Higher-order component | A function that takes a component and returns a new, extended one.    |
| Render prop            | A prop that is a function. The component calls it to render content.  |
| Custom hook            | A function starting with `use` that shares logic between components.  |
| Compound components    | Several components that share state through context and work as one.  |
| Composition            | Building UI by passing components or elements into other components.  |
| Prop drilling          | Passing a prop through many levels that do not use it.                |
| Controlled input       | An input whose value lives in React state.                            |
| Uncontrolled input     | An input whose value lives in the DOM.                                |
| Action                 | An async function passed to a form or a transition (React 19).        |
| Optimistic update      | Showing the expected result before the server confirms it.            |
| Error boundary         | A component that catches render errors below it and shows a fallback. |
| Trade-off              | What you gain and what you give up with a choice.                     |
