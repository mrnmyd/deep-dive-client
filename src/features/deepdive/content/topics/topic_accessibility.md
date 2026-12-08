# Accessibility: WCAG, ARIA, semantic HTML, keyboard navigation, screen readers

## In one line

Accessibility (often written **a11y**) means everyone can use your app. That includes keyboard-only users, screen reader users, and people with low vision or other disabilities. Most of it comes from correct HTML, and you check it with tools **and** by hand.

## Why interviewers ask this

- In many countries accessibility is a legal requirement. In the EU, the European Accessibility Act has applied to many digital products since June 2025.
- Inaccessible components are a common and expensive bug: a modal that traps no focus, or a custom dropdown nobody can use with a keyboard.
- Interviewers check that you build accessible components by default, not as a fix at the end.

## WCAG: the standard

**WCAG** (Web Content Accessibility Guidelines) is the standard that most laws refer to. The current version is **WCAG 2.2**, from October 2023.

It has four principles, often remembered as **POUR**:

| Principle          | Meaning                                       | Example                                |
| ------------------ | --------------------------------------------- | -------------------------------------- |
| **Perceivable**    | Users can see or hear the content             | Alt text, captions, enough contrast    |
| **Operable**       | Users can use every control                   | Keyboard access, enough time, no traps |
| **Understandable** | Users understand the content and the controls | Clear labels, helpful error messages   |
| **Robust**         | It works with assistive technology            | Valid HTML, correct names and roles    |

- Each rule has a level: **A** (minimum), **AA** (the usual legal target) and **AAA** (highest).
- Some newer AA rules in WCAG 2.2: focused elements must not be hidden behind sticky headers, click targets must be at least 24 × 24 CSS pixels, and dragging must have a non-drag alternative.

## Semantic HTML first

Native HTML elements already have a **role**, a **name** and **keyboard support**. Screen readers understand them.

- Use `<button>` for actions and `<a href>` for navigation. They work with Tab, Enter and Space.
- Use real headings in order (`<h1>` then `<h2>`). Screen reader users jump between headings to scan a page.
- Use landmarks: `<header>`, `<nav>`, `<main>`, `<footer>`. Users jump between them too.
- Every form field needs a `<label>`. A placeholder is not a label, because it disappears when the user types.

## ARIA: only when HTML is not enough

**ARIA** (Accessible Rich Internet Applications) is a set of HTML attributes. They tell assistive technology what a custom element is and what state it is in.

The first rule of ARIA: **do not use ARIA if a native element does the job.** ARIA changes only what screen readers announce. It does not add keyboard support.

| Attribute             | What it does                                                       |
| --------------------- | ------------------------------------------------------------------ |
| `role`                | Says what the element is, like `role="tab"` or `role="dialog"`     |
| `aria-label`          | Gives a name directly, like `aria-label="Close"` on an icon button |
| `aria-labelledby`     | Uses the text of another element as the name                       |
| `aria-describedby`    | Adds extra description, like a hint or an error message            |
| `aria-expanded`       | Says if a menu or section is open                                  |
| `aria-current="page"` | Marks the current link in a navigation                             |
| `aria-live`           | Announces changes in a region, like a toast or a result count      |
| `aria-hidden="true"`  | Hides an element from screen readers only                          |

```html
<!-- An icon button needs a name; the error is linked to its field -->
<button type="button" aria-label="Close dialog">
  <svg aria-hidden="true">...</svg>
</button>

<label for="email">Email</label>
<input id="email" type="email" aria-invalid="true" aria-describedby="email-error" />
<p id="email-error">Enter an email like name@example.com</p>
```

## Keyboard navigation

Everything you can do with a mouse must also work with a keyboard.

- **Tab** and **Shift+Tab** move between controls. Enter and Space activate them. Arrow keys move inside a widget, like tabs or a menu.
- The **focus** must always be visible. Never remove the outline without a clear replacement. `:focus-visible` shows it for keyboard users only.
- The Tab order should follow the visual order. Avoid positive `tabindex` values.
- Add a **skip link** at the top of the page: "Skip to main content".

### Focus in modals

```mermaid
flowchart LR
  Open["User opens the modal"] --> Move["Focus moves into the modal"]
  Move --> Trap["Tab stays inside the modal"]
  Trap --> Close["Escape or Close button"]
  Close --> Back["Focus returns to the button that opened it"]
```

- The native `<dialog>` element with `showModal()` does most of this for you. The rest of the page becomes **inert**, which means it cannot be focused or clicked.
- For your own components, the `inert` attribute makes a part of the page unreachable, for example the page behind a drawer.

## Screen readers

A **screen reader** reads the page out loud, or shows it on a braille display. Common ones are NVDA and JAWS on Windows, and VoiceOver on Mac and iPhone.

- It reads the **accessibility tree**: the browser's view of the page, with each element's role, name and state.
- Every image needs `alt` text. Decorative images get `alt=""`, so the screen reader skips them.
- Announce dynamic changes with a **live region**. `role="status"` waits until the user is idle, and `role="alert"` interrupts.
- The live region must already be in the page before its text changes. A new element that appears with text inside is often not announced.

### Hiding content

| Technique                  | Visible on screen | Read by screen readers |
| -------------------------- | ----------------- | ---------------------- |
| `display: none` / `hidden` | No                | No                     |
| `aria-hidden="true"`       | Yes               | No                     |
| Visually hidden CSS class  | No                | Yes                    |

The visually hidden class is used for text like "(opens in a new tab)" that only screen reader users need.

## Colour and contrast

- Normal text needs a contrast ratio of at least **4.5:1** with its background. Large text needs **3:1**.
- Controls, icons and focus outlines need at least **3:1** against what is next to them.
- Do not use colour alone to show meaning. A red border for an error also needs a text message or an icon.

## Motion

- Respect `prefers-reduced-motion`. Turn off large movements, parallax and auto-playing animations for those users.
- Content that moves or updates by itself, like a carousel, needs a way to pause it.

## Testing accessibility

| Method                         | Finds                                                     |
| ------------------------------ | --------------------------------------------------------- |
| `eslint-plugin-jsx-a11y`       | Missing alt text, wrong ARIA, click handlers on divs      |
| axe (DevTools, Playwright, CI) | Contrast, missing names, invalid ARIA, duplicate ids      |
| Testing Library `getByRole`    | Tests fail if an element has no correct role and name     |
| Keyboard-only walk-through     | Focus order, traps, invisible focus, unreachable controls |
| A real screen reader           | Confusing announcements, missing context, live regions    |

Automated tools find only part of the problems, often quoted as about a third to a half. Keyboard and screen reader checks by a person are still needed.

## Common mistakes

- **A `<div>` with a click handler instead of a `<button>`.** No keyboard access and no role.
- **Removing the focus outline.** Keyboard users cannot see where they are.
- **Icon buttons with no name.** The screen reader says only "button".
- **Placeholder text instead of a label.** It disappears and often has low contrast.
- **Too much ARIA.** A wrong role is worse than no role. Use native elements first.
- **Modals that do not manage focus.** Focus stays behind the modal, or is lost when it closes.
- **Testing only with automated tools.** They miss many real problems.

## How to answer in the interview

_Q: How do you make sure a new feature is accessible?_
A: I start with semantic HTML, because native elements already have roles, names and keyboard support. For custom widgets, I follow the ARIA patterns for that widget, or I use a library like Radix that already does. In CI, I run axe and the jsx-a11y lint rules, and my tests find elements with `getByRole`. Before release, I do a keyboard-only check and a quick screen reader check.

_Q: When should you use ARIA?_
A: Only when a native HTML element cannot do the job, for example for a tab list or a combobox. The first rule of ARIA is to prefer native elements, because ARIA only changes what is announced. It does not add keyboard support, so I must add that myself. A wrong ARIA role is worse than none, because it gives screen reader users false information.

_Q: How do you build an accessible modal?_
A: I use the native `<dialog>` element with `showModal()`, because it handles most of the work. Focus moves into the dialog, Tab stays inside, Escape closes it, and the page behind becomes inert. The dialog needs a name, usually with `aria-labelledby` pointing to its heading. When it closes, focus must go back to the button that opened it.

_Q: What is the difference between `aria-label`, `aria-labelledby` and `aria-describedby`?_
A: `aria-label` gives an element a name directly as a string, which is useful for icon buttons. `aria-labelledby` uses the text of another element as the name, so the visible text and the name stay the same. `aria-describedby` adds extra information that is read after the name, like a hint or an error message. If a visible label exists, I prefer `aria-labelledby` or a real `<label>`.

_Q: How do you announce a toast message to screen reader users?_
A: I use a live region that is already in the page, with `role="status"` for normal messages. When the toast text appears inside it, the screen reader reads it when the user is idle. For urgent errors, I use `role="alert"`, which interrupts. I also make sure the toast does not disappear too fast, and that it does not take the focus away.

_Q: What are the contrast requirements in WCAG?_
A: For level AA, normal text needs a contrast ratio of at least 4.5 to 1 with its background, and large text needs 3 to 1. Controls, icons and focus indicators need at least 3 to 1. I check colours in the design system once, so every component uses safe pairs. I also never use colour alone to show meaning, like errors.

_Q: What changed in WCAG 2.2?_
A: WCAG 2.2 became the current version in October 2023, and it added several rules. Focused elements must not be fully hidden, for example behind a sticky header. Click targets must be at least 24 by 24 CSS pixels, and actions that need dragging must have another way to do them. It also made login easier, for example by allowing password managers and copy-paste.

## Words to know

| Term                 | Meaning                                                       |
| -------------------- | ------------------------------------------------------------- |
| a11y                 | Short for accessibility (11 letters between "a" and "y").     |
| WCAG                 | The Web Content Accessibility Guidelines, the main standard.  |
| Assistive technology | Tools like screen readers, magnifiers and switch controls.    |
| Screen reader        | Software that reads the page out loud or shows it in braille. |
| Accessibility tree   | The browser's view of the page for assistive technology.      |
| Accessible name      | The name a screen reader announces for an element.            |
| ARIA                 | Attributes that describe roles and states of custom elements. |
| Landmark             | A main region of the page, like navigation or main content.   |
| Focus                | The element that receives keyboard input right now.           |
| Focus trap           | Keeping Tab inside a modal while it is open.                  |
| Inert                | Content that cannot be focused or clicked.                    |
| Live region          | A part of the page whose changes are announced automatically. |
| Contrast ratio       | How different two colours are in brightness, like 4.5:1.      |
