# Claude Life Planner — design

Status: approved for v1 (December 2026).

## What it is

A personal planning dashboard that runs inside Claude as an artifact. It keeps
year, month, week and day plans in one database, so every level stays in sync
on its own. Claude's scheduled check-ins read and write the same data.

## Why

Plans spread over a doc, a calendar and a job sheet drift apart. Free text
can't show "done vs left". One structured source of truth can.

## Goals

- One place for year, month, week and day plans, always in sync.
- Progress that rolls up by itself: day tasks → week → month → year.
- Easy self-editing: drag, swap, move between levels, add, undo.
- Works well on a phone first, then a laptop.
- Reusable by other people through a Claude skill.

## Non-goals

- Not a standalone web app. It runs on claude.ai features.
- A short daily journal only, in the Journal tab. Longer writing stays in a separate doc.
- No money amounts or balances on screen. Money goals are checkboxes.

## Anti-goals

- Becoming a time sink: no feature that needs daily manual upkeep.
- Personal data in the repo. The repo holds code, examples and a fake demo person only.

## Approaches considered

| Approach | Trade-off | Picked |
|---|---|---|
| Dashboard on top of a free-text doc | Can't count progress reliably; two copies drift | No |
| Spreadsheet as the store | Easy to edit, but weak for drag-and-drop and hierarchy | No |
| Artifact with its own database | One source of truth, live rollups, Claude can read and write it | **Yes** |

## Architecture

| Piece | Lives in | Written by |
|---|---|---|
| Goals, tasks, weight log, hobby log, settings | Artifact database (owner-only) | The user in the app, Claude in check-ins |
| Job applications | User's Google Sheet | The user; the app only reads it |
| Timed tasks | Google Calendar (copy, not storage) | The app and the check-ins |
| Journal and reviews | Separate doc | Claude in check-ins |

- Page: one HTML file, plain JavaScript, Chart.js for charts.
- Capabilities: `db` (storage), `mcp` (Google Sheets read, Google Calendar write), `downloads` (export).
- Progress is computed, never stored.

### Data model

- `goals`: level (year / month / week), parentId, title, due, target, unit, done, area
- `tasks`: date (or null = unscheduled), start, minutes, goalId, done, mustHappen, movedByUser
- `weight`: date, kg, note
- `hobbies`: date, minutes, what
- `wake`: date, time (from the "I'm up" button)
- `settings`: targets, rules, theme, sheet link, lane mapping

## Views

Today (timeline, must-happen task, quick weight entry) · Week (tasks, scorecard,
hobby time) · Month · Year (priorities, timeline, credits) · Weight (chart vs
target, log) · Settings.

## Editing

Drag to change time and length · drag between days · pull from year → month →
week → day and back · drop on a task to swap · "+" anywhere · tap to edit ·
"Move to…" menu for phones · undo.

## Smart parts

- Rules (each can be switched off): day over 7 h, week over 35 h, work on both
  weekend days, more than 8 applications a week, risk signals.
- Morning "I'm up" button fills the wake-up score.
- Focus mode: only the must-happen task and the next task.
- Export to JSON.

## Look

Soft neutral base, one accent color (sage by default), 8 presets plus a custom
color picker, light / dark / auto, text size. Contrast is corrected
automatically. All values live in a design-tokens file.

## Check-ins (scheduled tasks)

Evening, Sunday, Monday and monthly check-ins read and write the app's
database. Rule: Claude never overwrites a task the user moved or added; it only
adds around it or suggests changes in chat.

## Privacy

- Real data lives only in the artifact database.
- `scripts/check-private.sh` blocks commits that contain terms listed in an
  untracked `.private-terms` file.
