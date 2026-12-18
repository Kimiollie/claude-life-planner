# Data model

All data lives in the artifact's own database (the `db` capability).
The access rule is owner-only: `{ path: "", read: "owner", write: "owner" }`.
Claude's check-ins read and write the same documents with the database tools.

Dates are local dates as `YYYY-MM-DD`. Times are minutes after midnight (`510` = 8:30).

## `settings/main` (one document)

Everything personal lives here, so the code stays the same for everyone.

| Field | Type | Meaning |
|---|---|---|
| `vision` | string | One line shown under the title |
| `theme` | `{accent, mode, size}` | Accent hex color · `light`/`dark`/`auto` · `normal`/`large` |
| `areas` | `[{id, name, tab, archived, order}]` | Parts of life the person tracks. `tab` = its own tab. Archived areas are hidden, history kept |
| `trackers` | `[{id, areaId, name, type, …}]` | What gets counted (below) |
| `warnings` | `[{id, type, on, limit, message, …}]` | `dayHours`, `weekHours`, `weekend`, `over` (+ `trackerId`), `late` (+ `after`, `days`). `{limit}` in the message is replaced |
| `kinds` | `[{id, label, work, carry}]` | Task types. `work` counts as work hours, `carry` shows in "Not done yet" |
| `places`, `hobbies` | string[] | Suggestions in forms |
| `monthFocus` | `{ "YYYY-MM": text }` | One focus per month |
| `calendar` | `{sync}` | Copy timed tasks to Google Calendar |

### Tracker types

Every tracker has `name`, optional `target` and `dir` (`min` = at least, `max` = at most, per week), `score` (show on the weekly scorecard), `unit`, `note`.

| Type | Extra fields | Weekly value |
|---|---|---|
| `number` | `key`, `chart`, `goal`, `targets` `[[date, value]]` | Average of `days/{date}[key]` |
| `note` | `key`, `extra` | Text in `days/{date}[key]` (no value) |
| `habit` | `from: "wake"` + `by`, or ticks in `days/{date}.habits[id]` | Days that meet it |
| `taskcount` | `kinds`, `place`, `words`, `count` (`days`/`tasks`/`n`), `planned` | Matching tasks |
| `hours` | `kinds`, `place`, `words`, `planned`, `logs` | Hours of matching tasks (+ logged time) |
| `sheet` | `sheetId`, `tab`, `dateCol`, `filters` (one per line: `Col in a, b`, `Col not in x`, `Col not empty`) | Rows dated in the week |
| `progress` | `value`, `total` | `value` of `total` |

## `goals/{id}`

A year priority or a dated milestone.

| Field | Type | Meaning |
|---|---|---|
| `level` | `year` \| `month` | Priority or milestone |
| `title` | string | |
| `short` | string | Short name for chips (priorities) |
| `period` | `YYYY` | Year of a priority |
| `order` | number | Sort order of priorities |
| `metric` | tracker id | Optional: progress comes from a `progress` tracker |
| `due` | date | Milestone due date |
| `parentId` | id \| null | The priority a milestone belongs to |
| `done` | boolean | |

A priority's progress = done milestones ÷ all milestones linked to it.

## `tasks/{id}`

| Field | Type | Meaning |
|---|---|---|
| `title` | string | |
| `date` | date \| null | Day it is planned on. `null` = still in a list |
| `start` | minutes \| null | Start time. `null` = "anytime" that day |
| `minutes` | number | Length |
| `kind` | `work` `app` `move` `hobby` `break` `other` | Work and applications count as work hours |
| `n` | number | For `app`: how many applications |
| `place` | string | Home, Library … |
| `goalId` | id \| null | Linked milestone or priority |
| `scope`, `period` | `week`+Monday date · `month`+`YYYY-MM` · `year`+`YYYY` | Which list an unscheduled task waits in |
| `done`, `must` | boolean | One must-happen task per day |
| `byUser` | boolean | The person moved or added it. Check-ins never overwrite these |
| `calId` | string | Google Calendar event id, when synced. The event's description holds `lp:<task id>`, so the app and the check-ins find the same event |

## `days/{date}`

| Field | Type | Meaning |
|---|---|---|
| `<key>` | number or string | One field per `number` or `note` tracker |
| `habits` | `{trackerId: true}` | Ticked habits |
| `well`, `change` | string | Check-in lines: one thing that went well, one small change |
| `wake` | "HH:MM" | From the "I'm up" button |
| `hobby` | `[{m, w}]` | Logged hobby minutes and what |
| `journal` | string | The day's journal. Written in the Journal tab, or by the evening and Sunday check-ins, which add new lines after what is there |

## `feedback/{id}`

`{ text, date }` — ideas for improving the app, read at the monthly review.
