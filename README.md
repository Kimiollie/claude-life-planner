<p align="center">
  <img src="docs/media/banner.svg" alt="Claude Life Planner: your day, week, month and year in one calm planner" width="100%">
</p>

<p align="center">
  <a href="https://kimiollie.github.io/claude-life-planner/"><img src="https://img.shields.io/badge/live%20demo-open-7A9A7E" alt="Live demo"></a>
  <a href="https://github.com/Kimiollie/claude-life-planner/releases/latest"><img src="https://img.shields.io/github/v/release/Kimiollie/claude-life-planner?color=3E5A43&label=release" alt="Latest release"></a>
  <a href="https://github.com/Kimiollie/claude-life-planner/actions/workflows/test.yml"><img src="https://github.com/Kimiollie/claude-life-planner/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <img src="https://img.shields.io/badge/Claude-plugin-C2673F" alt="Claude plugin">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT license"></a>
</p>

<p align="center">
  <b><a href="https://kimiollie.github.io/claude-life-planner/">Try the demo</a></b> ·
  <b><a href="#install">Install in Claude</a></b> ·
  <a href="#a-week-with-the-planner">How a week feels</a> ·
  <a href="#for-developers">For developers</a>
</p>

---

My year goals, month plan, week plan and day schedule used to live in one long doc with many tabs. I could never see them together, or how much was done. So I built the planner I wanted, inside Claude.

You don't fill in a template. You talk to Claude for about ten minutes, and it builds a planner around your own goals, habits and routine. Then it checks in with you every evening and every Sunday, so the plan keeps up with your life.

<p align="center">
  <img src="docs/media/plan-your-day.gif" alt="Dragging a task onto the day, ticking one off, swapping two tasks, then opening the week" width="900">
  <br><sub>Drag a task onto your day, tick one off, swap two with a drop, and see the whole week.</sub>
</p>

## What you get

| | |
|---|---|
| 🗓️ **Today, Week, Month, Year** | One timeline for today, seven columns for the week, milestones for the month, and priorities with progress bars for the year. |
| ✋ **Drag, drop, swap, undo** | Move tasks between times, days and lists. Drop a task far away and the tasks after it move down to make room; nudge it a little and you can overlap on purpose. Drop one task on another to swap them. Every move can be undone. Works with touch too. |
| ⏱️ **Real times** | Tick a task and its end becomes now, so your hours show what really happened. |
| 📓 **Journal** | A few lines a day in the Journal tab, with every earlier entry below, newest first. The evening check-in can write it for you. |
| ⭐ **One task that must happen** | Each day has one task that matters most, always at the top. |
| 📊 **Trackers that fit you** | Pick your own areas: job search, studies, fitness, money, sleep, anything. Count habits, hours, tasks, daily numbers, or rows in your own Google Sheet. |
| 🚦 **Gentle warnings** | Too many hours today? Work on both weekend days? You set the limits and the words. |
| 💬 **Claude check-ins** | Every evening Claude plans tomorrow with you. On Sunday it reviews the week. Everything saves straight into the planner. |
| 📅 **Google Calendar** | Timed tasks are copied to your calendar, with neutral titles. Your other calendar events show on Today and Week with a dashed outline, so you see your whole day in one place. Turn one into a task or delete it in two taps. |
| 🎨 **Your colors** | Eight calm colors or any color you pick. Light, dark or auto. Text stays readable. |
| 🔒 **Private by design** | Your data lives in your own Claude account. Nothing comes back to this repo. |

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/media/set-up-with-claude.gif" alt="A new planner: Claude asks two questions, suggests priorities, areas and milestones, and the planner fills in"><br><sub><b>Set up with Claude.</b> A few questions, one suggestion, nothing saved until you accept.</sub></td>
    <td width="50%" align="center"><img src="docs/media/your-colors.gif" alt="Changing the accent color through pink, blue, orange and teal, then switching to dark mode"><br><sub><b>Make it yours.</b> Change the color and the mode in one tap.</sub></td>
  </tr>
</table>

<sub>The GIFs and the demo use a made-up person, and the demo's Claude replies are scripted.</sub>

## Install

Install it once, then say **"set up my life planner"**.

| Where you use Claude | How |
|---|---|
| **Claude app** (web or desktop) | Download **[life-planner-setup.zip](https://github.com/Kimiollie/claude-life-planner/releases/latest/download/life-planner-setup.zip)**. In Claude, open **Plugins → Add → Upload plugin** and choose the file. |
| **Claude app, as a marketplace** | **Plugins → Add → Add marketplace**, then enter `Kimiollie/claude-life-planner`, if your account offers it. You get updates this way. |
| **Claude Code** | `/plugin install life-planner --marketplace Kimiollie/claude-life-planner` |

The planner is a Claude artifact, so it runs in the Claude app. Claude Code can install the plugin, and then tells you to finish in the app.

### Open it like an app

Put your planner on your phone's home screen or your Mac's Dock, so it opens in one tap.

| Device | How |
|---|---|
| **iPhone or iPad** | Open your planner's link in **Safari** and sign in to Claude. Tap **Share** → **Add to Home Screen** → **Add**. |
| **Mac** | In the Claude app, open your planner, open its settings and choose **Install as app**. When the app opens, right-click its icon in the Dock → **Options** → **Keep in Dock**. |
| **Android** | Open your planner's link in **Chrome** and sign in to Claude. Tap **⋮** → **Add to Home screen**. |

Your planner's link is the one Claude gives you after setup. It looks like `https://claude.ai/artifact/…`.

## A week with the planner

| When | What happens |
|---|---|
| **Morning** | Press **I'm up**. The day's timeline and your must-happen task are waiting. |
| **During the day** | Tick tasks off. Drag what slipped to tomorrow, or into a week or month list. |
| **Evening** | Claude asks two short questions, logs today's numbers, and plans tomorrow with you. |
| **Monday** | A short brief of the week ahead. |
| **Sunday** | A weekly review: your scorecard, what worked, and next week's plan. |
| **End of the month** | Milestones, trackers and next month's focus. Every three months, a bigger review. |

Want to change something later? Ask Claude in the app: **Settings → Adjust with Claude**. Want full control? **Settings → Advanced settings** shows every tracker, warning and list.

## Privacy

- Your plan, journal and numbers live in a private database inside your own Claude account. Only you can read it.
- The planner asks before it uses your Google Sheets, your calendar or Claude.
- This repo holds only code and a made-up demo person. A check runs before every commit and blocks private words.

## For developers

The app is one web page with no build step and no libraries. Claude hosts it as an artifact with its own database. Read [docs/architecture.md](docs/architecture.md) for how the parts fit together, [docs/data-model.md](docs/data-model.md) for the data, and [docs/design.md](docs/design.md) for the look.

```
app/              the planner: index.html, app.js, styles.css, tokens.css, demo-data.js
skills/           the setup skill, with its own copy of the app and the check-ins
.claude-plugin/   plugin and marketplace manifests
prompts/          check-in templates with placeholders
docs/             architecture, data model, design, screenshots and GIFs
scripts/          privacy check, and build-plugin.sh (copies the app into the skill, makes the ZIP)
tests/            end-to-end tests and the screenshot script
```

Run the demo and the tests:

```
npm install
npm run serve            # http://localhost:8000, or /?new to start empty
npx playwright install chromium
npm test                 # drag, swap, undo, resize, setup interview, phone layout
npm run screenshots      # rebuilds docs/screenshots from the demo person
```

After changing `app/` or `prompts/`, run `./scripts/build-plugin.sh` so the skill's copy matches. The tests on GitHub check this. To release, publish a new release on GitHub with a tag such as `v1.0.1`. GitHub builds the ZIP and attaches it.

---

<p align="center"><sub>Made by <a href="https://github.com/Kimiollie">Kim Tran</a> with Claude. An independent project. MIT license.</sub></p>
