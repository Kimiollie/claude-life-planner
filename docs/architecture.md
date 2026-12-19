# Architecture

How the Life Planner is built, in plain words. For the shape of each document, see [data-model.md](data-model.md). For colors, type and layout, see [design.md](design.md).

## The big picture

```
            You                                    Claude (scheduled tasks)
             │                                              │
             ▼                                              ▼
 ┌───────────────────────────┐   same database   ┌───────────────────────┐
 │  The app (a Claude        │◄─────────────────►│  Check-ins: evening,  │
 │  artifact: one web page)  │                   │  Sunday, Monday,      │
 │                           │                   │  monthly              │
 │  index.html  app.js       │                   └───────────────────────┘
 │  styles.css  tokens.css   │
 └──────┬─────────┬──────────┘
        │         │
        │         ├──► Google Sheets   (reads rows for "sheet" trackers)
        │         ├──► Google Calendar (copies timed tasks, if turned on)
        │         └──► Claude          ("Set up with Claude" interview)
        ▼
  Private database (owner only)
```

There is no server of our own. The app is a Claude artifact: a static web page that Claude hosts inside your account. Everything it needs comes from the artifact runtime.

## The parts

### 1. The page (`app/`)

| File | What it does |
|---|---|
| `index.html` | The shell: header, tabs, and an empty `<main>` that the views fill |
| `app.js` | All logic, in one file with no build step and no libraries |
| `styles.css` | Layout and components |
| `tokens.css` | Colors, type sizes and spacing in one place, with light and dark values |
| `demo-data.js` | A made-up person and an in-memory database, used only outside Claude |

### 2. The artifact runtime

`app.js` asks the runtime for four capabilities with `window.claude.use(name)`:

| Capability | Used for |
|---|---|
| `db` | The private database. The rule is owner only: nobody else can read or write it |
| `mcp` | Google Sheets (`get_values`) and Google Calendar (`list_events` to show your other events, `create_event`, `update_event`, `delete_event`) |
| `sample` | Asking Claude, for the setup and "Adjust with Claude" interviews |
| `downloads` | "Export JSON" backups |

Each one asks the user for permission the first time. If one is missing or refused, that feature is hidden, and the rest of the app still works.

### 3. Inside `app.js`

The code follows one simple loop:

1. **Subscribe.** The app listens to the database (`settings`, `goals`, `tasks`, `days`, `feedback`). Every change, from you or from a check-in, updates one state object `S`.
2. **Render.** `render()` rebuilds the current view from `S` as an HTML string. Views are plain functions: `viewToday`, `viewWeek`, `viewMonth`, `viewYear`, `viewArea`, `viewAreas`, `viewSettings`.
3. **Act.** One click handler and one change handler read `data-act` and `data-*` attributes and write to the database. Every move can be undone from the toast.

Other pieces:

- **Drag and drop** uses pointer events, so it works with a mouse and on touch screens (long press to start). It can drop a task on a time, a day, a list, or another task to swap them.
- **Trackers** are computed, not stored. `trackerValue()` counts tasks, hours, ticks, numbers or sheet rows for any date range. The scorecard, the area tabs and the warnings all use it.
- **Migration.** `migrate()` turns older settings (fixed fields from the first version) into areas and trackers, so old planners keep working.
- **Theme.** The accent color is a CSS variable. Text color on it is picked by contrast, so any color the user picks stays readable.

### 4. Check-ins (`prompts/`)

The check-ins are Claude scheduled tasks, not code in the app. Each run is a fresh Claude session that reads and writes the same database with the artifact database tools:

| Check-in | When | Does |
|---|---|---|
| Evening | Every evening | Today's numbers, a short journal, tomorrow's tasks |
| Sunday | Sunday evening | Weekly review and next week's plan |
| Monday | Monday morning | Short brief for the week |
| Monthly | Last day of the month | Milestones, trackers, next month's focus |

Two rules keep the app and the check-ins from fighting: a task the user moved or added gets `byUser: true`, and check-ins never change those. And every write sends the version it read (`ifVersion`), so a write based on old data is refused, not saved over newer data.

### 5. Setup (`skills/life-planner-setup/SKILL.md`)

A Claude skill, shipped as a plugin (`.claude-plugin/`), that interviews a new user, builds the artifact from its own copy of `app/`, declares its capabilities, writes `settings/main` and the first goals, and creates the check-ins from `prompts/`. The app also has its own shorter interview ("Set up with Claude"), which can only write settings and goals, never scheduled tasks.

## Privacy

- All personal data lives in the user's own artifact database, inside their Claude account.
- The repo holds only code and a made-up demo person. `scripts/check-private.sh` runs before each commit and blocks words listed in a local, untracked `.private-terms` file.
- Calendar events get neutral titles.

## Demo and tests

- **Demo:** outside Claude there is no `window.claude`, so `app.js` loads `demo-data.js` and runs on an in-memory database. Nothing is saved. `?new` starts empty, with a scripted setup interview.
- **Tests:** Playwright tests in `tests/` run the demo in a real browser: drag, swap, undo, resize, the setup interview and the phone layout. GitHub Actions runs them on each push.
- **GitHub Pages** serves `app/` as the live demo.

## Limits

- The database allows 25,000 documents and 100 MB. One year of daily use (about 8 tasks a day) is roughly 3,500 documents and a few MB.
- The app can't reach the web by itself, only through the capabilities above.
- Scheduled check-ins run in the cloud on the user's Claude plan, and each run counts toward its usage.
