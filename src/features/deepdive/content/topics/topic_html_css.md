# HTML & CSS: semantic HTML, box model, flexbox, grid, responsive design

## In one line

HTML describes what each part of the page **is**. CSS decides how it **looks** and where it goes, on every screen size.

## Why interviewers ask this

- Every React component ends up as HTML and CSS. Bad markup breaks accessibility, SEO and keyboard use.
- Layout bugs are very common: an element that will not center, a modal behind another element, text that overflows its box.
- Interviewers want to see that you choose the right element and the right layout tool, instead of adding CSS until it looks right.

## Semantic HTML

**Semantic HTML** means you use the element that matches the meaning of the content. A screen reader, a search engine and the browser all understand the page better.

| Element                | Use it for                                                    |
| ---------------------- | ------------------------------------------------------------- |
| `<header>`, `<footer>` | The top and bottom parts of a page or a section               |
| `<nav>`                | A group of main navigation links                              |
| `<main>`               | The main content. Only one per page                           |
| `<article>`            | Content that makes sense on its own, like a post or a product |
| `<section>`            | A themed part of the page, with a heading                     |
| `<button>`             | An action on the current page (submit, open, delete)          |
| `<a href>`             | Navigation to another page or place                           |
| `<label>`              | The visible name of a form field                              |
| `<h1>` to `<h6>`       | Headings, in order, without skipping levels                   |

### Why `<button>` and not `<div onClick>`

- A `<button>` can be reached with the Tab key and pressed with Enter or Space.
- A screen reader announces it as a button.
- A `<div>` does none of this. You would have to add `tabindex`, a `role`, and keyboard handlers yourself.

```html
<!-- Native elements give you keyboard support and meaning for free -->
<nav aria-label="Main">
  <a href="/orders">Orders</a>
</nav>
<main>
  <h1>Orders</h1>
  <label for="search">Search orders</label>
  <input id="search" type="search" />
  <button type="button">Export</button>
</main>
```

### Native elements you should know

- **`<dialog>`** with `showModal()` opens a real modal. It keeps keyboard focus inside, closes on Escape, and appears above everything else.
- The **`popover`** attribute makes menus and tooltips that close when you click outside. It is supported in all modern browsers.
- **`<details>` and `<summary>`** make an open/close section with no JavaScript.

## How CSS decides which rule wins

When two rules set the same property on the same element, the **cascade** picks the winner. It checks these steps in order:

1. **Importance:** `!important` beats normal declarations.
2. **Cascade layers:** with `@layer`, a later layer beats an earlier one. Styles outside any layer beat all layered styles.
3. **Specificity:** the more specific selector wins.
4. **Order:** if all else is equal, the rule that comes last wins.

### Specificity

| Selector                     | Specificity (id, class, element) |
| ---------------------------- | -------------------------------- |
| `p`                          | 0, 0, 1                          |
| `.card p`                    | 0, 1, 1                          |
| `.card .title:hover`         | 0, 3, 0                          |
| `#checkout .button`          | 1, 1, 0                          |
| `:where(.card) p`            | 0, 0, 1 (`:where` counts as 0)   |
| `style="..."` on the element | Beats all selectors              |

- Compare from left to right. One ID beats any number of classes.
- Keep specificity low and flat. Then you rarely need `!important`.
- Some properties, like `color` and `font-family`, are **inherited** from the parent. Most layout properties, like `margin` and `border`, are not.

## The box model

Every element is a rectangular box with four layers.

```mermaid
flowchart TB
  subgraph Margin["Margin: space outside the border"]
    subgraph Border["Border"]
      subgraph Padding["Padding: space inside the border"]
        Content["Content: text or children"]
      end
    end
  end
```

- By default (`box-sizing: content-box`), `width` sets only the content. Padding and border are added on top, so the box is wider than you asked.
- With `box-sizing: border-box`, `width` includes padding and border. Most projects set this on every element.
- **Margin collapsing:** the vertical margins of two block elements next to each other merge into one, equal to the larger margin. This does not happen inside flex or grid containers.

### Display types

| `display`      | Behaviour                                                               |
| -------------- | ----------------------------------------------------------------------- |
| `block`        | Starts on a new line and takes the full width. Example: `<div>`, `<p>`. |
| `inline`       | Flows inside text. Ignores `width`, `height` and vertical margins.      |
| `inline-block` | Flows inside text, but respects `width` and `height`.                   |
| `flex`, `grid` | The element becomes a layout container for its children.                |
| `none`         | The element is removed from the layout and the accessibility tree.      |

## Positioning and stacking

| `position` | Placed relative to                                     | Stays in the normal flow? |
| ---------- | ------------------------------------------------------ | ------------------------- |
| `static`   | Normal flow (the default)                              | Yes                       |
| `relative` | Its own normal position                                | Yes                       |
| `absolute` | The nearest ancestor that is positioned (not `static`) | No                        |
| `fixed`    | The viewport (the visible window)                      | No                        |
| `sticky`   | Normal flow, until it reaches an edge while you scroll | Yes                       |

### Why `z-index` sometimes does not work

- `z-index` only compares elements inside the same **stacking context**. A stacking context is a group of elements that is layered as one unit.
- `opacity` below 1, `transform`, `filter`, and a positioned element with a `z-index` all create a new stacking context.
- So a child with `z-index: 9999` cannot rise above an element outside its parent's stacking context. For modals, use `<dialog>` or a portal, which place the element above the rest of the page.

## Flexbox

**Flexbox** lays out items in **one direction**: a row or a column. The direction you choose is the **main axis**. The other direction is the **cross axis**.

```css
/* A header: logo on the left, links on the right, all vertically centered */
.header {
  display: flex;
  justify-content: space-between; /* main axis (horizontal) */
  align-items: center; /* cross axis (vertical) */
  gap: 1rem;
}
.search {
  flex: 1; /* take all the free space */
  min-width: 0; /* allow it to shrink below its content */
}
```

- `flex: 1` means "grow to fill the free space, shrink if needed".
- Flex items will not shrink below their content size by default. Add `min-width: 0` when long text overflows.
- Use `gap` for space between items, instead of margins on each item.

## Grid

**Grid** lays out items in **two directions** at once: rows and columns.

```css
/* A card list: as many 220px+ columns as fit, with no media queries */
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1.5rem;
}
```

- `fr` is a share of the free space. `1fr 2fr` gives the second column twice the space.
- `grid-template-areas` lets you name parts of a page layout, like `"sidebar main"`.
- **Subgrid** lets nested elements line up with the parent's grid. It is supported in all modern browsers.

### Flexbox or grid?

| Question                                               | Use     |
| ------------------------------------------------------ | ------- |
| Items in one row or one column (navbar, button group)  | Flexbox |
| Size depends mostly on the content                     | Flexbox |
| Rows **and** columns must line up (page layout, cards) | Grid    |
| You design the layout first, then place content        | Grid    |

You often use both: grid for the page, flexbox inside each part.

## Responsive design

**Responsive design** means one page works well on a phone, a tablet and a large screen.

- Add the viewport tag: `<meta name="viewport" content="width=device-width, initial-scale=1">`. Without it, phones show a zoomed-out desktop page.
- Write **mobile-first** CSS: the base styles are for small screens, and `@media (min-width: ...)` adds styles for larger screens.
- Use relative units. `rem` follows the user's font size setting. `%`, `vw` and `dvh` follow the screen size.
- Use `clamp()` for sizes that grow smoothly: `font-size: clamp(1rem, 2.5vw, 1.5rem)`.
- Serve the right image size with `srcset` and `sizes`.

### Container queries

A media query looks at the **screen**. A **container query** looks at the size of the **parent element**. So the same component can adapt when it sits in a narrow sidebar or a wide main area.

```css
/* The card changes its layout based on its container, not the screen */
.card-wrapper {
  container-type: inline-size;
}

@container (min-width: 400px) {
  .card {
    display: grid;
    grid-template-columns: 120px 1fr;
  }
}
```

### Respect user settings

- `@media (prefers-reduced-motion: reduce)` turns off large animations for people who get motion sickness.
- `@media (prefers-color-scheme: dark)` follows the system's dark mode.

## CSS performance

- Animate only `transform` and `opacity`. The browser can move these on the GPU without a new **layout**, which is the step that calculates every box's size and position.
- Animating `width`, `height`, `top` or `left` runs layout on every frame. This causes **jank**, which is a visible stutter.
- `content-visibility: auto` lets the browser skip rendering long sections that are off screen.
- Avoid very deep, complex selectors on large pages. They make style calculation slower.

## Common mistakes

- **Using `<div>` with a click handler instead of `<button>`.** Keyboard and screen reader users cannot use it.
- **Fighting specificity with `!important`.** It starts a war of overrides. Lower the specificity instead.
- **Forgetting `box-sizing: border-box`.** Boxes end up wider than their `width`.
- **Raising `z-index` higher and higher.** The real problem is usually a stacking context.
- **Using fixed pixel widths.** The layout breaks on small screens. Use `%`, `fr`, `minmax()` and `max-width`.
- **Missing the viewport meta tag.** The page looks tiny on phones.
- **Animating layout properties.** Animate `transform` and `opacity` instead.

## How to answer in the interview

_Q: Why does semantic HTML matter?_
A: Semantic elements tell the browser, screen readers and search engines what each part of the page is. A `<button>` works with the keyboard and is announced as a button, but a `<div>` with a click handler is not. So semantic HTML gives you accessibility almost for free, and it also helps SEO. In code reviews I check for clickable divs and for skipped heading levels.

_Q: Explain the box model._
A: Every element is a box with content, padding, border and margin, from the inside out. With the default `content-box`, the `width` is only the content, so padding and border make the box bigger. With `border-box`, the `width` includes padding and border, which is much easier to reason about. That is why I set `border-box` on every element in a project.

_Q: How does CSS decide which rule wins?_
A: The cascade checks importance first, then cascade layers, then specificity, and finally source order. For specificity, IDs beat classes, and classes beat element selectors. If everything is equal, the last rule wins. I keep specificity low, for example one class per selector, so I rarely need `!important`.

_Q: When do you use flexbox and when grid?_
A: Flexbox is for layout in one direction, like a navbar or a row of buttons, where the content decides the size. Grid is for two directions, when rows and columns must line up, like a page layout or a card list. I often combine them, with grid for the page and flexbox inside each part. For a card list, `repeat(auto-fit, minmax(...))` gives a responsive grid without media queries.

_Q: Why might `z-index: 9999` not put an element on top?_
A: `z-index` only works inside the same stacking context. Properties like `transform`, `opacity` below 1, or a positioned parent with a `z-index` create a new stacking context. So the element is on top only inside its parent's group, and the whole group sits below something else. For modals, I use `<dialog>` or a portal so the element is not trapped.

_Q: How do you build a responsive layout?_
A: I start mobile-first, so the base CSS is for small screens, and I add `min-width` media queries for larger ones. I use flexible units like `rem`, `%` and `fr`, and `clamp()` for font sizes. For reusable components I use container queries, because a component should adapt to its container, not the whole screen. I test with the browser's device mode and on a real phone.

_Q: What is the difference between a media query and a container query?_
A: A media query checks the size of the screen or viewport. A container query checks the size of a parent element. So with container queries, the same card can show a compact layout in a sidebar and a wide layout in the main area. This makes components really reusable, and all modern browsers support it.

## Words to know

| Term             | Meaning                                                               |
| ---------------- | --------------------------------------------------------------------- |
| Semantic HTML    | Using the element that matches the meaning of the content.            |
| Cascade          | The rules CSS uses to pick the winning style.                         |
| Specificity      | A score for how exact a selector is. The higher score wins.           |
| Cascade layers   | Named groups of styles (`@layer`) with a fixed order of priority.     |
| Box model        | Content, padding, border and margin around every element.             |
| Stacking context | A group of elements that is layered as one unit for `z-index`.        |
| Main axis        | The direction a flex container lays out its items.                    |
| `fr` unit        | A share of the free space in a grid.                                  |
| Viewport         | The visible area of the page in the browser window.                   |
| Mobile-first     | Writing base CSS for small screens and adding styles for larger ones. |
| Container query  | A style rule based on the size of a parent element.                   |
| Layout           | The browser step that calculates the size and position of every box.  |
| Jank             | A visible stutter when the page cannot draw frames fast enough.       |
| Trade-off        | What you gain and what you give up with a choice.                     |
