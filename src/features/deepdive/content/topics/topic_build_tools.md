# Build tools: Vite, Webpack basics, ESLint, Prettier, Husky

## In one line

Build tools turn your TypeScript and JSX into small, fast files for the browser. They also check the code before it is merged. The usual set today: Vite builds, ESLint finds bugs, Prettier formats, and Husky and CI run the checks.

## Why interviewers ask this

- Senior developers own the project setup: slow builds, a growing bundle, and broken CI are their problems.
- Interviewers ask why Vite is fast, what a bundler does, and how you keep code quality high in a team.
- They want to see that you know where each check belongs: in the editor, before a commit, or in CI.

## The build pipeline

```mermaid
flowchart LR
  Src["TS, JSX, CSS files"] --> Transform["Transform: remove types, turn JSX into JS"]
  Transform --> Bundle["Bundle: join modules into chunks"]
  Bundle --> Min["Minify and tree-shake"]
  Min --> Hash["Files with content hashes"]
  Hash --> CDN["Served from a CDN"]
```

| Step       | What happens                                                                |
| ---------- | --------------------------------------------------------------------------- |
| Transform  | TypeScript and JSX become plain JavaScript. Types are removed, not checked. |
| Bundle     | Many modules are joined into a few files, called **chunks**.                |
| Tree-shake | Exports that nobody imports are removed.                                    |
| Minify     | Spaces and long names are removed, so the files are smaller.                |
| Hash       | A hash of the content is added to each file name, like `app.3f9a1c.js`.     |

**Content hashes** allow long caching. When the content changes, the name changes, so the browser downloads the new file. When it does not change, the browser keeps using its cached copy.

## Vite

**Vite** is the default build tool for new React apps. Create React App was officially deprecated in 2025.

### Why the dev server is fast

- In development, Vite does **not** bundle your code. The browser loads each module directly, as an ES module, only when it is needed.
- Your `node_modules` packages are **pre-bundled** once with esbuild, a very fast transformer written in Go, and then cached.
- **HMR** (Hot Module Replacement) swaps only the changed module in the running page. React Fast Refresh keeps component state when it can.

### Production builds

- For production, Vite bundles the app with Rollup, with code splitting, tree-shaking and hashed file names.
- Newer Vite versions are moving to **Rolldown**, a bundler written in Rust, for much faster builds.
- Vite does **not** check types. Run `tsc --noEmit` separately, in the editor and in CI.

## Webpack and the other bundlers

**Webpack** was the standard bundler for years, and many large apps still use it.

| Tool      | Notes                                                                            |
| --------- | -------------------------------------------------------------------------------- |
| Webpack 5 | Very flexible, huge plugin ecosystem, Module Federation. Slower and more config. |
| Rspack    | Written in Rust, compatible with most Webpack config and plugins. Faster.        |
| Turbopack | Written in Rust. The default bundler in recent versions of Next.js.              |
| esbuild   | Extremely fast. Used inside other tools more than on its own for apps.           |

Webpack ideas you should know:

- **Entry:** the file where bundling starts.
- **Loaders:** transform single files, like TypeScript or CSS.
- **Plugins:** change the whole build, like generating the HTML file.

For a big Webpack app, moving to Rspack is often easier than moving to Vite.

## ESLint

**ESLint** finds bugs and risky patterns in your code. This is called **linting**.

- Since ESLint 9, the config is one `eslint.config.js` file (the "flat config").
- `typescript-eslint` adds rules that understand types.
- `eslint-plugin-react-hooks` checks the rules of hooks. Its recommended setup also includes the React Compiler's checks.

```js
// eslint.config.js: flat config for a React + TypeScript app
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig } from 'eslint/config'

export default defineConfig([
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
    ],
  },
])
```

## Prettier

**Prettier** formats code: line breaks, quotes, commas and spaces. It has very few options, so the team stops arguing about style.

- ESLint is for **correctness**, Prettier is for **formatting**. Turn off ESLint's formatting rules so they do not fight.
- Format on save in the editor, so formatting is never a code review topic.
- **Biome** is a newer tool, written in Rust, that does linting and formatting in one fast program. Some teams use it instead of both.

## Husky and lint-staged

**Husky** runs scripts on Git events, like before each commit. **lint-staged** runs tools only on the files you are committing.

```json
// package.json: lint and format only the staged files before each commit
{
  "lint-staged": {
    "*.{ts,tsx}": ["eslint --fix", "prettier --write"],
    "*.{css,md,json}": ["prettier --write"]
  }
}
```

- The pre-commit hook must be fast, a few seconds at most. If it is slow, people skip it with `--no-verify`.
- Keep slow checks, like the full test suite, in CI.
- Prettier also formats code blocks inside Markdown. Tag each block with the right language, or it can rewrite the code.

## CI: the final check

**CI** (continuous integration) runs every check on every pull request, on a clean machine. Nobody can skip it.

```yaml
# .github/workflows/ci.yml: the checks every pull request must pass
name: CI
on: [pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npx tsc --noEmit
      - run: npm test
      - run: npm run build
```

- Use `npm ci` (or the same command in pnpm or yarn). It installs exactly what the lockfile says.
- Add a **bundle size budget**, so a pull request that makes the bundle much bigger fails.
- Use one package manager for the whole team, and always commit the lockfile.

## Source maps

A **source map** links the minified code back to your original files, so error stack traces are readable.

- In production, generate source maps but upload them to your error tracking tool, like Sentry, instead of serving them publicly.
- The trade-off: public source maps make debugging easy, but anyone can read your original code.

## Common mistakes

- **Trusting the build to check types.** Vite and most bundlers only remove types. Run `tsc --noEmit` in CI.
- **A slow pre-commit hook.** Developers skip it. Keep it to staged files and move slow checks to CI.
- **Disabling lint rules everywhere.** The rule is usually pointing at a real problem. Fix it or discuss it.
- **ESLint and Prettier fighting.** Turn off ESLint's formatting rules.
- **No bundle size check.** The bundle grows slowly, and nobody notices until the app is slow.
- **Different package managers in one team.** Lockfiles conflict, and builds differ.
- **Serving source maps publicly by accident.** Your original code is visible to everyone.

## How to answer in the interview

_Q: Why is the Vite dev server so fast?_
A: In development, Vite does not bundle the app. The browser loads each module as an ES module, only when the page needs it. Dependencies are pre-bundled once with esbuild and cached. When I save a file, HMR replaces only that module, so updates are almost instant even in a big app.

_Q: What does a bundler do, and why do we still need one?_
A: A bundler joins many modules into a few optimised files, and removes unused code. It also minifies the code and adds content hashes to file names for caching. Without it, a large app would load hundreds of small files, and old browsers or slow networks would suffer. Vite skips bundling in development, but it still bundles for production.

_Q: What is the difference between ESLint and Prettier?_
A: ESLint finds bugs and risky patterns, like a missing hook dependency or an unused variable. Prettier only formats the code, like line breaks and quotes. I use both, and I turn off ESLint's formatting rules so the two tools do not conflict. Formatting runs on save, and linting runs in the editor, before commit, and in CI.

_Q: What do you run before a commit and what in CI?_
A: Before a commit, I run only fast checks on the staged files: ESLint with auto-fix and Prettier, using Husky and lint-staged. It should take a few seconds, or people skip it. In CI, I run everything on a clean machine: install from the lockfile, lint, type-check, tests and the production build. CI is the real gate, because nobody can skip it.

_Q: Why do file names in the build have hashes?_
A: The hash comes from the file content, so the name changes only when the content changes. This lets me cache the files for a year with `immutable`. Users download only the files that really changed after a release. The HTML file itself has no hash and a short cache time, so it always points to the newest files.

_Q: When would you still choose Webpack?_
A: I would keep Webpack for a large existing app with custom loaders, plugins or Module Federation, where a migration is risky. For new projects I choose Vite, because it is faster and needs much less config. If a Webpack app needs faster builds, I look at Rspack first, because it accepts most Webpack config. I measure build times before and after, to be sure the move is worth it.

_Q: How do you handle source maps in production?_
A: I generate source maps for production, because readable stack traces are very important for debugging. But I upload them to the error tracking tool instead of serving them to everyone. That way, errors in Sentry show the original code, and the public cannot easily read it. The trade-off is a bit more setup in the deploy pipeline.

## Words to know

| Term            | Meaning                                                              |
| --------------- | -------------------------------------------------------------------- |
| Bundler         | A tool that joins many modules into a few optimised files.           |
| Chunk           | One output file of the bundler.                                      |
| Transpile       | Turn one kind of code into another, like TypeScript into JavaScript. |
| Minify          | Make code smaller by removing spaces and shortening names.           |
| Content hash    | A short code from the file content, added to the file name.          |
| HMR             | Hot Module Replacement: swapping changed code in the running page.   |
| Linting         | Checking code for bugs and risky patterns.                           |
| Pre-commit hook | A script that runs before Git saves a commit.                        |
| CI              | Continuous integration: automatic checks on every pull request.      |
| Lockfile        | A file that pins the exact version of every dependency.              |
| Source map      | A file that maps minified code back to the original source.          |
| Trade-off       | What you gain and what you give up with a choice.                    |
