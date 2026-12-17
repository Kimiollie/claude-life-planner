# Data model

All data lives in the artifact's own database (the `db` capability).
The access rule is owner-only: `{ path: "", read: "owner", write: "owner" }`.
Claude's check-ins read and write the same documents with the database tools.

Dates are local dates as `YYYY-MM-DD`. Times are minutes after midnight (`510` = 8:30).

## `settings/main` (one document)

| Field | Type | Meaning |
|---|---|---|
| `vision` | string | One line shown under the title |
| `theme` | `{accent, mode, size}` | Accent hex color · `light`/`dark`/`auto` · `normal`/`large` |
| `targets` | object | `upBy` ("07:30"), `upDays`, `library`, `workouts`, `appsMax`, `techMax`, `hobbyH`, `weekH`, `dayH` |
| `rules` | object | Warnings on or off: `dayHours`, `weekHours`, `weekend`, `apps`, `wake` |
| `sheet` | object | Job tracker: `id` (Google Sheet id), `tab`, `tech` lanes, `paid` lanes (comma lists) |
| `calendar` | `{sync}` | Copy timed tasks to Google Calendar |
| `credits` | `{done, total}` | Study credits |
| `weight` | `{goal, targets}` | Goal in kg · target line as `[[date, kg], …]` |
| `monthFocus` | `{ "YYYY-MM": text }` | One focus per month |
| `places` | string[] | Suggestions in the task form |

## `goals/{id}`

A year priority or a dated milestone.

| Field | Type | Meaning |
|---|---|---|
| `level` | `year` \| `month` | Priority or milestone |
| `title` | string | |
| `short` | string | Short name for chips (priorities) |
| `period` | `YYYY` | Year of a priority |
| `order` | number | Sort order of priorities |
| `metric` | `credits` | Optional: progress comes from `settings.credits` |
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
| `calId` | string | Google Calendar event id, when synced |

## `days/{date}`

| Field | Type | Meaning |
|---|---|---|
| `kg` | number | Morning weight |
| `food` | string | Short food note |
| `well`, `change` | string | Check-in lines: one thing that went well, one small change |
| `wake` | "HH:MM" | From the "I'm up" button |
| `hobby` | `[{m, w}]` | Logged hobby minutes and what |

## `feedback/{id}`

`{ text, date }` — ideas for improving the app, read at the monthly review.
