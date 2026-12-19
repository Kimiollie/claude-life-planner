---
name: life-planner-setup
description: Use when someone says "set up my life planner", wants their own Claude Life Planner (a day, week, month and year planner dashboard with goals, trackers and check-ins), or asks to rebuild or re-tailor it.
---

# Life Planner setup

Build a personal Life Planner for the user in their own Claude account. The app is the same for everyone. What makes it theirs is one settings document, their goals and their check-ins. You get those from a short interview.

Write to the user in plain, short sentences. Ask one question at a time. Offer a suggestion with each question, so they can just say yes.

## What you need

- **Files.** Everything is in this skill's own folder (its base directory): `assets/app/` (the app), `assets/prompts/` (check-in templates and the list of placeholders in `README.md`), and `assets/data-model.md` (the shape of every database document). Read `assets/data-model.md` before Step 3.
- **Tools.** An artifact tool that publishes files and declares capabilities, its database tools, and a tool for scheduled tasks. These are in the Claude app (web and desktop). Check for them first. If there is no artifact tool (for example in Claude Code in a terminal), say so in one line and tell the user to run "set up my life planner" in the Claude app instead. If there is no scheduled-task tool, build the app and skip Step 5, and say the check-ins can be added later.

## Rules

- Never ask for passwords, card, bank or ID numbers. Don't ask about health, money or family details beyond what a tracker needs. If they share more, don't store it.
- Their answers go only into their own artifact database, their own doc and their own scheduled tasks. Never into this repo, an issue or any public file.
- Calendar event titles stay neutral: never weight, food, money, health or family.
- Check-ins never move or change a task with `byUser: true`.
- Mail access, if used, is read-only.

## Step 1. Interview (7 parts)

Keep it to about 10 minutes. Skip a part if they say so, and use the defaults.

1. **Goals.** "What do you want to be true one year from now?" Turn the answer into 3–5 year priorities, each with a short name. Ask for one sentence of vision (shown under the title).
2. **Areas and trackers.** Suggest areas from what they said, picked from: Career or job search, Studies, Health and fitness, Food, Sleep, Money, Home, Family and relationships, Friends, Hobbies and creativity, Mental wellbeing, Learning. They can add their own. For each area, ask what they want to count each week and pick one tracker type:
   - `number` a daily number (weight, steps, hours slept). Ask for a goal only if they want one.
   - `note` a daily line of text (food, mood).
   - `habit` a yes/no each day (meditated). "Up by 8:00" uses `from: "wake"`.
   - `taskcount` count done tasks of a kind or at a place (workouts, library days).
   - `hours` hours of tasks (hobby time, study hours).
   - `sheet` count rows of their own Google Sheet (job applications). Ask for the sheet link, tab name, date column and any filters.
   - `progress` a value out of a total (study credits 120/240).
   At most 4 areas get their own tab. The rest show under "Areas".
3. **Routine.** Wake-up time, work or study hours, fixed days (gym Monday, library Tuesday), places they work from, a weekly hour limit (suggest 35–40), and which weekend day stays free.
4. **Scorecard.** Which trackers show on the weekly scorecard (`score: true`), with a weekly target and `min` or `max`.
5. **Warnings.** Suggest: too many hours in a day, too many in a week, work on both weekend days. Add `over` warnings for `max` trackers and a `late` warning if wake-up matters. Use their own words in the messages.
6. **Check-ins.** Which ones they want (evening, Sunday, Monday, monthly) and the times. Fill the placeholders listed in `assets/prompts/README.md`: what the app can't know each week and month, a stop list, a bad-day rescue (one small first step that gets them out of the house or started), and what the Monday brief looks for in mail.
7. **Color.** Show the presets (Sage, Dusty rose, Lavender, Ocean blue, Terracotta, Sand, Teal, Graphite) or take any hex color. Light, dark or auto.

Then play it back in a short list and ask "Anything to change?" before you build.

## Step 2. Milestones

Break each priority into dated milestones for the next 3 months (2–4 each). Show them and get a yes.

## Step 3. Build the app

1. Create a new artifact from the four files in `assets/app/` (`index.html`, `app.js`, `styles.css`, `tokens.css`), served under those names at the top level. Title: "Life planner". With claude-artifacts this is `publish_files` with each file's absolute path.
2. Declare its capabilities (`declare_capabilities` in claude-artifacts), then publish again if the tool asks for it:
   ```json
   {"db":{"rules":[{"path":"","read":"owner","write":"owner"}]},
    "downloads":{}, "sample":{},
    "mcp":{"servers":[
      {"server":"Google Sheets","tools":["get_values"]},
      {"server":"Google Calendar","tools":["list_events","create_event","update_event","delete_event"]}]}}
   ```
   Leave out Google Sheets if no tracker uses a sheet. Leave out Google Calendar if they don't want sync.
3. Write `settings/main` with `db_write` (shape in `assets/data-model.md`): `vision`, `theme`, `areas`, `trackers`, `warnings`, `kinds`, `places`, `hobbies`, `monthFocus` for this month, `calendar: {sync}`. Ids: areas `a-<slug>`, trackers `t-<slug>`, warnings `w-<slug>`.
4. Write the goals: priorities as `goals/p1`… (`level: "year"`, `title`, `short`, `period`, `order`, optional `metric`), milestones as `goals/g<YYYYMMDD><2 letters>` (`level: "month"`, `title`, `due`, `parentId`, `done: false`).
5. Optional: tasks for the first week (`byUser: false`).

## Step 4. Plan and journal doc

Make a doc called "<Name>'s plan and journal <year>" with one tab: How this doc works (with the app link and the check-in times), Year plan (vision, priorities with the why, stop list, risks, parking lot), Reviews, Journal. Their writing lives here. Numbers and tasks live in the app.

## Step 5. Check-ins

For each check-in they chose, take the file from `assets/prompts/`, replace every `{PLACEHOLDER}`, delete the lines about weight or food if they have no such tracker, and remove the first comment line. Create it as a scheduled task in their time zone, on a minute that isn't :00 or :30. The monthly one needs three schedules (31-day months, 30-day months, February).

## Step 6. Hand over

Tell them, in a few lines:
- the app link, and that the first time they open it, it asks for permission to use its database, their sheet and their calendar
- the planner can also be changed later by talking to Claude in the app: Settings has "Add an area with Claude" and "Adjust with Claude" to change areas later; "Advanced settings" has every tracker, warning and list for full control
- when each check-in runs
- a checklist of what to try first: drag a task, press "I'm up", open the Week tab
