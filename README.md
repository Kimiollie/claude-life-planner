# Claude Life Planner

A daily, weekly, monthly and yearly goal tracker and dashboard built in Claude, with AI check-ins, Google Calendar sync and drag-and-drop planning.

> Unofficial project, not made by Anthropic. Work in progress.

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

## How it works

The app is a Claude artifact: one web page with its own private database inside your Claude account.
See [docs/design.md](docs/design.md) and [docs/data-model.md](docs/data-model.md).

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
```

## Try the demo

Run a local server in `app/` and open the page. Outside Claude it loads the demo person and saves nothing.

```
cd app
python3 -m http.server 8000
# open http://localhost:8000
```

## Use it in Claude

Add `skill/SKILL.md` as a skill in Claude, then say "set up my life planner". Claude asks you a few questions (about 10 minutes), builds the app in your account, writes your areas, trackers and goals, and creates your check-ins from `prompts/`.

Your answers stay in your own Claude account. Nothing goes back to this repo.
