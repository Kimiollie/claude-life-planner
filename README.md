# Claude Life Planner

A daily, weekly, monthly and yearly goal tracker and dashboard built in Claude, with AI check-ins, Google Calendar sync and drag-and-drop planning.

> Unofficial project, not made by Anthropic. Work in progress.

**[Try the live demo](https://kimiollie.github.io/claude-life-planner/)** with a made-up person, or **[start empty](https://kimiollie.github.io/claude-life-planner/?new)** to try the setup interview (scripted in the demo). Nothing you do in the demo is saved.

![Today: a timeline of the day, lists to plan from, and this week's progress](docs/screenshots/today.png)

## What it does

- **Today:** a timeline of your day. Drag tasks to change the time, drag the bottom edge to change the length, and drop one task on another to swap them. One task is marked "must happen".
- **Week:** seven day columns. Drag tasks between days. A scorecard shows your own trackers against your weekly targets.
- **Month:** one focus, dated milestones and a small calendar.
- **Year:** priorities with progress bars that fill as milestones get done.
- **Your areas:** you choose the parts of life you track (job search, studies, fitness, money, sleep, anything). Each area has trackers of 7 types: daily number, daily note, yes/no habit, count from tasks, hours from tasks, count from a Google Sheet, and progress. Up to 4 areas get their own tab; the rest sit under "Areas".
- **Set up with Claude:** in Settings, Claude interviews you about a new area and suggests trackers, warnings and milestones. Nothing is saved until you accept.
- **Lists:** tasks without a day wait in week, month or year lists. Pull them down a level when you're ready.
- **Warnings** with your own limits and messages: too many hours, work on both weekend days, a tracker over its limit, late wake-ups.
- **Your colors:** 8 presets or any color you pick, light, dark or auto. Text contrast is fixed automatically.
- **Connectors:** counts rows in your Google Sheets and copies timed tasks to Google Calendar.
- **Check-ins:** Claude's scheduled tasks plan the next day and week with you and save straight into the app.

## Screenshots

| | |
|---|---|
| ![Week board](docs/screenshots/week.png) | ![Year priorities](docs/screenshots/year.png) |
| **Week:** drag tasks between days | **Year:** priorities and the next step for each |
| ![An area with trackers](docs/screenshots/area.png) | ![Setup with Claude](docs/screenshots/setup.png) |
| **Areas:** your own trackers, like weight or workouts | **Setup:** Claude asks a few questions and suggests a plan |
| ![Dark mode](docs/screenshots/today-dark.png) | ![Welcome screen](docs/screenshots/welcome.png) |
| **Dark mode** and 8 colors, or your own | **Welcome:** what a new user sees first |

<p align="center"><img src="docs/screenshots/phone.png" width="300" alt="Today on a phone"></p>

## How it works

The app is a Claude artifact: one web page with its own private database inside your Claude account.
See [docs/architecture.md](docs/architecture.md) for how the parts fit together, [docs/data-model.md](docs/data-model.md) for the data, and [docs/design.md](docs/design.md) for the look.

```
app/
  index.html     page shell
  app.js         all logic: views, drag and drop, database, connectors
  styles.css     layout and components
  tokens.css     colors, type and sizes in one place
  demo-data.js   a made-up person, for running the page outside Claude
docs/            design and data model
skill/           the setup skill: interview, build, check-ins
prompts/         check-in templates with placeholders
scripts/         check that blocks private data from being committed
tests/           end-to-end tests and the screenshot script
```

## Try the demo

Run a local server in `app/` and open the page. Outside Claude it loads the demo person and saves nothing.

```
npm install
npm run serve
# open http://localhost:8000, or http://localhost:8000/?new to start empty
```

## Tests

```
npm install
npx playwright install chromium
npm test                 # drag, swap, undo, resize, setup interview, phone layout
npm run screenshots      # rebuilds docs/screenshots from the demo person
```

## Use it in Claude

Add `skill/SKILL.md` as a skill in Claude, then say "set up my life planner". Claude asks you a few questions (about 10 minutes), builds the app in your account, writes your areas, trackers and goals, and creates your check-ins from `prompts/`.

Your answers stay in your own Claude account. Nothing goes back to this repo.
