# TypeScript: types vs interfaces, unions, generics, utility types

## In one line

TypeScript adds types to JavaScript, so the compiler finds many bugs before the code runs. The types disappear at runtime, so data from outside your code still needs checking.

## Why interviewers ask this

- Almost every frontend codebase, and many Node backends, use TypeScript today.
- Interviewers check that you model data well, for example with unions instead of many optional fields.
- They also want to see that you know the limits: `any`, unsafe `as` casts, and API data that does not match its type.

## Types and interfaces

Both describe the shape of an object. For most code, either is fine. Pick one style for the team.

| Feature                                   | `interface`               | `type`             |
| ----------------------------------------- | ------------------------- | ------------------ |
| Object shapes                             | Yes                       | Yes                |
| Extend another shape                      | `extends`                 | `&` (intersection) |
| Unions, like `'a' \| 'b'`                 | No                        | Yes                |
| Merge two declarations with the same name | Yes (declaration merging) | No, it is an error |

- A common convention: `interface` for object shapes and public APIs, `type` for unions and everything else.
- Declaration merging is how libraries let you add fields to their types, for example to `Window`.

## Unions and narrowing

A **union** type says a value is one of several types. **Narrowing** is how TypeScript finds out which one it is, from your checks.

### Discriminated unions

A **discriminated union** is a union of objects that share one field with a fixed value, like `status`. It is the best way to model state.

```ts
// Each state has exactly the fields that make sense for it
type RequestState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: Order[] }
  | { status: 'error'; error: string }

function render(state: RequestState) {
  switch (state.status) {
    case 'success':
      return state.data.length // TypeScript knows data exists here
    case 'error':
      return state.error
    default:
      return null
  }
}
```

- Compare this with `{ isLoading: boolean; data?: Order[]; error?: string }`. That type allows impossible states, like loading **and** error at the same time.
- Add an **exhaustive check**: in the `default` branch, assign the value to a variable of type `never`. If someone adds a new status, the compiler shows an error there.

### Ways to narrow

- `typeof x === 'string'`, `x instanceof Date`, `'field' in x`.
- Checking the shared field of a discriminated union.
- A **type guard**: a function that returns `value is User`. Since TypeScript 5.5, simple checks like `arr.filter((x) => x !== null)` narrow without writing a guard.

## any, unknown and never

| Type      | Meaning                                      | Use it when                                        |
| --------- | -------------------------------------------- | -------------------------------------------------- |
| `any`     | "Turn off checking"                          | Almost never. It spreads and hides bugs.           |
| `unknown` | "Could be anything, check before you use it" | Data from outside: JSON, `catch (err)`, user input |
| `never`   | "This can never happen"                      | Exhaustive checks, functions that always throw     |

## Generics

A **generic** is a type parameter, like `T`. It lets one function or component work with many types and still keep the exact type.

```ts
// T is filled in from the argument, so the return type stays exact
function first<T>(items: T[]): T | undefined {
  return items[0]
}
const n = first([1, 2, 3]) // number | undefined

// A constraint: T must have an id
function byId<T extends { id: string }>(items: T[], id: string): T | undefined {
  return items.find((item) => item.id === id)
}
```

### A generic React component

```tsx
// The type of `value` and `onChange` follows the type of the options
type SelectProps<T> = {
  options: T[]
  value: T
  getLabel: (option: T) => string
  onChange: (option: T) => void
}

function Select<T>({ options, value, getLabel, onChange }: SelectProps<T>) {
  return (
    <ul>
      {options.map((o) => (
        <li key={getLabel(o)} aria-selected={o === value} onClick={() => onChange(o)}>
          {getLabel(o)}
        </li>
      ))}
    </ul>
  )
}
```

Use generics when the type really flows from input to output. If `T` appears only once, you probably do not need it.

## Utility types

| Utility          | What it does                           | Example                            |
| ---------------- | -------------------------------------- | ---------------------------------- |
| `Partial<T>`     | All fields optional                    | A patch update                     |
| `Required<T>`    | All fields required                    | Config after defaults are applied  |
| `Pick<T, K>`     | Keep only some fields                  | `Pick<User, 'id' \| 'name'>`       |
| `Omit<T, K>`     | Remove some fields                     | `Omit<User, 'password'>`           |
| `Record<K, V>`   | An object with keys `K` and values `V` | `Record<Status, string>`           |
| `ReturnType<F>`  | The return type of a function          | The type of a store or a hook      |
| `Awaited<T>`     | The value inside a promise             | `Awaited<ReturnType<typeof load>>` |
| `NonNullable<T>` | Remove `null` and `undefined`          |                                    |

If a type needs three nested utilities, write a clear named type instead.

## `as const` and `satisfies`

```ts
// as const keeps exact values. satisfies checks the shape but keeps those exact values.
const ROLES = ['admin', 'editor', 'viewer'] as const
type Role = (typeof ROLES)[number] // 'admin' | 'editor' | 'viewer'

const routes = {
  home: '/',
  orders: '/orders',
} satisfies Record<string, `/${string}`>
routes.orders // type is '/orders', not just string
```

- `as const` makes values read-only and keeps the exact literal types. It is a good replacement for `enum`.
- `satisfies` checks that a value matches a type, without making the value's type wider.
- `as` (a type assertion) is different. It tells the compiler "trust me", with no check. Use it rarely.

## Typing React

```tsx
// Props, children, events, and React 19's ref as a normal prop
type ButtonProps = React.ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary'
}

function Button({ variant = 'primary', ...props }: ButtonProps) {
  return <button className={variant} {...props} />
}

function SearchBox({ ref }: { ref?: React.Ref<HTMLInputElement> }) {
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => console.log(e.target.value)
  return <input ref={ref} onChange={onChange} />
}
```

- `React.ComponentProps<'button'>` gives you every normal button prop, so your component accepts them too.
- Use `React.ReactNode` for `children`.
- In React 19, `ref` is a normal prop, so you type it like any other prop.

## Types vanish at runtime

TypeScript checks your code, not your data. When the code runs, all types are gone.

- An API can return data that does not match your `Order` type. TypeScript cannot see that.
- So validate data at the **boundaries**: API responses, `localStorage`, URL params and forms.
- A schema library like **Zod** does both jobs: it checks the data at runtime and gives you the TypeScript type.

```mermaid
flowchart LR
  API["API response: unknown"] --> Check["Zod schema checks it"]
  Check -- "valid" --> Typed["Typed Order in your code"]
  Check -- "invalid" --> Err["Clear error at the boundary"]
```

```ts
// One schema gives runtime validation and the static type
const OrderSchema = z.object({ id: z.string(), total: z.number().nonnegative() })
type Order = z.infer<typeof OrderSchema>

const order: Order = OrderSchema.parse(await response.json()) // throws on bad data
```

## Strict settings

- Turn on `"strict": true`. It includes `strictNullChecks`, which catches most `undefined` bugs.
- Consider `noUncheckedIndexedAccess`. Then `arr[0]` has the type `T | undefined`, which matches reality.
- Run `tsc --noEmit` in CI. Vite and most bundlers only **remove** types, they do not check them.

## TypeScript in 2026

- **Node.js runs `.ts` files directly** (Node 22.18+ and 23.6+). It only strips the types, so it cannot run code that needs real compilation, like `enum` or `namespace`.
- The `erasableSyntaxOnly` option warns you about such code. This is another reason to prefer unions and `as const` over `enum`.
- Microsoft is moving the TypeScript compiler from JavaScript to Go (planned as TypeScript 7). Early versions type-check about 10 times faster.

## Common mistakes

- **Using `any`.** It switches off checking and spreads to other code. Use `unknown` and narrow it.
- **Using `as` to silence an error.** The bug stays, it just moves to runtime. Use a type guard or fix the type.
- **Trusting API data because it has a type.** Validate it at the boundary.
- **Many optional fields instead of a union.** The type allows impossible states.
- **Annotating everything.** Let TypeScript infer local variables. Annotate function inputs, public APIs and return types of exported functions.
- **Using `enum` by default.** Unions of string literals are simpler and work with type stripping.
- **Not running the type checker in CI.** The bundler alone does not check types.

## How to answer in the interview

_Q: When do you use `interface` and when `type`?_
A: Both work for object shapes, so for most code it is a team convention. I use `interface` for object shapes and public APIs, because it can be extended and merged. I use `type` for unions, function types and mapped types, because `interface` cannot express those. The important thing is to be consistent across the codebase.

_Q: What is a discriminated union, and why is it useful?_
A: It is a union of object types that share one field with a fixed value, like `status: 'loading'` or `status: 'error'`. When I check that field, TypeScript narrows to the exact type, so I can only read fields that exist in that state. It prevents impossible states, like loading and error at the same time. With an exhaustive check using `never`, the compiler also tells me when a new state is not handled.

_Q: What is the difference between `any` and `unknown`?_
A: Both can hold any value. With `any`, TypeScript stops checking, so I can call anything on it and the errors appear at runtime. With `unknown`, I must narrow the value first, for example with `typeof` or a Zod schema. So I use `unknown` for external data and `catch` errors, and I avoid `any`.

_Q: How do you make sure API data matches your types?_
A: TypeScript types disappear at runtime, so the compiler cannot check data from the network. I validate the data at the boundary with a schema library like Zod. The same schema gives me the TypeScript type with `z.infer`, so there is only one source of truth. If the data is wrong, I get a clear error at the boundary instead of a strange bug later.

_Q: What does `satisfies` do, and how is it different from `as`?_
A: `satisfies` checks that a value matches a type, but keeps the value's own, more exact type. So a config object is checked, and I still get the exact keys and literal values. `as` is a type assertion with no real check, so it can hide bugs. I use `satisfies` often and `as` only when I know more than the compiler, for example after a runtime check.

_Q: When are generics a good idea?_
A: Generics are useful when a type flows from the input to the output, like a `first<T>` function or a reusable `Select` component. They keep the exact type instead of falling back to `unknown` or `any`. If the type parameter is used only once, it adds complexity without value. I also add constraints with `extends`, so the function can safely use the fields it needs.

_Q: How do you type a React component's props?_
A: I write a props type with the fields the component needs, and use `React.ReactNode` for `children`. For components that wrap a native element, I extend `React.ComponentProps<'button'>`, so all normal button props work. For events I use types like `React.ChangeEvent<HTMLInputElement>`. In React 19, `ref` is a normal prop, so I type it as `React.Ref<HTMLInputElement>`.

## Words to know

| Term                  | Meaning                                                              |
| --------------------- | -------------------------------------------------------------------- |
| Type annotation       | Writing a type explicitly, like `count: number`.                     |
| Type inference        | TypeScript working out a type by itself.                             |
| Union type            | A value that is one of several types.                                |
| Narrowing             | TypeScript finding a more exact type from your checks.               |
| Discriminated union   | A union of objects with one shared field that tells them apart.      |
| Type guard            | A check or function that narrows a type.                             |
| Generic               | A type parameter, like `T`, that is filled in when the code is used. |
| Utility type          | A built-in type that transforms another type, like `Partial<T>`.     |
| Type assertion (`as`) | Telling the compiler a type, without a check.                        |
| Boundary              | The place where outside data enters your code.                       |
| Type stripping        | Removing types without checking them, so the code can run.           |
| Trade-off             | What you gain and what you give up with a choice.                    |
