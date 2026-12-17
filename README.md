# Claude Life Planner

A daily, weekly, monthly and yearly goal tracker and dashboard built in Claude, with AI check-ins, Google Calendar sync and drag-and-drop planning.

> Unofficial project, not made by Anthropic. Work in progress.

## What it does

- **Today:** a timeline of your day. Drag tasks to change the time, drag the bottom edge to change the length, and drop one task on another to swap them. One task is marked "must happen".
- **Week:** seven day columns. Drag tasks between days. A scorecard shows wake-ups, library days, workouts, applications, hobby time and planned hours against your targets.
- **Month:** one focus, dated milestones and a small calendar.
- **Year:** priorities with progress bars that fill as milestones get done.
- **Fitness:** weekly average weight against a target line, days you moved, and short food notes. No calorie counting.
- **Lists:** tasks without a day wait in week, month or year lists. Pull them down a level when you're ready.
- **Warnings** when a day or week gets too full, when work lands on both weekend days, or when you send too many applications.
- **Your colors:** 8 presets or any color you pick, light, dark or auto. Text contrast is fixed automatically.
- **Connectors:** reads a Google Sheet job tracker and copies timed tasks to Google Calendar.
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

Coming soon: a Claude skill that asks you a few questions and builds your own planner in your account.
