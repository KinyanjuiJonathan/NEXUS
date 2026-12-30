# NEXUS — AI Productivity & Time Command Center

NEXUS is a Windows 10/11 desktop app that combines tasks, scheduling, Kenya ⇄ Texas dual clocks, live countdowns, focus timers, reliable reminders, voice commands, and an **always-on-top floating overlay** that stays visible while you work in other apps.

**NEXUS · AI MAVERIX** — Powered by Digital Nomads 🇰🇪 🇺🇸

It is a real application: data is stored in a local SQLite database, reminders are delivered by a background scheduler (even with every window closed to the tray), and the optional AI assistant runs through the Rust backend so your API key never touches the UI.

![Dashboard](docs/screenshots/dashboard.png)

| Floating overlay — Standard | Expanded | Mini |
|---|---|---|
| ![Overlay standard](docs/screenshots/overlay-standard.png) | ![Overlay expanded](docs/screenshots/overlay-expanded.png) | ![Overlay mini](docs/screenshots/overlay-mini.png) |

<sub>Overlay screenshots use sample performance values from the browser preview; the desktop app shows your real CPU, GPU, VRAM, RAM and FPS.</sub>

More screens: [Calendar](docs/screenshots/calendar.png) · [Tasks](docs/screenshots/tasks.png) · [Focus](docs/screenshots/focus.png) · [World clocks](docs/screenshots/clocks.png) · [Voice/command preview](docs/screenshots/command.png) · [Light mode](docs/screenshots/dashboard-light.png)

---

## Contents

- [Features](#features)
- [Install (Windows)](#install-windows)
- [First five minutes](#first-five-minutes)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Voice commands](#voice-commands)
- [The floating overlay](#the-floating-overlay)
- [Auto Typer](#auto-typer)
- [TypeQuest](#typequest)
- [Accounts](#accounts)
- [Reminders & background behaviour](#reminders--background-behaviour)
- [AI assistant (optional)](#ai-assistant-optional)
- [Data, backup & privacy](#data-backup--privacy)
- [Development setup](#development-setup)
- [Build & test commands](#build--test-commands)
- [Architecture](#architecture) (full details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md))
- [Troubleshooting](#troubleshooting)
- [Known limitations](#known-limitations)

## Features

**Smart to-do list**: add, edit, delete (with Undo and a 30-day Trash) and complete tasks · priorities Critical/High/Medium/Low · deadlines with an explicit time zone · estimated duration · subtasks/checklists · notes · Work/Personal/Projects/Meetings plus custom categories · search and filters · drag to reorder (mouse or keyboard) · archive completed work · recurring tasks (the next instance is created when you complete one) · views: Today, Upcoming, This Week, Overdue, All, Completed, Archive, Trash, plus Calendar.

**Dual clocks, Kenya and Texas**: Kenya uses `Africa/Nairobi` (EAT, UTC+3, no DST). Texas uses `America/Chicago` (CST/CDT, DST handled automatically), switchable to El Paso/West Texas Mountain time. Clocks show time, seconds, date and weekday, in 12- or 24-hour format. There is also a converter, plus a 24-hour Kenya ⇄ Texas planner that highlights shared working hours.

> **El Paso note:** the IANA database has no `America/El_Paso` zone. El Paso is covered by **`America/Denver`** (MST/MDT), which NEXUS uses. `America/El_Paso` is accepted as an alias and automatically mapped.

**Countdowns and time tracking**: "Starts in 45 min", "Deadline in 2 h", "Overdue by 3 h", "In progress · 18 min left", with progress bars, deadline warnings and overdue badges · countdown, stopwatch and Pomodoro (focus / short break / long break), with start/pause/resume/reset/skip · time spent vs. estimate per task. All timers are computed from **persisted timestamps**, so they stay exact across sleep, hibernate, restarts and closing the app.

**Scheduling**: Day, Week and Month calendar · drag blocks to move them and drag the bottom edge to resize · drag appointments or task deadlines between days in Month view · click an empty slot to create · reserve time blocks for tasks · recurring appointments (move or delete one occurrence or the whole series) · double-booking detection with warnings · every appointment shown in Kenya and Texas time and **saved in its original time zone** · switch the calendar's display zone between Local, Kenya and Texas.

**Smart Reschedule**: for missed tasks and unfinished time blocks, NEXUS offers free future slots based on your working hours and existing calendar. It **never moves anything automatically**, and important appointments always need explicit confirmation.

**Reminders**: at time, 5/15/30/60 minutes before, or custom offsets · Windows toast notifications plus an optional chime · snooze for 5/10/30 minutes · delivered while minimized to the tray.

**Automatic work clock**: the clock starts by itself when you use the computer, pauses after **1 minute** (configurable) without keyboard or mouse input in any app, and resumes when you are back. The pause is backdated to your last input and the resume to your first, so idle time is never counted. Time while the PC is **locked, asleep or suspended**, and time while NEXUS is not running, is never counted either, and the day's total survives restarts. Use **Break** for a manual pause; **Clock out** stops tracking until the next day (or until you clock in again). Focus timers pause after 5 minutes idle or as soon as the PC locks or sleeps. Automatic tracking can be turned off in *Settings → Work clock & inactivity*.

**Auto-placement**: *Auto-plan* (Dashboard, Tasks, Calendar) fits your open tasks into **free working time** (your working hours and days, around existing appointments, with a buffer). It places the earliest deadline first, then by priority; it subtracts time already tracked, splits long tasks into blocks, never leaves tiny leftover blocks, and flags anything that would finish after its deadline. You get a preview and choose what to apply. New tasks that have an estimate are placed automatically, with an **Undo** button; this can be turned off in Settings. Existing appointments are never moved.

**Insights** (main app): clocked hours, focus minutes and completions per day · on-time rate · estimate accuracy (actual vs. estimated time) · your most productive hours and weekdays · focus by category · idle time excluded · completion streak · written findings such as "Tasks take ~47% longer than you estimate". Ranges are 7, 30 or 90 days, with optional coaching from Claude.

**History** (main app): a searchable, filterable timeline of everything done, including completed tasks (on time or late, time tracked), focus sessions, clock-ins and outs, auto-pauses and resumes, schedule changes and auto-planning. You can reopen completed tasks from it. **Clear history** deletes every entry after a confirmation; tasks, appointments, work clock totals and statistics are kept. Existing completed tasks and focus sessions were imported when upgrading.

**Dashboard**: tasks today, completed, pending and overdue · next appointment with countdown · active timer · focus time today · progress ring · 7-day completion and focus-minute charts · a timeline of today's appointments and deadlines · up-next list · missed items.

**Voice and natural language**: a microphone button and global shortcut capture **one command at a time** (never continuous recording), with keyboard input always available. Commands become structured actions. Destructive or ambiguous actions, and anything created by voice, show the recognized text and a preview first.

**AI assistant (optional)**: a summary of your day, what to do next, free slots, conflicts, project breakdown into subtasks, realistic time estimates, and reorganizing overdue work. All of this **works offline** with local heuristics; Claude can enhance it if you add an API key.

**Floating overlay**: always-on-top, draggable, resizable, adjustable opacity, pin/unpin, Mini/Standard/Expanded modes, **live CPU / GPU / VRAM / RAM / FPS and a temperature gauge** (like Xbox Game Bar), a **✓ button to complete the active task in every mode** (and checkboxes on every task in Expanded, plus a "Done today" list), work-clock controls, optional click-through with a global shortcut to disable it (or switch the feature off entirely), and it remembers its position and size per mode across monitors. See [below](#the-floating-overlay).

**Auto Typer**: types your text into any other app with a human rhythm: varied key holds and gaps, bursts, pauses, typos that get corrected and later revisions, ending with exactly your text. Formatting (`**bold**`, `*italic*`, `# headings`, or rich text pasted from Word / Google Docs) is typed as real formatting, never as symbols. See [below](#auto-typer).

**TypeQuest**: a touch-typing game in its own window: a campaign of eight worlds with bosses, a neon highway race, a space defence, interactive stories, code hacking, knowledge rounds and a Zen mode, with a trainer that learns your weak keys and fades the on-screen keyboard as you improve. Time in it counts as a break for the work clock. See [below](#typequest).

**System monitor**: live CPU, RAM (percentage plus used / total), GPU, VRAM and temperature with an animated graph, on the dashboard and in the overlay. Both read the same sample, so they always agree.

## Install (Windows)

1. Download the latest **`NEXUS_x.y.z_x64-setup.exe`** (NSIS, recommended) or **`.msi`** from the repository's GitHub **Releases** page, or from the **Actions → CI & Windows installer → Artifacts** of any build.
2. Run it. The NSIS installer installs per-user (no admin prompt). It bootstraps Microsoft Edge WebView2 if it's missing (it's preinstalled on Windows 10 21H2+ and Windows 11).
3. Start **NEXUS** from the Start menu.

The installers are currently **unsigned**, so Windows SmartScreen may say "Windows protected your PC". Click **More info → Run anyway**. Code signing can be added later (see Troubleshooting).

## First five minutes

1. Open NEXUS. Kenya and Texas time are live at the top of the dashboard and in the title bar.
2. Press **N** to add a task. Give it a deadline; the picker shows the equivalent Kenya and Texas time.
3. Schedule it: in the task editor, use **Schedule time block**, or press **E** for an appointment.
4. Press **▶** on the task to make it active, then start a focus session (dashboard or **Focus & Timers**).
5. Press **Ctrl+Shift+Space** to show the floating overlay, then keep working in any other app.
6. If you miss it, use **Reschedule** (Smart Reschedule) on the dashboard or the task.
7. Close the window. NEXUS keeps running in the tray, and everything is already saved.

A "Getting started" checklist on the dashboard tracks these steps for you.

## Keyboard shortcuts

**Global** (work anywhere in Windows; configurable in *Settings → Global keyboard shortcuts*):

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+Space` | Show / hide the floating overlay |
| `Ctrl+Shift+X` | Toggle overlay click-through (use this to get the mouse back) |
| `Ctrl+Shift+N` | Quick add task |
| `Ctrl+Shift+V` | Voice command |
| `Ctrl+Shift+H` | Show the NEXUS window |
| `F6` | Start / stop the Auto Typer (only claimed while the Auto Typer screen is open) |
| `Ctrl+Shift+Q` | Open TypeQuest, or put it away when it is in front |
| `Esc` | Stop the Auto Typer while it is typing |

**In the app:**

| Key | Action |
|---|---|
| `Ctrl+K` | Command center (type or speak) |
| `N` / `Ctrl+N` | New task |
| `E` | New appointment |
| `V` | Voice command |
| `/` | Search tasks |
| `1`–`7` | Dashboard, Tasks, Calendar, Focus, Insights, Auto Typer, Accounts |
| `,` | Settings |
| `Esc` | Close dialog |
| Calendar: `←` / `→`, `T`, `D` / `W` / `M` | Previous/next, today, day/week/month |
| Task list: focus the drag handle, `Space`, arrow keys | Reorder by keyboard |

## Voice commands

Speak (microphone button, `V`, or `Ctrl+Shift+V`) or type in the command center (`Ctrl+K`). Examples:

- "Add a task to finish my report tomorrow at 9 AM"
- "Remind me to attend the meeting at 4 PM Kenya time"
- "Move my meeting to Friday at 3 PM Texas time" (for a recurring meeting, only the next occurrence moves)
- "What tasks do I have today?" · "Show my upcoming appointments" · "What's overdue?"
- "Start a 25-minute focus session" · "Start a timer for 10 minutes" · "Pause the timer" · "How much time is left?"
- "Mark my current task as complete" · "Delete the grocery task" (always confirmed, and restorable)
- "Schedule a call with Amina on Thursday from 2 to 3 PM Kenya time"
- "Show the overlay" · "What should I work on next?" · "Summarize my day"

**Time zones you can say:** *Kenya time, Nairobi time, EAT* · *Texas time, Central time, CST/CDT* · *El Paso time, Mountain time, MST/MDT* · *my time / local time*. Without one, your home zone (*Settings → Time zones*) is used.

**Speech engines** (*Settings → Voice input*): **Windows speech recognition**, the native WinRT recognizer, needs *Settings → Privacy & security → Speech → Online speech recognition* turned on. That Windows switch is your consent for Microsoft's speech service. A **WebView speech API** option is used if the runtime provides one. **Keyboard only** is always available.

## The floating overlay

Toggle it with `Ctrl+Shift+Space`, the **Overlay switch at the bottom of the sidebar**, the title-bar button, *Settings → Floating overlay → Show the floating overlay*, or the tray menu. Closing the overlay with its ✕ only hides it: NEXUS, reminders and timers keep running, and any of those controls brings it straight back.

- **Modes**: *Mini* shows the active task and countdown. *Standard* adds both clocks, progress, the next event, and voice/add buttons. *Expanded* adds quick add, a compact task list you can tick off, voice commands, and your schedule. Double-click the header, or use the expand button, to cycle modes.
- **Move** it by dragging the header. **Resize** it with the bottom-right grip. Size is remembered **per mode** and position across restarts.
- **Pin** keeps it on top; unpin to let other windows cover it. Set **opacity** in Settings.
- **Performance stats**: CPU, GPU, VRAM (used / total), RAM (**percentage** plus used / total) and FPS appear in every mode, updated once a second. Values at 90% or more turn amber. Turn them off with *Settings → Floating overlay → Show system performance*. Sampling only runs while the overlay is visible.
  - **CPU**: whole-system usage from the `% Processor Utility` counter, the figure Task Manager shows on Windows 10/11 (falling back to processor busy time where that counter is missing). The overlay and the dashboard share one reading per second, so they never disagree.
  - **Usage colour** (CPU, RAM, GPU and VRAM): green below 60%, yellow from 60%, red from 80% (changeable in *Settings → Floating overlay*). The figure, the dashboard tile and every part of the graph take the colour of their level, so the graph's history shows when usage was up. A value hovering at a threshold does not flicker: it has to drop 3 points below before the colour steps back.
  - **RAM**: memory in use as a percentage of installed memory, with used / total underneath.
  - **Live graph**: press the graph button in the overlay header, or click any stat, for an animated graph of that metric over the last minute (Standard and Expanded modes). Switch metric with the tabs above the graph or by clicking another stat; click the graphed stat again to close it. One graph is shown at a time. The line glides between one-second samples using a transform-only animation, so it adds no measurable load.
  - **GPU / VRAM**: the GPU with the most dedicated memory, read from the same Windows performance counters Task Manager uses (NVIDIA, AMD and Intel; Windows 10 1709+). GPU % is the busiest engine (3D, copy, video…), matching Task Manager.
  - **FPS**: the frame rate of the app in the foreground (or the busiest app drawing frames if NEXUS itself is focused), measured by counting DirectX 9–12 present calls, as PresentMon and Game Bar do. Hover the value to see which app it belongs to. Vulkan/OpenGL titles that don't present through DirectX show "—".
  - **FPS permission (one-time):** Windows only lets administrators or members of the **Performance Log Users** group read these events. Without it, FPS shows a 🔒. To fix it without running NEXUS as admin, open **Terminal (Admin)**, run the command below, then **sign out and back in**:

    ```bat
    net localgroup "Performance Log Users" "%USERNAME%" /add
    ```

    Alternatively, turn FPS off in Settings and keep the other stats.
- **Temperature gauge**: GPU temperature comes from the graphics driver's adapter performance data (the value Task Manager shows), which works on most modern NVIDIA, AMD and Intel GPUs. **CPU temperature** is read from the sensors Windows exposes (ACPI thermal zones). Many PCs only expose these to administrators, or not at all, so CPU may show "—"; hover the tile for details. The gauge turns amber at 70 °C and red at 85 °C. You can choose °C or °F in Settings.
- **Auto Typer face**: the keyboard button at the top of the overlay (or **Typer**, or **In overlay** on the Auto Typer screen) turns the overlay over to the Auto Typer. It shares the text box and settings with the Auto Typer screen, has a start ring with the countdown and progress, one-tap speed/typo/countdown/format presets, Lock, Enter and repeats, **Paste** and **Type clipboard**, and your recent texts. The start/stop key (F6) works while it is showing. Press the button again to turn back.
- **Complete tasks from the overlay**: the green ✓ next to the active task completes it, with Undo. In Expanded mode every task has a checkbox and "Done today" lists what you finished.
- **Work clock**: the Standard and Expanded modes show clock in/out, break/resume and the session timer, and Mini shows the session time.
- **Click-through** lets mouse clicks pass to the app underneath. Press **`Ctrl+Shift+X`** (configurable) to turn it off again; the tray menu and *Settings → Floating overlay → Click-through is on* also switch it. To **disable click-through completely** (so it can never get turned on by accident), switch off *Settings → Floating overlay → Allow click-through*; the overlay button, global shortcut and tray option then do nothing.
- **Multi-monitor**: if the monitor it was on is disconnected, or the resolution changes, the overlay is moved back onto a visible screen (top-right of the primary monitor).
- **Performance**: it renders once per second and stops completely while hidden. Animations are minimal, with no video or polling, to avoid affecting games, calls or remote desktop.
- **Limits** (by design): it won't draw over **exclusive-fullscreen** games (use borderless/windowed mode), the lock screen, UAC prompts, or DRM-protected content. NEXUS deliberately doesn't try to bypass these OS security boundaries.

## Smart scheduling

Press **AI Schedule** in the Dashboard header (also on the Calendar) to open a compact panel, then type or dictate what you need:

> Repairing Mineh's phone today, in around 3 hours, preferably in the evening Kenya time.

NEXUS reads the task ("Repair Mineh's Phone"), the day (today), the length (about 3 hours), the preferred part of the day (evening) and the zone (Africa/Nairobi), checks the calendar, schedules it in a free slot and replies with the start, end and zone (and the Texas equivalent). It is in the To-Do list and on the calendar at once. Everything runs on your PC; no AI service is involved.

**It is a conversation.** NEXUS remembers what you have been talking about and matches references against your saved calendar:

> **You:** Schedule my gym session tomorrow at 6 PM Kenya time for one hour.
> **NEXUS:** Scheduled: Gym Session — Tomorrow 6:00 PM – 7:00 PM EAT
> **You:** I also need to finish reviewing my financial report. Schedule it before the time I'm going to the gym.
> **NEXUS:** Scheduled: Review Financial Report — Tomorrow 9:00 AM – 10:00 AM EAT · before Gym Session (tomorrow 6 PM) · No length given: 60 minutes assumed.

- **Several activities in one message**: "Tomorrow I need to review my financial report for two hours, attend a Zoom meeting at 3 PM, and go to the gym at 6 PM. Schedule the report before my meeting." creates three entries, the meeting as a fixed appointment, the report before it.
- **Before / after are real constraints**: the chosen times must satisfy them, including chains (C after B, B after A). If an arrangement is impossible NEXUS says why and offers the nearest free times; nothing is created until you choose.
- **Changing things**: "Move that task to after my meeting", "Move the first task to tomorrow", "Give me 30 minutes between those two activities", "Make the Zoom meeting fixed", "Reschedule everything except my interview", "Put the phone repair task before my evening appointment", "Schedule the remaining work after lunch".
- **Never invents anything**: if "my dentist appointment" is not on the calendar it says so and schedules nothing against it; if "my meeting" could be two meetings it asks which.
- **No duplicates**: referring to a task that is already in the To-Do list gives that task a time (using its saved estimate) instead of adding it again.
- **Voice**: the microphone button dictates one instruction at a time into the text box, where you can check and edit it before sending. The microphone is off again as soon as that instruction ends, you press stop, or the panel closes. It uses the speech engine chosen under *Settings → Voice input*.
- The panel is closed by default; minimising it (the – button or Esc) keeps the conversation and any unsent text, also across restarts.

- **Writes the title for you.** The activity becomes a short, action-style title and the scheduling details stay out of it: "Repairing Mineh's phone today, for around 3 hours…" → **Repair Mineh's Phone**; "I need to finish my financial report tomorrow morning" → **Complete Financial Report**; "Schedule a Zoom interview with James on Friday at 4 PM" → **Zoom Interview with James**. Names and acronyms are kept as written. Click an entry in the reply to open and rename it, or edit the task later; the request as you typed it is saved in the task's notes.
- **Understands**: today / tomorrow / "next Friday" / "this weekend" / dates · morning, afternoon, evening, "later tonight" · lengths ("about 2 hours", "1h30", "half an hour") · exact times ("at 3pm", "3:00 PM to 4:00 PM") and approximate ones ("around 4", "in two hours") · deadlines ("by Friday 5pm", "before my next meeting") · "Kenya time" / "Texas time".
- **Asks instead of guessing** when two readings would give different schedules: "today, in 3 hours" (how long, or how soon?), "at 9" (morning or evening?), "next Friday" said early in the week.
- **Never double-books.** Everything already on the calendar is unavailable, with the scheduling buffer around it. If nothing is free where you asked, it offers the closest alternatives to pick from and creates nothing until you choose.

**Fixed appointments and flexible tasks.** Every calendar entry is one or the other (appointment editor → *Scheduling type*):

| | Fixed appointment 🔒 | Flexible task |
|---|---|---|
| For | Meetings, calls, interviews, classes | Time reserved to work on a task |
| Moved automatically | Never | Yes, if not completed or if a fixed appointment needs its time |
| Its time | Blocked for everything else | Blocked until it is moved |
| In the calendar | Solid, with a lock | Dashed outline |

Appointments you create are fixed unless they are a block for a task; a request with a set time for a meeting, call, interview and similar is made fixed automatically.

**Unfinished tasks are re-planned, never completed for you.** Only you mark a task complete. When a flexible block's time passes with its task still open, NEXUS moves the block to the next suitable free time: critical and high priority first, then the nearest deadline, inside your working hours or the part of the day you originally asked for. The block is moved (not duplicated), marked *Auto-rescheduled* in the calendar and To-Do list with its previous times, recorded in History, and you get a notification with Undo. If the only free time is after the task's deadline, or the block has already been moved four times, NEXUS stops and asks you, proposing a time. This check runs every minute, at start-up and when you return from sleep or lock.

**The work clock decides what was done.** A flexible task only uses up its reserved time while the work clock is running. Time away from the computer (inactivity, lock, sleep, or not being clocked in) does not count. When the block ends with the task still open:

- nothing clocked: the whole block is pushed forward to the next free time;
- part clocked: only the rest is moved (“40 min of 2 h clocked, 1 h 20 min left”), and the clocked time stays with the task;
- later flexible tasks that are in the way are pushed along behind it in their original order, around fixed appointments. Tasks with a deadline keep their time;
- all of it clocked: the block stays, the task stays open, and NEXUS asks whether it is finished (**Mark complete**). It is never completed for you, and it is not listed as missed.

Fixed appointments are not affected: they start and end by the clock on the wall.

While a task's time is under way the dashboard shows **Current task**: whether the clock is counting (*Working*, *Away since 10:42 · not counted*, *On break*, *Not clocked in*), how much of the planned time is clocked, and **Complete**. If the clock skipped time while you were working away from the keyboard, **I was working** counts it (the same choice is offered in the *Welcome back* notice); the work clock total is corrected too. The overlay shows the same status next to the task under way.

**Reschedule all** (Calendar and Tasks) moves every open task's reserved time at once: later by 30 minutes up to a week (or any number of minutes), or starting again from a date and time you pick. A preview lists each task's old and new time before anything changes; fixed appointments stay where they are and tasks are fitted around them, and the notification afterwards has Undo.

**When do you intend to work?** Working hours are not a fixed 9-to-5. On the first use of each day NEXUS asks when you plan to work: a start time in **Kenya or Texas time** and roughly how many hours (8 by default). Any day of the week and any hour is fine, including evenings, nights that run past midnight and weekends; a day can also be marked as not working. Two 24-hour tracks show the same hours in both zones as you choose. Tasks are planned, pushed and rescheduled inside the answer; a day you have not answered for follows your latest answer. Change it any time from the *Hours* link on the Work clock card or *Settings → Time zones & working hours*, where the daily question can also be turned off. Until the first answer, the fixed hours in Settings apply, every day of the week.

**The queue.** *Up next* on the dashboard lists what is scheduled, in order (switch to *Priority* for the old view). Each flexible task has up and down arrows: it trades places with its neighbour, and nothing else moves. Fixed appointments carry a lock and cannot be moved from there. The same arrows are on the overlay's schedule.

**One schedule everywhere.** The Dashboard, the Tasks page, the queue, the Calendar and the overlay all read the same stored tasks and calendar entries; none keeps its own copy. Creating, editing, completing, deleting, restoring, rescheduling or reordering in one place shows in the others at once and is saved straight away, so it is still there after a restart.

**Task lists.** Every open task is in exactly one of *Today* (late tasks on top), *Tomorrow & later* and *No date*; *All open tasks* is the three together. They place a task by when it is really happening: its deadline, or the time reserved for it on the calendar (a task scheduled by voice, Smart Schedule or Auto-plan often has no deadline, only its block). *Work order* is the schedule in order. *Completed*, *Archive* and *Trash* list what was finished, archived or deleted, with restore and delete-for-good. Every count is computed from the same list it sits next to.

**Changing the work order.** Drag a task by its handle (Dashboard *Up next → Work order* and *Tasks → Work order*), or use its arrows. The task takes over the start time of the place it lands in: move B above A and B starts when A was going to, with A after it. Tasks further down follow by their own lengths, inside your working hours and around fixed appointments. *Undo* is in the notice.

**Split tasks.** A task that had to be split into several blocks stays one task (one row in the queue, “2 parts”). Whenever its whole length fits in one piece again, after a reorder, a reschedule or simply because something moved away, the parts are joined into one block. Its total time, clocked time, notes and everything else are kept; a task longer than the longest block allowed in Settings stays in parts on purpose.

**Calendar at a glance.** *Fit day* (on by default, next to *Roomy*) sizes the hours so the whole waking day, from getting up to going to sleep, is visible without scrolling. Task blocks take their category's colour and carry a flag when the priority is high or critical; a block too short for two lines shows its time beside the title. Slide the days sideways one at a time with a trackpad, Shift + wheel, or the small arrows beside the hours; *Today* snaps back.

**Zoom and depth.** The zoom control (slider with − and +, next to *Fit day*) changes how much time fills the screen; Ctrl + wheel zooms around the pointer and `+` / `−` / `0` work from the keyboard. Zoomed in, blocks show their length, checklist progress and notes. Blocks are drawn as raised tiles that lift under the pointer, a hairline shows the time being pointed at, and views and days move into place with a short animation.

**Calendar.** Day, Week, Month and Agenda views; search and filters (tasks, appointments, overdue, completed); click the date to jump anywhere. Working hours are lit. Completed blocks are greyed and struck through, overdue ones red, the one under way glows green. Drag a block to move it, to another day, or hold it at the left or right edge to carry it into the next or previous week; drag its top or bottom edge to change its length. While dragging, the block snaps to the end or start of neighbouring blocks (a dashed guide shows the alignment) and otherwise to the quarter hour; hold **Alt** for exact minutes, **Esc** cancels. Snapping never stacks two blocks; dropping one squarely on another still asks before double-booking.

**Time zone & working hours** (globe button in the top bar, any time). Pick the zone times are shown and typed in: Kenya, Texas, UK, US East/Mountain/West, Australia, or any other. Switching zones moves nothing: every task keeps its actual moment, and daylight-saving changes are handled. Below it, set hours per weekday (*Set hours*, *Day off*, or *Flexible* to follow your daily answer), and *Reschedule tasks into these hours* when you want the plan redone.

**Scheduling order.** Tasks are scheduled **first in, first out** by default: in the order you added them. *Settings → Smart Scheduling → Scheduling order* (also on the Work order list) switches to *Priority* (critical first), *Shortest estimated time first* or *Nearest deadline first*; the choice is used by Auto-plan, by automatic rescheduling of unfinished work, and by **Reorganise**, which puts the whole queue in that order on request.

**Start now.** You do not have to wait for a task's time. The play button on every queue row, **Start now** on the *Next appointment* card and on the suggested task, and “…now” or “…in a minute” typed into AI Schedule all do the same thing: the task begins in the next minute, exactly (not at the next free slot, and whatever the working hours say), the work clock starts counting, and it becomes the current task. Tasks that were in the way follow straight after it in their existing order (first in, first out); only a fixed appointment is stepped over. If another task was under way it continues afterwards with the time it still needs. A task with no time reserved can be started the same way. The notice lists what moved, with Undo.

**Predictable changes.** Open a task's row in the queue (the chevron) for its checklist and actions:

- **+15 min / +30 min / +1 hour / +2 hours / −30 min** moves the task by exactly that much. The tasks after it are pushed along in the same order, each only as far as it has to go; a task that was not in the way does not move. Only a fixed appointment or personal time in the way sends something further.
- Making a task longer (dragging its edge in the calendar, or editing its end time) pushes the following tasks to the next free times in the same way.
- **Start now** (or **Switch** on the *Current task* card) replaces the task under way with another from the queue. The first task keeps the time already clocked and continues straight afterwards with what it still needs.
- Every change ends with a notice listing each task that moved with its original and new time (“Report: 9:00 AM–10:00 AM → 10:00 AM–11:00 AM”), and **Undo**.

Clicking a task in *Up next* opens the task itself, with its notes, subtasks and checklist; subtasks can also be ticked straight from the queue row.

**Daily routine** (Calendar → *Routine*, or the globe button → *Daily routine*). On by default, every day of the week, in Kenya time:

| | |
|---|---|
| 11:30 PM – 6:30 AM | Sleep (7 hours; never less than 6) |
| 6:30 – 8:00 AM | Wake up, exercise, get ready, breakfast |
| 8:00 – 8:30 AM | Admin & planning |
| 8:30 AM – 1:30 PM | Work sessions 1–3 (90 minutes each, 15-minute breaks) |
| 1:30 – 2:30 PM | Lunch |
| 2:30 – 5:45 PM | Work sessions 4–5 |
| 9:00 – 10:30 PM | Gym, Monday to Thursday |

Every time, length, the number of sessions and the gym days can be changed; the editor refuses less than 6 hours of sleep or more than 12 hours of work in a day. Tasks are planned inside the work sessions, and nothing is scheduled over sleep, the morning routine, admin time, lunch or the gym, whichever screen the change is made on. Breaks are a guide: a task longer than one session runs through the break instead of being cut in two. The calendar shows the routine behind your tasks. If the computer is still in use when sleep time starts, NEXUS says so once; it cannot switch the computer off for you. A day you give hours for by hand follows those hours instead, and with the routine on the daily “when do you intend to work?” question is not asked.

**A routine that adapts (freelance).** *Daily routine → Adapt to how my day really goes* is on by default. The times in the routine are then a starting point, not a timetable:

- **Still working at bedtime?** Sleep that is due moves later, half an hour at a time while you keep working, and keeps its full length; the next day's wake-up, morning and work shift with it, and tasks that would now fall into sleep move into the new day.
- **Away for four hours or more?** When you are back NEXUS asks whether that was your sleep, or your sleep and breakfast. *Yes* makes that stretch the sleep: your day starts now. *No* changes nothing. (A long break in the middle of a day is deducted from the next planned sleep instead.)
- **Admin and planning first.** After sleep, tasks that are admin or planning (by title or category: admin, planning, plan the day, emails, invoices, paperwork) go to the front of the queue, and the rest of today's tasks follow from the first working moment, in your scheduling order.
- **No fixed working hours.** The whole waking day after the morning routine is open for work, up to 12 hours; sessions, breaks and lunch are a guide.
- **The gym is the one fixed commitment**: its days and time never move and nothing is planned over it. Anything else stays flexible unless you mark it *Fixed Time – Do Not Reschedule*.

Turn the option off to get the plain timetable back.

**Picking dates.** Date fields (task deadline, appointment start and end, Reschedule all, the day to plan) open a calendar: click a day, set the time underneath, or use *Today*, *Tomorrow* or *In a week*.

Everything is configurable under *Settings → Smart Scheduling*: on/off, auto-rescheduling, protection of fixed appointments, notifications, the default time zone, the buffer, working hours, and what morning / afternoon / evening mean.

**One schedule everywhere.** The Dashboard, To-Do list, Calendar and the floating overlay all read the same stored tasks and calendar entries. Time reserved for a task follows the task: deleting the task takes its time off the calendar and out of the overlay's Schedule; restoring it from the Trash brings back time that is still ahead; completing it clears time that has not started (reopening restores it); renaming either one renames the other; emptying the Trash removes it for good. Deleting a repeating task asks whether to remove only this occurrence (the next one is scheduled) or the whole series.

The overlay's **Schedule** section (Expanded mode) lists what is under way, coming up and overdue in time order, with the start time and the time remaining, a lock for fixed appointments, and a note when nothing is scheduled.

### Extend and repeat

- **Extend** (current task on the Dashboard, or a task's row in the queue): give it 15 minutes to 3 hours more. The tasks after it move along in the same order; fixed appointments stay.
- **Repeat** (task rows, the queue, the current task): one more session as long as the last, either right after it or in the next free time. A finished task is repeated as a new task.

### Ambient mode

Left alone for a few minutes, NEXUS drifts between its overview pages like a live wallpaper; any mouse movement or key press returns you to your page. Change or turn it off in Settings → Appearance.

## Completing tasks

Marking a task complete always asks first: *Are you sure you want to mark "Repair Mineh's Phone" as completed?* with **Confirm Completion** and **Cancel**. This is the same in the To-Do list, the Dashboard, the Calendar and the floating overlay; voice and typed commands show what they will do and wait for confirmation too. Cancel changes nothing. After confirming, the completion time is recorded, every view updates, and the notification offers **Undo**. NEXUS never completes a task by itself.

## Dashboard

The dashboard reads top to bottom, and everything down to the system monitor fits on screen without scrolling: (1) the greeting with the AI Schedule, Auto-plan and New task buttons on one line; (2) Kenya and Texas time as two full-size clocks; (3) the work clock, **Next appointment** and **Today's progress** side by side; (4) the system monitor, with all readings and the live graph on one line; (5) four productivity numbers; (6) Up next, tasks completed and focus minutes over the last 7 days; then the active countdown. Each of the four numbers opens its details when clicked:

| Card | Opens |
|---|---|
| Tasks today | Today's tasks (due today, in progress, or with time reserved today) with time, priority and status; open, edit or complete each one |
| Completed today | What you completed today and when, with **Restore** for anything completed by mistake |
| Overdue | Open tasks past their deadline, the original deadline, priority and whether time is reserved; **Reschedule** opens Smart Reschedule |
| Focus time today | Today's total and each focus session with its duration and task |

## Tasks on the calendar

Every To-Do task with a due date appears on the calendar on that day, in Day, Week and Month views (Month shows the first few and a "+N more" link that opens the day). The calendar and the To-Do list are two views of the same data, so a change in one shows in the other at once.

- **Click** a task to open it (details, edit, due date). **Tick** its circle to complete or reopen it. **Drag** it to another day to reschedule; the time of day is kept.
- Pending tasks carry their priority colour, **high-priority** ones a flag, **overdue** ones are red with a warning mark, and **completed** ones are greyed and struck through.
- Tasks without a date are not on the calendar; they stay in the To-Do list, and the calendar says how many there are.

## Updates and feedback

**Versions.** NEXUS stays on version 1: releases are numbered 1.x.y and go up one step at a time. The full history is in [CHANGELOG.md](CHANGELOG.md) and in *Settings → About*. A release is published from the *CI & Windows installer* workflow (*Run workflow* → tick **publish**): it runs every test first, builds the installers and attaches them to a release named after the version. Installing a release over an older version keeps all data.

The version is shown next to the logo (**v1.1.0**) and, with the build it came from and the day it was built, at the bottom of the sidebar and in *Settings → About* (“v1.1.0 · build 845442c · 22 Nov 2026”), together with a list of what changed in each version. *Settings → About* also shows **Check for updates**, and a feedback form. Once a day (switch it off there) NEXUS asks whether a newer version has been published and tells you when there is one. It asks GitHub's API first and, when that refuses or cannot be reached (it allows only a few anonymous requests an hour from one internet address), reads the same answer from the public release pages; if neither answers, the notice says why and offers the download page; **Open download page** takes you to the installer, and installing over the old version keeps tasks, history and settings. After an update NEXUS says which version you came from. **Send feedback** opens a prefilled report in your browser with your version, and the one before it, attached; nothing is sent until you submit it there. Updates are not downloaded or installed silently: that needs signed releases, which this project does not publish yet.

## Auto Typer

Open **Auto Typer** in the sidebar (or press `9`).

1. Type or paste your text. The pad works like a word processor: select with the mouse or Shift+arrows, type over a selection, Backspace and Delete, **Ctrl+B / Ctrl+I**, Ctrl+Z / Ctrl+Y, and Bold, Italic, Heading and Plain buttons. Formatting is shown as formatting, with no `**` markers. Text pasted from Word, Google Docs or a web page keeps its bold, italic and headings; fonts and colours are dropped.
2. Press **Start** (or `F6` from any app while the Auto Typer screen is open), then click into the text box you want during the countdown. NEXUS never types into its own windows: if it is still in front, it waits for you.
3. Press `F6` or `Esc` to stop. Every key is released, and Caps Lock (switched off for the run) is restored.

**Live sources: Voice and Screen.** The switch at the top of the text card chooses where the text comes from. *Text* is the pad above. The other two show an **Input → Output** view and type as the input arrives:

- **Voice.** *Start dictating*, click into the text box you want, and speak. Each phrase is typed there, with capitals at the start of sentences and one space between phrases. Say “comma”, “full stop”, “question mark”, “new line” or “new paragraph” for punctuation and layout, “delete that” to remove the last phrase, “stop dictation” to end. It uses the voice engine and language from *Settings → Voice*.
- Dictation keeps one Windows recogniser open for the whole session, so nothing said between phrases is lost; the phrase being spoken is shown as it forms. *Keep up with my speech* types fast and without deliberate typos so the typing does not fall behind. Accuracy is that of Windows speech recognition for the language chosen in *Settings → Voice*: it needs *Online speech recognition* switched on in Windows (Settings → Privacy & security → Speech), and a clear microphone signal (watch the level meter).
- **Microphone.** Above the input, NEXUS shows the microphone in use, a live level meter (so a muted or wrong microphone is obvious), a *Test* button and any other microphones found. Dictation listens through the Windows default input device; *Change* opens Windows sound settings to choose another.
- **Screen (beta).** *Select region*: NEXUS steps aside and a see-through sheet opens on every monitor; drag a rectangle over the part of any screen to follow (Esc or right-click cancels). *Read once* shows what NEXUS sees there. *Start following* reads the region every second (0.5 to 5 s) and types whatever newly appears into the text box you click in. Reading uses the text recognition built into Windows and happens on this PC. To keep recognition flicker out of your text, a line is typed only once it has been read the same way twice, nothing is typed twice, and a line that keeps growing (live captions, a message being written) only has its new part typed. Keep the region away from the text box being typed into, or NEXUS will read its own typing.
- *Type into the other app* can be turned off to collect the text in the output box only.

| Setting | What it does |
|---|---|
| Speed, Mistakes, Pauses | Raw keying speed, share of keys that get a typo (always corrected), and how long the pauses and breaks are |
| Technique | Touch typing (keys overlap when fast), two-finger or one-handed |
| Formatting | *Apply bold / italic* presses Ctrl+B / Ctrl+I around marked text (Word, Google Docs); *Drop markers* types plain text; *Type exactly as written* types the symbols |
| Lock onto the text box | Ignores mouse clicks while typing so a click can't move the cursor, and pauses if the window changes, carrying on when you return. Stop with `F6` or `Esc` |
| Revise with arrow keys | Off limits corrections to Backspace, for apps with autocomplete |
| US keyboard layout | Holds Shift for symbols; turn off on other layouts |

**Corrections take the shortest route.** A typo is fixed with the fewest keys: backspace over it and retype, or step back with the arrow keys when that is no longer. The Delete key is never needed, so apps where Delete misbehaves are not a problem.

**Every character is sent as its real key.** Punctuation such as `,` and `-` used to be sent as “Unicode input”, which programs that read raw key codes (remote desktops, virtual machines, some editors) misread: a comma arrived as `z`, a hyphen as `x`. Now every character your keyboard layout has a key for is pressed as that key, with Shift when the layout needs it; only characters with no key (accents on a US keyboard, emoji) are still sent as exact characters.

**Return to Dashboard After Inactivity** (*Settings → Auto Typer*, on by default): if the Auto Typer screen is left open with no keyboard or mouse activity anywhere for 5 minutes (configurable), NEXUS goes back to the Dashboard. It never happens while the Auto Typer is typing, and your text and settings are kept.

The target should be a plain text field: autocorrect, auto-indent or auto-closing brackets in the other app can throw corrections off. Apps running as administrator only accept the keystrokes if NEXUS runs as administrator too.

### Relay (a message to another app and the answer back)

On the Auto Typer screen, switch from **Auto Typer** to **Relay**. It is for answering chat messages with a chat assistant you already use in the browser (for example ChatGPT), without an API or any extra cost:

1. **Set-up, once.** Mark the part of the chat window where messages appear (for example WhatsApp Desktop). Save the place of the answering text box and of the chat's own text box: press **Save place** and hold the mouse over the box for 3 seconds.
2. **A message arrives.** With *Watch the chat* on, NEXUS reads the marked area every few seconds and has the new message ready; otherwise the key reads it. It then **waits for your key**.
3. **Key (F6 by default):** the message, with your optional instruction in front, is pasted into the answering box. You press Send there and copy the answer.
4. **Key again:** the copied answer is pasted into the chat's text box. You read it and send it.

Every click and paste on another app happens only on your key or the button. Pressing Enter after pasting is off by default for both boxes and can be switched on separately. The places are screen positions, so keep the two windows where they were, or save the places again.

### Opening the Auto Typer alone

**NEXUS Auto Typer** in the Start menu (search for "Auto Typer"), **Auto Typer alone** in the tray menu, or **Open alone** on the Auto Typer screen show only the Auto Typer, without the menu and the other pages. **All of NEXUS** brings the rest back. It is the same NEXUS underneath: reminders and timers carry on.

## TypeQuest

A touch-typing game inside NEXUS. Its aim is that your eyes stay on the screen: fast and accurate typing without looking at the keyboard. It opens in its own window (resizable, with minimize, maximize, pin on top, a compact and a floating size and full screen) and NEXUS carries on underneath.

**Opening it:** the **TypeQuest** button in the side bar, the card on the Dashboard, the tray menu, or `Ctrl+Shift+Q` from anywhere (the same shortcut puts it away again; configurable in *Settings → Global keyboard shortcuts*).

**Games**

| Mode | What you do |
|---|---|
| **Campaign** | Eight worlds, 56 missions and a boss at the end of each: Keyboard Foundations, Finger Mastery, Word Explorer, Sentence City, Speed Highway, Programming Universe, Precision Arena, Master Typist. A world opens when the boss before it is beaten; a one-minute placement trial can open the campaign at your level. |
| **Speed Highway** | A race seen from behind your car. Every correct key moves it, clean typing builds momentum, five clean words in a row light the nitro, a mistake costs speed. Computer rivals of adjustable strength, and your best run on each track comes back as a ghost. |
| **Keyboard Defender** | Words fall towards your base in rocks, fighters and missiles. The first letter locks on, the rest destroys. Waves, power-ups (shield, slow, bomb, repair), a boss every fifth wave, and difficulty that follows how you are doing. |
| **Adventure** | Five stories of five chapters (mystery, science fiction, business, adventure, fantasy) that move on as you type, with forks where typing a phrase chooses the path. |
| **Speed Challenge** | 15 seconds to 5 minutes, with live speed, accuracy and records. |
| **Code Hacker** | Real code in Python, JavaScript, TypeScript, HTML and CSS, SQL, PowerShell, JSON and terminal commands, typed exactly, optionally against a trace that every mistake shortens. |
| **Knowledge** | Type a short fact (technology, science, history, finance, geography, business, general knowledge), read why it matters, then answer a question about each from memory. |
| **Zen** | No clock, no score, quiet scenery and optional ambient sound. You can also bring your own text. |
| **Training Lab** | Drills built fresh from your own weakest keys, pairs, capitals and marks. |
| **Certification** | Timed tests with a fixed standard; a pass gives a certificate you can save as a picture. |

**How it teaches.** The game keeps a record of every key: how often it goes wrong, what you press instead, how long it takes to reach, which letter pairs slow you down, and how capitals, punctuation, numbers and symbols are going. Practice text is then weighted towards what is weak, inside ordinary words rather than as repetition. The on-screen keyboard shows every key in the colour of the finger that should type it, lights the next key and names the finger, and fades as you learn: all of it at first, then only the next key, then only after a mistake, then gone. Accuracy comes before speed everywhere: experience is earned by words typed well, and stars, ranks and certificates all need accuracy as well as speed.

**Progress.** Experience and levels, coins (earned only by playing, spent only on looks: avatars, cars, paint, themes, tracks), achievements, trophies, daily and weekly missions made from your recent typing, a monthly season generated on your PC, personal records, a ladder of computer rivals, and ten ranks from Keyboard Rookie to Typing Legend. A rank needs speed, accuracy, an even rhythm and key mastery shown in several kinds of exercise, and once reached it is kept. A streak that is missed is covered by rest days you earn, and is halved once rather than wiped. Nothing is sold for money.

**Analytics.** Current, average and highest speed, accuracy, practice time, words and keystrokes, change by day, week and month, charts, a keyboard heat map, finger-by-finger and letter-by-letter mastery, hard letter pairs, keys you mix up, results by mode, and every past round can be opened again.

**Around your work**

- **It never opens by itself and never takes the keyboard.** The game reads keys only from its own window while a round is on screen. Nothing is listened to system-wide, a round pauses the moment its window loses the focus, and text cannot be pasted into a round.
- **Time in the game is a break.** While the TypeQuest window is in front, a running work clock is paused, so practice is never counted as work; it carries on when you go back to something else (switch this off in the game's settings).
- **Sessions sized to the time you have:** Micro Challenge (15 to 30 seconds), Quick Practice (1 minute), Mini Game (3 minutes), Standard Mission (5 minutes), Extended Training (10 to 20 minutes) and Free Play. Any round can be paused or left with `Esc`; missions, drills and chapters that are left can be carried on later.
- **Optional suggestions.** When you come back after being away for a while, start a break or finish a task with time to spare, NEXUS can show a quiet note with a **Play** button (and, if you switch it on, a Windows notification). It is never shown while a focus timer runs, has a daily limit and a "Not today" link, and can be switched off in *Settings → TypeQuest*.
- **The NEXUS history** lists finished rounds and milestones, and the Dashboard card shows today's practice.

**Your progress** is saved after every round in the NEXUS database, so the automatic backups and a NEXUS export include it. *TypeQuest → Settings → Your progress* exports it to a file, restores it and resets it; these only ever touch the game, and a safety copy is written first.

## Accounts

For managing accounts on behalf of other people. Open **Accounts** in the side bar and sign in: the manager with Windows Hello (fingerprint, face or PIN) or the manager passcode chosen on first use; a tasker with their name and PIN. The area locks again when you leave it.

- **People**: account owners and taskers (someone can be both). Set a tasker's PIN here.
- **Accounts**: each has an owner, the owner's share of the profit (you keep the rest), a tax rate and a currency. One owner can have several accounts on different terms. Click a tasker's name on an account to assign or remove them.
- **Projects & tasks**: a project is in one account at a time; **Move** it, or **Copy** it so another account has the same project. Give a task to a tasker on that account at a fixed amount or hourly rate, with what the account earns for it. Tasks go assigned → in progress → submitted → approved → paid.
- **Overview**: revenue, tax, tasker pay, profit, owner's share, your share and what is still owed, per account and per currency, with tasker balances and a six-month trend. Tax is taken off revenue; profit is revenue minus tax, tasker pay and expenses; only approved work counts.
- **Ledger**: payments actually made (to taskers, to owners, tax, other income and expenses).

Taskers see only their own tasks, accounts and pay. They sign in on this computer; signing in from other devices would need a hosted server and is not available yet. The code lives in `src/accounts/` (types, `finance.ts`, `rules.ts`, `store.ts`, a swappable `backend.ts`) so other interfaces can reuse it.

## Linked chats (Auto Typer)

Send the Auto Typer's text box to a GPT conversation and get the reply back in NEXUS.

1. Under the text box, **Linked chat** → paste your OpenAI API key (platform.openai.com → API keys). It is stored in the Windows Credential Manager. API use is billed by OpenAI.
2. **New chat**: a name, the model, and instructions sent with every message.
3. Put text in the box (type, paste, or capture with the reading region) and press **Send to chat** or **Ctrl+Enter**. The first send to a chat asks for your agreement.
4. Use the reply: **Copy**, **Put in text box**, or **Type it** into another app. **History** shows earlier messages.

With **Send each reading-region capture to this chat** on, a right-click in the reading region sends what it captured, and the region's bar offers **COPY REPLY** when the answer is in. The connection lives in `src-tauri/src/linkchat.rs` (requests, streaming, key) and `src-tauri/core/src/openai.rs` (request body and stream parsing, tested); the app side is `src/lib/linkchat/` and `src/components/LinkChat.tsx`.

## Reminders & background behaviour

- Reminders are scheduled into SQLite and delivered by a **background thread in the NEXUS process**. It keeps running while all windows are hidden in the tray, which is why closing the window minimizes to the tray by default.
- To keep reminders working after a reboot, enable **Settings → Startup → Launch NEXUS when Windows starts**. It registers a per-user startup entry and starts NEXUS in the tray (`--minimized`).
- **Sleep and resume**: the scheduler compares wall-clock time against stored fire times, so anything that came due during sleep fires within about 15 seconds of waking. Reminders more than 12 hours stale (e.g. the PC was off overnight) produce a single "missed" summary instead of a burst of notifications.
- Recurring appointments always have reminders queued for the next two weeks, refreshed hourly and after every change.
- Snooze from the in-app toast (5/10/30 minutes) or use the default snooze length from Settings.

## AI (optional, off by default)

NEXUS is fully functional without AI, and the paid API is off unless you switch it on. For answers from a chat app you already use, without an API, see [Relay](#relay-a-message-to-another-app-and-the-answer-back). To enable Claude through the API:

1. *Settings → AI* → turn on **Use the paid AI service** and **Consent**.
2. Paste an Anthropic API key and press **Save key**. It's stored in **Windows Credential Manager** (via the Rust `keyring` crate) and can't be read back by the UI.
3. Use **Break down** in the task editor, or "Ask Claude to interpret" for unrecognized commands.

Only task/appointment titles, times, priorities and working hours are sent, and only when you trigger an AI action. Notes are not sent. Requests use model `claude-opus-5-5` by default (changeable in Settings), with structured JSON output for subtask breakdowns. AI suggestions are never applied without your click.

## Data, backup & privacy

**Counting PCs:** once a day every copy of NEXUS sends a random number made on that PC, the NEXUS version and the Windows version (10 or 11) to the project's own database, so the number of installations is known. Never names, tasks, accounts, chats or anything typed. It is automatic and has no switch. NEXUS Preview is never counted. `docs/nexus-users.sql` is the whole other end.

- **Where:** `%APPDATA%\com.nexus.productivity\nexus.db` (SQLite, WAL mode). Settings show the exact path.
- **Same place every time:** the folder comes from the app's fixed identifier, not from the version or the install location, so closing NEXUS, restarting Windows and installing an update all find the same data. The installer never touches it.
- **Automatic backups** in `…\backups\`: one a day (newest 14 kept), one every three hours while NEXUS is running (newest 8 kept), plus a full copy **before every schema migration, restore and import**. Only NEXUS's own rolling files are ever rotated out.
- **Start-up never empties anything.** The database is opened and checked before anything else. If it cannot be opened, is damaged, or is missing while backups exist, NEXUS does not create or overwrite a file and does not show an empty dashboard: it shows a **recovery screen** with what happened, where the file is, and every backup on the computer (date, size, how many tasks and calendar entries it holds). From there: **Try again**, **Restore the latest backup** (or any other), **Open the data folder**, or, only on request, start empty. Every choice first copies the current file into `backups\` as `nexus-set-aside-…`, so nothing is ever deleted.
- **Manual:** *Settings → Data*: **Back up database…** (`.db`), **Export JSON…** (portable, human-readable), **Restore backup…**, **Import JSON…**. Restore and import first save your current data, so they can be undone.
- **TypeQuest** keeps its progress in the same database (its own tables), so every backup above covers it. Its own export, restore and reset (in the game's settings) change nothing else in NEXUS.
- **Never in Git:** `.gitignore` excludes `*.db`, WAL/SHM files, backups, `.env` files and keys. No personal data, credentials or secrets belong in the repository.
- Nothing leaves your PC except optional AI requests you trigger, and Windows' own speech service if you use native dictation.

## Development setup

Prerequisites:

- **Node.js 22+** and npm
- **Rust (stable)** via [rustup](https://rustup.rs)
- **Windows:** Microsoft C++ Build Tools ("Desktop development with C++") and WebView2 (preinstalled on Windows 11). See the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).
- **Linux (for development/CI only):** `libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev libsoup-3.0-dev libxdo-dev`

```bash
git clone <your-repo-url> nexus
```

```bash
cd nexus
```

```bash
npm install
```

```bash
npm run app:dev
```

`npm run app:dev` starts Vite on port 1420 and opens the desktop app with hot reload. `npm run dev` alone serves the UI in a normal browser for fast UI work. In that mode data lives in `localStorage` and native features (overlay, tray, SQLite, global shortcuts) are stubbed. Add `?window=overlay` to the URL to preview the overlay.

## Build & test commands

| Command | What it does |
|---|---|
| `npm test` | Vitest unit/integration tests (time zones & DST, countdowns, recurrence, conflicts, Smart Reschedule, reminders, voice parsing, store CRUD/persistence, overlay geometry) |
| `npm run test:rust` | Rust tests for the persistence core (migrations, CRUD, reopen-from-disk, reminders queue, backup/restore, import/export) |
| `npm run typecheck` | TypeScript strict type check |
| `npm run test:all` | All of the above |
| `npm run build` | Production web build into `dist/` |
| `npm run app:build` | **Windows installer**: `src-tauri/target/release/bundle/nsis/*.exe` and `bundle/msi/*.msi` (run on Windows) |

**Reproducible installer builds:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs the tests on Ubuntu, then builds the NSIS and MSI installers on `windows-latest` and uploads them as artifacts. Push a tag like `v1.0.0` and the installers are attached to a **draft GitHub Release** as well.

## Architecture

```
┌──────────────────────── NEXUS.exe (one process) ────────────────────────┐
│  WebView2 "main" window          WebView2 "overlay" window (transparent,│
│  React + TS + Tailwind           always-on-top, click-through capable)  │
│        │  invoke / events                │                              │
│  ──────┴─────────────── Tauri 2 IPC ─────┴───────────────────────────── │
│  Rust shell (src-tauri/src): commands · tray · global shortcuts ·       │
│  overlay control · autostart · single-instance · window-state ·         │
│  reminder scheduler thread → Windows toasts · AI proxy (keyring) ·      │
│  WinRT speech                                                           │
│        │                                                                │
│  nexus-core crate (src-tauri/core): SQLite schema, migrations,          │
│  repositories, reminder queue, backup/restore/export                    │
└─────────────────────────────── %APPDATA%\…\nexus.db ────────────────────┘
```

Time-zone math, recurrence, countdowns, scheduling, voice parsing and assistant heuristics are pure TypeScript modules in `src/lib/`, covered by unit tests. See **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** for the module map, data flow, **database schema** and **migration strategy**.

```
src/
  data/        types (domain model) + backends (Tauri IPC / localStorage)
  store/       zustand app store (all mutations auto-save) + UI state
  lib/         time, countdown, recurrence, schedule, reminders, assistant,
               stats, overlayGeometry, perf, typer/{engine,controller},
               voice/{parser,execute,engine}, platform
  components/  UI kit, editors, command center, charts, shell
  views/       Dashboard, Tasks, Calendar, Focus, Clocks, Insights, Typer (+ Relay), Accounts, Settings
  overlay/     floating overlay app
src-tauri/
  core/        nexus-core: SQLite persistence, typer playback loop, perf maths (+ tests)
  src/         Tauri shell: commands, overlay, shortcuts, scheduler, ai, speech,
               perf, typer, win_input, win_cpu
```

## Troubleshooting

| Problem | Fix |
|---|---|
| **“Could not load your data: state not managed for field 'state' on command 'load_snapshot'”** (builds before this fix) | The window asked for its data before the database had been registered at start-up, most often right after Windows starts. **Your data was not touched.** Quit NEXUS from the tray icon (right-click → Quit) and open it again; it loads normally. Current builds register the database before any window exists and wait for it, so this cannot happen. |
| **A recovery screen instead of the dashboard** | The database could not be opened. Press **Try again** first. If that fails, **Restore the latest backup**; the file that is there now is kept in `backups\`. |
| **No notifications** | Windows Settings → System → Notifications: make sure notifications are on for NEXUS and Focus Assist / Do Not Disturb isn't hiding them. Use *Settings → Send test notification*. |
| **Reminders stop after restart** | Enable *Launch NEXUS when Windows starts*. Reminders need NEXUS running (in the tray is fine). |
| **Overlay is invisible over a game** | The game is in exclusive fullscreen. Switch it to borderless/windowed fullscreen. |
| **Can't click through to my app / can't click the overlay** | Press `Ctrl+Shift+X` (or use the tray menu → *Overlay click-through*). |
| **FPS shows a 🔒** | Windows blocks the frame-rate events for normal users. Add yourself to *Performance Log Users* (see [The floating overlay](#the-floating-overlay)) and sign out/in, or turn FPS off. |
| **FPS shows "—" in a game** | Nothing is drawing frames, or the game uses Vulkan/OpenGL without DirectX presentation. CPU/GPU/RAM still work. |
| **CPU temperature shows "—"** | Your PC's firmware doesn't expose CPU temperature to Windows for normal users. Running NEXUS as administrator may help on some PCs; GPU temperature still works. |
| **Work clock paused while I was reading** | No keyboard/mouse input for the idle limit (1 minute by default) counts as inactivity; it resumes on your next key press or mouse move. Raise *Settings → Work clock & inactivity → Pause after* if you want a longer limit. |
| **GPU / VRAM show "—"** | Your graphics driver doesn't expose GPU performance counters (very old drivers, some virtual machines or remote sessions). Update the GPU driver. |
| **Overlay is off-screen** | Press `Ctrl+Shift+Space` twice. It's moved back onto a connected monitor when shown. |
| **A global shortcut does nothing** | Another app owns that combination. Settings flags it; pick a different one. |
| **Voice: "privacy policy was not accepted"** | Windows Settings → Privacy & security → Speech → turn on *Online speech recognition*. Or type the command. |
| **Voice: "no speech language pack"** | Windows Settings → Time & language → Speech → add a language (e.g. English (United States)). |
| **Microphone blocked** | Windows Settings → Privacy & security → Microphone → allow desktop apps. |
| **SmartScreen warning when installing** | The installer isn't code-signed yet: *More info → Run anyway*. To sign, add a certificate per [Tauri's Windows signing guide](https://v2.tauri.app/distribute/sign/windows/). |
| **"Created by a newer version of NEXUS"** | You opened a newer database with an older build. Update NEXUS; your data was not modified. |
| **Something went wrong after a restore/import** | The previous data was saved as `backups\nexus-before-restore-*.db` / `nexus-before-import-*.db`. Restore that file. |
| **App won't start / blank window** | Make sure WebView2 is installed ([download](https://developer.microsoft.com/microsoft-edge/webview2/)). Your data is untouched. |
| **"Could not check for updates"** | The notice says why. Most often GitHub is limiting requests from your internet connection (its API allows only a few an hour from one address, which a shared office, mobile or VPN connection uses up), or the connection or a security program is blocking it. From v1.1.31 NEXUS then reads the answer from the release pages instead, and the notice has **Open download page**. On an older version, download the newest `NEXUS_…_x64-setup.exe` from the [releases page](https://github.com/KinyanjuiJonathan/NEXUS/releases/latest) once and run it over your current version; your data is kept. |
| **AI requests fail** | Check the key in *Settings → AI*, consent is on, and you're online. Everything else keeps working offline. |

## Known limitations

- Native speech uses Windows' online dictation service. Fully offline speech-to-text (e.g. a bundled Whisper model) isn't included yet; the engine abstraction in `src/lib/voice/engine.ts` and `src-tauri/src/speech.rs` is the place to add one.
- Snooze buttons are on the in-app toast; Windows toast action buttons aren't used.
- The overlay intentionally doesn't draw over exclusive-fullscreen apps, the secure desktop, or protected content.
