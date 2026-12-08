# DeepDive

DeepDive is a personal study app for senior full-stack interview preparation. It runs entirely in the browser. There is no backend and no account, and all data stays on the device.

The syllabus has 7 papers, 23 modules and 76 topics (68 core, 8 optional), plus a bank of about 70 LeetCode problems. Each topic has its own written study guide with diagrams and worked examples.

## What it does

- **Reader.** Study guides for every topic, in a recommended path order (Backend first, DSA last), with a syllabus tree, notes per topic and a command palette.
- **Session timer.** Times a study session and logs the minutes to the day. The clock pauses at your last activity when you go idle, so a session left running over a closed lid counts only the time you studied.
- **Daily log and streaks.** A day runs from 04:00 to 03:59 local time, so late-night study counts for the evening it started in.
- **Problems.** Tracks LeetCode problems by pattern and status.
- **Progress.** Activity heatmap, the last four weeks, and solved problems over time.
- **Backups.** Export and import a JSON file from Settings. In Chromium browsers, automatic backups can also go to a folder you choose.

Version 3 turns the tracker into a game: topics count as mastered only after you pass a quiz and keep passing spaced reviews. See [docs/README.md](docs/README.md) for the design and [docs/Roadmap.md](docs/Roadmap.md) for progress.

## Getting started

Needs Node.js 20.19 or later.

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173). No environment variables are needed.

## Scripts

| Command              | What it does                                    |
| -------------------- | ----------------------------------------------- |
| `npm run dev`        | Start the dev server                            |
| `npm run build`      | Typecheck and build for production into `dist/` |
| `npm run preview`    | Serve the production build locally              |
| `npm run lint`       | Run ESLint                                      |
| `npm test`           | Run the tests once (Vitest, jsdom)              |
| `npm run test:watch` | Run the tests in watch mode                     |

A pre-commit hook runs ESLint and Prettier on staged files.

## Stack

React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui on Radix, React Router, react-markdown with Mermaid diagrams, Recharts and date-fns. Tests use Vitest and Testing Library.

## Project layout

```text
src/
  app/                    App shell, providers, router, root layout
  components/ui/          Shared UI components (shadcn/ui)
  features/deepdive/
    components/           Reader, session timer, progress charts, settings
    content/topics/       One markdown study guide per topic
    content/supplements/  Extra material per module
    data/                 Syllabus (papers, modules, topics) and problem bank
    game/                 Game rules; day.ts is the only place that turns a time into a day
    hooks/                State hooks over browser storage
    pages/                Dashboard, Problems, Progress, Settings
    utils/                Pure logic: progress, sessions, daily log, storage, backups
docs/                     Design documents, roadmap and content style guide
```

## Data and privacy

Everything is saved in the browser's `localStorage` under keys that start with `pt_`. Clearing site data deletes it, so keep a backup. Backups are plain JSON and can be restored from Settings.

## Writing content

Topic pages are markdown files in `src/features/deepdive/content/topics/`, named by topic ID from `data/syllabus.ts`. Each guide loads on demand when its topic opens. Follow [docs/Content_Style.md](docs/Content_Style.md); `topic_jvm.md` is the reference page.

## Deploying

The app is a static site. `npm run build` writes it to `dist/`. [vercel.json](vercel.json) sends every route to `index.html` and caches hashed assets for a year.
