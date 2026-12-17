# Check-in prompt templates

These are the scheduled check-ins Claude runs for you. The setup skill (`skill/SKILL.md`) fills them in and creates them as scheduled tasks.

| File | When | What it does |
|---|---|---|
| `evening.md` | every evening | today's numbers, a short journal, tomorrow's task list |
| `sunday.md` | Sunday evening | weekly review, scorecard, plan next week |
| `monday.md` | Monday morning | short brief for the week, mail check (read-only) |
| `monthly.md` | last day of the month | milestones, trackers, next month's focus; quarterly review in Mar, Jun, Sep, Dec |

## Placeholders

| Placeholder | Example |
|---|---|
| `{NAME}` | Alex |
| `{SLUG}` | the artifact slug of your planner |
| `{DOC_TITLE}`, `{DOC_URL}` | your plan doc (year plan, stop list, reviews) |
| `{ROUTINE_NOTES}` | "gym Mon and Thu before work; walk 30 min on other days" |
| `{BAD_DAY_RESCUE}` | "leave the house for the library by 9:30" |
| `{ASK_WEEKLY}` | what the app can't know each week, e.g. "hours slept, paid hours worked" |
| `{ASK_MONTHLY}` | what the app can't know each month, e.g. "did you stay in budget" |
| `{STOP_LIST}` | things you agreed not to spend time on |
| `{MAIL_TOPICS}` | what the Monday brief looks for in mail, e.g. "job replies, school deadlines" |

Your answers stay in your own scheduled tasks. Never put them in this repo.
