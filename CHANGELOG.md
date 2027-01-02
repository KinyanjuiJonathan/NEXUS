# NEXUS update history

NEXUS stays on version 1: every release is a 1.x.y number, raised by one step each time. Installing any release over an older one keeps your tasks, schedule, history and settings (they live in `%APPDATA%\com.nexus.productivity`, which the installer never touches, and the database is backed up before any change to its format).

## v1.1.77 (2 January 2027)

**Every place keeps its own tabs**
- Screens: every tab bar listened to the news for all bars, so with tabs in two places the last one to change was shown in both. Its own computers were hidden, and pressing a wrong tab said "This tab is no longer in the layout". Each bar now listens only to its own news, and reads its tabs again after every press.
- Screens: a message on the tab bar goes away by itself after eight seconds.

## v1.1.76 (1 January 2027)

**RustDesk computers by name, several in one place**
- Screens: a RustDesk window shows the computer's name, not its ID, so windows saved with Save what is open asked for an ID. NEXUS now finds the ID by that name in the list RustDesk keeps on this PC. It uses the names and IDs only; passwords stay with RustDesk. Layouts saved by 1.1.75 are filled in by themselves. A computer that is not found can be chosen from a list.
- Screens: several computers can share one place, as tabs. Their windows lie in the same spot, with the tabs on RustDesk's own bar, left of its +, minimise, maximise and close: one bar, not two. The tabs follow the window when it is moved, resized or maximised; the next computer comes where the last one was; minimise puts the whole place away; in RustDesk's full screen there is no bar. Press a tab to bring that computer to the front. The bar goes when the last of them closes. Open them, Only these and moving the card work for all of them at once.
- Screens, Add a window: RustDesk's computers are listed by name, and several can be added at once, together as tabs or each by itself.
- Screens: says so when RustDesk is set to open every connection in one window. That setting has to be off for windows to get their own places.
- Screens: RustDesk's own window with the list of computers is saved as a program. A window is put back in its place when the program moves it just after opening. Cards were drawn to the side when they only shared their left edge; they now stand where the windows are.
- Screens: closing a tab, or the window with its own X, closes the connection and takes the tab away. The computer stays in the saved layout.
- Screens: a computer that went offline has a red tab with a button to connect again. By itself NEXUS closes that window and opens it again in the same place once RustDesk has given up: after about a minute, then after 1, 2, 5 and every 10 minutes, only while nobody is typing. It can be switched off. NEXUS finds out from the lines about connections in RustDesk's log on this PC; a connection the other side ended is left alone.
- Screens: only windows NEXUS opened get tabs and are connected again. A computer opened in RustDesk itself stays a normal RustDesk window.
- This PC's taskbar stays hidden while the mouse is on a RustDesk window, so that the remote computer's taskbar at the bottom can be clicked. For each screen by itself, also for connections opened in RustDesk, and only when Windows is set to hide the taskbar automatically. Over other programs it comes up as usual. A button at the end of the tabs shows it, and the Start menu still brings it up. NEXUS puts it back when it closes, and at its next start if it stopped suddenly. Screens, Computer tabs, has the switch.
- Screens moved from the side menu to the Dashboard (key 8 still opens it): the saved layouts are a row that scrolls with the wheel, the arrows or its bar, each drawn small, with Open. Duplicate copies a layout; Switch to this puts the windows of the other layouts away first. Save what is open keeps computers that share a place as tabs.
- Screens: suggested arrangements, drawn small: side by side, one large, grid, all as tabs, tabs left and right, tabs on each screen. Undo puts the last one back. Computer tabs: four designs and full names, short names or numbers, the same for every computer.
- Release control: the list refreshes by itself every minute while it is open, and on coming back to NEXUS. Preview reads the version again before downloading. When it had been built again since the page was opened, the old checksum was compared with the new file, and the preview was refused.

## v1.1.75 (31 December 2026)

**A calmer calendar and a work order that follows**
- The list of due tasks above the cards is gone: a task with a card is shown only as that card, in Week, Day, Month and Agenda. In Agenda, Overdue leaves out tasks whose card is in the list below it.
- A due task without a card is still shown: in Week and Agenda at its due time between the cards, on the week's hour grid under the date, in Day in the side column, and in Month in its day.
- Changing the minutes of a task changes the work order at once. Shorter: the time is taken off from the end, a part that is not needed goes (a 3-hour task in parts of 2 h and 1 h becomes one block of 2 h, where 5 minutes of the second part used to stay), and the tasks after it come forward in the same order. Fixed appointments stay. Undo puts everything back.
- Changing the length of a task's block on the calendar also changes the task's own minutes, and a shorter one brings the next tasks forward.
- Calendar, Day: the hours take about half the width. Beside them are Now and Next, the day at a glance (done, planned, free), and the tasks without a time. The button on each plans it in the first free time it fits in.
- Tasks: Daily routine is above To do and Plan, with the activity on now, the next one, and Change my routine.
- Screens, new in the side menu for everyone: a layout is a set of windows (programs, RustDesk connections by ID, websites), each with its place on a monitor. Open all opens them one after another; Only this opens one and closes the others of the layout, or minimises them. Save what is open makes a layout of the windows as they stand; a card can be dragged to a half, a corner or the whole of a screen. Windows are closed the way their own X does, so a program can still ask to save. Passwords are never asked for or kept. A program that runs as administrator cannot be moved, and NEXUS says so.
- Archive, corrected: a postponement counts only when the task's turn had come. That is when its time ran out without work on it, or when it was put off while it was next. A task that was pushed to another day because an earlier one ran late, before its turn, is not counted. Earlier counts start again, since the fair ones cannot be told from the others, and tasks that were archived for postponements are offered back once.
- Overlay: Tasks and Auto Typer are switched under the work clock and the window keeps its size; the quick settings of the Auto Typer are behind a button when there is little room. Today's idle time is shown beside the work clock.
- Tasks: Daily routine in the side menu is folded away until it is clicked, and then shows today's activities.
- After the computer has slept: no "Welcome back, I was working on it" for that absence, and "I was working" leaves it out, including the minutes before it went to sleep. An absence with the computer awake is offered as before.
- Dashboard, Work clock: while a task is under way, a card under the clock shows the time the task still needs. Its digits roll, and its colour drains away as the planned time is used: blue, amber in the last quarter, red in the last tenth. It stands still while the work clock is paused, and says when the task would be done. With no task running, its place says so.
- Dashboard: the JSON / Excel button takes the place of AI Schedule. AI Schedule stays in the calendar, under Plan.
- Calendar, Day: a day is shown as raised cards, like the week, with the times down the side; a longer task has a taller card, and every part of the routine is between them. What is beside the day stays. View, Day as switches between Cards and Hour grid.
- Calendar: while something is under way, "You are here" is on its card and moves down it as its time passes, with the time left. That is so for tasks, appointments and the parts of the routine, in Week, Day and Agenda (the routine in Week and Day). With nothing under way it stands between the cards as before.
- Archive: starting an archived task brings it back: it leaves the archive, gets its time today from this minute, and is the current task.
- NEXUS Preview calls itself that at the logo, in the taskbar, in the tray and on the overlay. Its bar has What's new, a list of what the test build changed: choosing one goes there and shows how to try it, with Works and Problem beside it.
- NEXUS Preview takes a new copy of the real data every time it starts, and what was done in it before is gone; closing its window ends it instead of leaving it in the tray. The real NEXUS's data is only read.

## v1.1.74 (30 December 2026)

**A daily routine of your own**
- Calendar, View, Daily routine (also under Settings and Working hours): every activity can be renamed, given another length, moved up or down, or taken out. Add your own, with a name, a colour and the days they are on: after waking up, in their turn, or at a set time. Tasks are never planned over them.
- Continue later: postponing a task that was worked on keeps the time worked on the calendar as a record, where it was, and plans only the rest: later today, tomorrow, next week or at a time you choose. The time it still needs can be changed. The task stays in progress, and this does not count as a postponement towards the Archive. Also on the current task on the Dashboard. Undo joins it up again.
- Idle time, corrected: some PCs go on running for a while with their screen off after being sent to sleep, or while another program holds them awake, and that time was counted as idle. From being sent to sleep until somebody is back it now counts as asleep. The idle details show Computer on, Idle, Asleep and the share idle. Figures recorded before this version are not changed.
- Accounts is only shown on the manager's computer, the one connected to Release control. Records on other computers are kept, but not shown.
- Accounts, Fill from JSON: one form for platforms, clients, people, accounts, projects, tasks and ledger entries, which refer to each other by name. Every entry is shown before it is saved, with the reason when one is left out. What is there already stays as it is, unless "Also change what is already there" is on. Passwords, PINs, keys and ID numbers are never saved.
- Users: the manager's computer makes its own code, and the text to run in Supabase holds only its fingerprint. A code from before can still be used.
- Users, corrected: test builds were listed among the released versions, and the newest was shown as "Newest". They are now named apart and left out of the total.
- Calendar, Agenda: every day of the next 30 as a raised row, with its free time and each empty spot between the cards. Drop a card in a spot, or click it to plan something. Days with nothing planned are listed too.
- Calendar, Day: raised cards on the hour grid, with the empty spots marked. Month: raised days with the free time of each, and as many cards as fit. Day and Agenda have Now, Next and Free time left today on top.
- Start from a ready-made day: Simple day, Active day, Night shift, or Only sleep and work. Undo puts the old one back.
- The routine can follow your own time zone, besides Kenya and Texas time.
- New users start with the routine off and are asked once whether they want one. Everyone else keeps the routine they have, and is told once that it can be changed.
- Your activities show under their own names and colours on the calendar and the card board.
- No change to the data format.

## v1.1.73 (30 December 2026)

**Sleep when away works from the tray**
- Sleep when away, fixed: with the window hidden, Windows slows its timers to about one a minute, which NEXUS took for the PC waking up, so the waiting time began again and again. The time is now kept by the background monitor.
- Sleep when away, fixed: unfinished tasks, which NEXUS moves ahead while you are away, counted as "planned soon" and kept the PC awake. Now only appointments, their reminders, and deadlines of tasks with no time booked do.
- Settings, Startup, tray & sleep: a line says when the computer last went to sleep, or why it stayed awake. New option, off by default: "Sleep even if another program asks to stay awake".
- Work clock: "Started 9:18 AM" is when you clocked in; "Planned 11:18 AM – 11:30 PM" is your working hours for today. The counting has not changed.
- Tasks, Today: Postpone is an icon beside Archive and Delete, shown when you point at a task (or reach it with the Tab key).
- No change to the data format.

## v1.1.72 (30 December 2026)

**The calendar as a card board, and two tasks at once**
- Calendar, Week: a board of raised cards. Today is lifted out and wider; past days are dimmed. On top are Now (with Done and Postpone), Next, and the free time left today. Free slots sit between today's cards: drop a card in one, or click it to add something. A card dropped on another day keeps its time of day, or takes the first free slot it fits in. Fixed, important and repeating entries ask before they move, as before.
- The hour grid is kept for the Day view, and for the week under View, Week as, Hour grid. Search, filters, time zones, the routine, Month and Agenda work as before.
- You are here: a red marker with the time shows the present moment on the board, on the hour grid and in the Agenda.
- Two tasks at the same time: starting a task while another is under way asks "Both at once" or "Switch". Both show on the Dashboard (1 and 2 choose the one shown), in the overlay and on the calendar. Time on the work clock counts towards each task, and once in the day's total. Later tasks wait for both, and the automatic rescheduler does not pull the two apart. Two is the most.
- Settings, Startup, tray & sleep: "Let the computer sleep when I'm away", off by default, after 10 minutes to 2 hours. A notice comes 1 minute before, and any key or mouse movement stops it. The computer stays awake while the Auto Typer is typing, a timer is running, another program (a video, a call) asks for it, an appointment is under way, or something is planned in the next 15 minutes. A sleeping computer shows no reminders.
- One version collects every change until it is released. A test build can be built again under the same number with a higher build number, which takes back its approval. Release control shows the build, and does not approve or release one that was built again since the list was read. Copies on an earlier build of the same version are offered the newer one.
- No change to the data format.

## v1.1.71 (30 December 2026)

**Fewer, bigger updates**
- Release control: "Let updates build up before a release", at most N releases every D days (1 every 7 to begin with; up to 20 and 90). While the limit holds, approving only collects, also with "Release to everyone as soon as I approve" on and in NEXUS Preview, and the date of the next possible release is shown. When it comes, the PC that publishes is told once.
- "Urgent fix: release now" goes past the limit after a confirmation. Going back to an earlier version is never limited, and a withdrawn release does not count, so its replacement can go out.
- The moment of a release is noted, hidden, in its GitHub notes, so every PC with release control counts the same. For releases before this version, the day they were built is used.
- Release control reads the last 100 versions (30 before), so a long build-up is released with all its notes. It lists the newest five test builds, with the rest behind a button.
- No change to the data format.

## v1.1.70 (30 December 2026)

**How long the computer is on but idle**
- The Work clock card shows today's computer idle time beside the time worked; the card keeps its size. Pressing it shows the time on, the share idle, the longest idle times today and the last 7 days.
- Idle: no keyboard or mouse input for as long as the work clock's inactivity limit (1 minute unless changed), counted from the last input. A locked screen counts. Sleep, hibernation, switched off, and time while NEXUS is closed do not. Clocked in or not makes no difference.
- Recorded on this PC only, for 400 days, by the Windows part, so it is right while the window is minimised or in the tray.
- Insights: "Idle not counted" is now called "Away while clocked in", because that is what it measures.
- No change to the data format.

## v1.1.69 (30 December 2026)

**Create tasks from JSON or Excel**
- "JSON / Excel" in Quick add and New task. It copies an empty JSON form, a row of headings for Excel, or a request with the form for an AI assistant. A filled-in form or copied rows pasted into either input open the same window.
- Reads title, notes, priority, category (new ones are created), start, due, duration, time zone, repeat, reminders and subtasks, under many common column names; other columns go into the notes. Only a title is needed. Dates can be ISO, written out, the way Excel shows or stores them, or words such as "tomorrow 5pm"; for dates such as 03/04 the window asks which way round they are.
- Every task is listed before anything is added, with what could not be read. Rows marked done and names already on the list are left unticked. Up to 200 at a time. One message, one Undo.
- "Copy as JSON" gives the tasks that were read in the form's shape, so rows from Excel become JSON.
- Everything is read on this PC. No change to the data format.

## v1.1.68 (30 December 2026)

**Postpone a task from Today**
- "Postpone" on every task in Today, late ones included: Later today, Tomorrow, Next week (from Monday), or a chosen date and time. The first three use the first free working time and show it before you choose; a chosen time is used exactly, and flexible tasks there make room.
- The time reserved for the task moves with it (parts planned for later days stay), time already clocked is kept, and a due time that would pass first moves along. A task under way stops being active. Undo restores all of it.
- Moving to a later day counts towards the archive limit, as before. When this one would reach it, the window says so and offers to keep the task on the list.
- A repeating task can be skipped to its next date instead. Fixed and important appointments are never moved: the window says to change them on the calendar.
- No change to the data format.

## v1.1.67 (30 December 2026)

**Clearer task lists**
- Tasks page: To do (Today, Tomorrow & later, No date, All open tasks), Plan (Work order, Calendar) and History (Completed, Archive, Trash; folded until opened). "Tomorrow & later" replaces Upcoming and This Week and has the headings Tomorrow, This week, Next week and Later. Late tasks are at the top of Today, with their number in red in the menu, instead of in a list of their own.
- Every open task is in exactly one of Today, Tomorrow & later and No date. A late task stays in Today even when new time is reserved for it on a later day. A new task without a date is in No date, no longer in Today.
- "Queue" is called "Work order" everywhere.
- Adding a task that belongs in another list says which one, with "Show it".
- No task is changed by this, and there is no change to the data format.

## v1.1.66 (29 December 2026)

**Choose the dashboard's two clocks**
- Each of the two clocks on the dashboard has a list of places behind its name, with the current time and zone name (CST, EST…) of the common ones, and every other IANA zone below. There are always two different clocks: choosing the place the other one shows swaps them, and so does the button between them. Daylight time is followed automatically.
- Only the dashboard's clocks change. Working hours, reminders, the header, the overlay and "Texas time" elsewhere stay as they are.
- No change to the data format.

## v1.1.65 (29 December 2026)

**Installations counted automatically, and downloads by version**
- Every copy is counted from its first start, 5 seconds after opening and once a day, without a message. The switch in Settings → About is gone. When there is no connection it tries again every 5 minutes and as soon as the PC is online. What is sent has not changed (a random number, the NEXUS version, the Windows version) and is described in Settings → Backup & privacy and in the README.
- Accounts → Users → Downloads: how often the installers of each version were downloaded, from GitHub's public numbers.
- No change to the data format.

## v1.1.64 (28 December 2026)

**Bullets in the Auto Typer**
- "Bullets" in the Auto Typer and its overlay, or Ctrl+Shift+8, puts "•" before each selected line, or before the cursor's line when nothing is selected. Pressing it again takes the bullets away. Blank lines are skipped, bold and headings are kept, and "- " or "* " at the start of a line becomes "•". Ctrl+Z undoes it in one step.
- No change to the data format.

## v1.1.63 (28 December 2026)

**Settings in menus, a click-through button that works both ways, automatic archiving, and the number of users**
- Overlay: while click-through is on, the click-through button (and only it) still takes the mouse, in every size of the overlay, so it can be turned off where it was turned on. The shortcut and the tray option still work.
- Settings: an overview of seven groups with the current setting of each topic, a side menu with sub-menus, a search, one topic on screen at a time, and long explanations cut to their first sentence with "More".
- Tasks are archived automatically when they were postponed to a later day twice, are 14 days overdue, or have no due date, no work on them and 30 untouched days. A postponement is counted at most once a day, whether the user or NEXUS moved the task; work planned for a coming day that shifts along does not count. Counting starts with this version. Important and repeating tasks, and the task under way, are never archived automatically. The first clean-up asks. Archived tasks leave the calendar too, show the reason, and start afresh when brought back.
- Any task can be archived by hand, not only completed ones.
- Linked chats: Archive, Archived (read, restore, delete).
- Updates are looked for every hour and downloaded in the background. They install after 5 minutes away from the PC, or when NEXUS is closed, never while the Auto Typer is typing; at start-up after 30 seconds as before. "Later" waits a day.
- Release control: "Release to everyone as soon as I approve". Approving a build approves the ones it contains; builds after it keep waiting. "Withdraw it" on the current version sends everyone to the newest approved version before it.
- Fixed: a copy on a withdrawn test build stayed on it while "Get test builds" was on. After going back, NEXUS also offers to take this PC off a newer test build.
- Accounts → Users (manager only): PCs using NEXUS by day, week and month, by version and by Windows version. Each copy is counted once a day by a random number; it tells the user first and can be turned off. NEXUS Preview is not counted.
- No change to the data format.

## v1.1.62 (24 December 2026)

**Fixed: typing in windows**
- In dialogs such as Add person, the client file, Add accounts and Add platform, the cursor jumped back to the first field after every letter. The dialog moved it there each time it redrew instead of only when it opened, and closing over a redraw could also hand it back to the page behind.

## v1.1.61 (24 December 2026)

**Texas time is always current, and Texas hours follow the clock change**
- "Time zone & working hours" read the time once, when NEXUS started, and showed that until the next start. Its times are now live while it is open, as are those in "When do you intend to work?".
- Days without hours of their own follow the latest answer at its clock time in the zone it was given in. Hours given as 8 AM Texas time stay 8 AM in Texas, so in Kenya they move from 4 PM to 5 PM in November and back in March. Hours given in Kenya time do not move in Kenya.
- Weekly hours, the routine's wake-up and the gym were an hour off on the day of a clock change.
- The clocks in the header, the dashboard and the overlay already followed the change; tests now cover both changes to the minute.

## v1.1.60 (23 December 2026)

**Accounts: documents, and 286 platforms with payment and review information**
- Documents for each person and project, by kind (CV, project details, documentation, source code, image, other). Files up to 500 MB are copied into the NEXUS data folder; a linked folder is only remembered. Common document types open in their usual app; anything else, programs and scripts included, is only shown in its folder.
- Documents are manager only and are not encrypted by NEXUS. The files are not part of the database backups, and NEXUS Preview shows the list without the files.
- Platform catalogue: 286 platforms in thirteen groups. Where the sources did not say how a platform pays, it reads "Not stated".
- Public information on 90 platforms: payment verdict and main complaint, open listings, and Trustpilot score with its number of reviews. The sources and dates are in `src/accounts/evidence.ts`.
- The manager's own platforms and own ratings.
- No change to the data format: these are new kinds of record in the existing table.

## v1.1.59 (23 December 2026)

**Accounts: a private file on each person and project**
- People, clients and projects each have a private file with star ratings, dated reviews, notes and links. People are rated on quality, reliability, communication and knowledge; projects on pay, supply of tasks, clarity and whether you would take them again.
- Only the manager sees the file. It is taken out of everything a signed-in tasker's side receives, and a copied project starts without one.
- Notes are stored with the rest of the Accounts data and are not encrypted; the box says so.
- Fixed: the Add and Edit person window was positioned inside the People card, so it opened low and could be cut off.
- No change to the data format.

## v1.1.58 (23 December 2026)

**Accounts: clients, platforms, statuses, tax held and referrers**
- Clients tab (manager only): each client with their client number and all their accounts in one table, with status, has-work, the taskers helping, revenue and tax held. Search and filters, including "Has work, no tasker helping" and "Check-in due".
- Platform catalogue of 104 platforms, researched in December 2026, in ten groups, each marked as usually 1099, W-2 or either. "Add accounts" on a client adds one account per ticked platform. A Platforms tab lists them all.
- Accounts gained: platform, paid-as (1099 / W-2), status (eight built in, or your own wording), has work and what the work is, referrer and percentage, dates (opened, activated, first project), a check-in date and dated history notes.
- Money: new accounts default to 15% withholding. An account's own page records earnings, working expenses and tax paid, and shows revenue, tax, tax paid, tax held, expenses, referrer, profit and the owner's share. The referrer's share is their percentage of revenue after tax and counts as a cost; "Paid the referrer" is a new ledger entry.
- People: a client number (unique) for owners, and a Referrer role.
- Taskers signed in on their side see none of this: no referrer, owner, history, tax or money of the accounts.
- No change to the data format: the new details are stored inside the existing records.

## v1.1.57 (22 December 2026)

**Bundle test builds into one update**
- Release control (Settings → About) now gathers every test build since the latest full release under "Next update". Each build can be approved, or have its approval taken back, without being released. The approval is kept in the release's name on GitHub ("(approved)"), so the preview and the normal NEXUS see the same approvals.
- "Release all" publishes the newest test build, which holds every change before it, once all of them are approved. "Release without every approval…" is there for when you want to override that. The release notes every copy sees list every version in the update, newest first.
- NEXUS Preview's checklist covers the whole next update, grouped by version. "Approve" approves this build and those before it. "Approve and release now" (on the newest build) releases the whole update.

## v1.1.56 (22 December 2026)

**Updates install NEXUS again, not NEXUS Preview**
- Releases from v1.1.51 to v1.1.55 carry two installers: NEXUS's and NEXUS Preview's, and the Preview's comes first in GitHub's list. NEXUS took the first file ending in "-setup.exe" as its update, so updating installed and opened NEXUS Preview instead of updating NEXUS. NEXUS's own data was never touched.
- NEXUS now takes its own installer by its exact name ("NEXUS_<version>_x64-setup.exe") and never one with "Preview" in it. The Preview's installer is now named "NEXUS-Preview_<version>_x64-preview.exe", so even older copies of NEXUS updating to this version pick the right file.

## v1.1.55 (21 December 2026)

**Captures always reach the clipboard**
- After each right-click capture in the reading region, the whole Auto Typer text box is copied straight through the Windows clipboard. Previously it was copied through the NEXUS window first, which doesn't have focus while you're right-clicking the region, so Windows could refuse it. One Ctrl+V now pastes everything captured.

## v1.1.54 (21 December 2026)

**Important appointments stay until you mark them done**
- An appointment marked Important (★) is never moved automatically: not when its time passes unfinished, not to make room for a fixed appointment, not when finished work pulls later blocks forward, and not in the queue. Other blocks are fitted around it, like a fixed appointment. Moving it by hand still asks for confirmation.
- Once its time is over, an important appointment that is not marked done stays at the top of the dashboard ("Important — not done yet") until you press Mark done, on the dashboard or in the appointment. One linked to a task is done when the task is completed. Repeating appointments are not held, and ones that ended before 21 December 2026 are left alone.

## v1.1.53 (21 December 2026)

**Captures copy the whole text box; resizing always works**
- Auto Typer: after each right-click capture in the reading region, everything in the text box is copied to the clipboard (as plain text, without formatting marks), so Ctrl+V pastes all of it. The region bar shows "all copied". You can turn this off with the new setting "Copy the text box after each capture" (on by default).
- The main window could not be resized by its edges until it was maximized and restored. This mostly happened with two monitors at different scales. The window has no Windows frame, and the resize borders Windows gives such a window could stop answering after NEXUS put the window back on a display with another scale. NEXUS now draws its own resize borders along every edge and corner (hidden while maximized). Each window is also refitted once when it first appears.

## v1.1.52 (21 December 2026)

**No more oversized text at start-up**
- NEXUS sometimes opened with its text far too large, in a window of the right size, until the window was maximized and restored. The window starts hidden and is put back where it was before it is shown; on Windows the web view inside could miss that it had landed on a display with a different scale (DPI) and keep drawing at the old one.
- Each full-size window (NEXUS, the Typing Lab, TypeQuest) now compares the scale its page is drawn at with its display's scale as it opens, whenever it comes back into view, and after the display's scale changes. When they differ, it resizes itself by one pixel and back (a maximized window: restores and maximizes again), which is what maximize-and-restore did by hand.

## v1.1.51 (20 December 2026)

**Release control: preview, approve, roll back**
- **Release control** (Settings → About), on the PC that publishes NEXUS. It needs a GitHub key that can only release NEXUS: **I publish NEXUS updates** walks through making one on GitHub (Contents and Issues set to Read and write, for the NEXUS repository only). The key is kept in Windows Credential Manager on that PC alone, so no other copy of NEXUS can publish. It shows:
  - **Waiting for your approval**: each test build, what changed in it, and **Preview this update**, **Approve and publish** and **Withdraw**;
  - **Everyone runs**: the version every copy is on;
  - **Roll back to an earlier version**: one button per earlier release.
- **NEXUS Preview.** **Preview this update** copies your data, downloads the test build's preview installer, checks it against its checksum and installs it as **NEXUS Preview**: a separate app next to NEXUS, with its own name, Start-menu entry and data folder. It runs for real (typing, calendar, overlay, everything), starting from your data; nothing done in it changes your real data. Your normal NEXUS keeps running. NEXUS Preview never updates itself and never starts with Windows.
- **Test this update.** NEXUS Preview shows a strip at the top with **Test this update**: the checks written for that version, each with **Try it** (opens the place to try it), **✓ Works** and **✗ Problem** (with a note). When every check works, **Approve and publish** makes it the full release. **Report problem** sends the notes to GitHub as an issue, and the test build stays unpublished.
- **Updates install by themselves.** With **Install updates automatically** on (Settings → About), each copy of NEXUS checks at start-up and once a day and, when a new full release is out, installs it 30 seconds after telling you (**Later** waits until the next check; never in the middle of Auto Typer typing). Test builds are never installed by themselves.
- **Roll back.** Rolling back withdraws the version everyone runs (its page stays, marked withdrawn) and makes the earlier one the latest again. Every copy on the withdrawn version goes back by itself, keeping its data. A roll-back is refused when the earlier version uses a different data format and so couldn't open today's data; each release now records its data format in its notes for this.
- The build workflow builds the NEXUS Preview installer for test builds, and puts each version's part of this changelog in its release notes.

## v1.1.50 (20 December 2026)

**Opening the Typing Lab no longer freezes NEXUS**
- In 1.1.49 the Typing Lab was opened by a command that runs on Windows' main thread, and building a window there waits for that same thread: the whole app froze, the dashboard stopped responding and the Lab couldn't be closed. It is now opened in the background, as the TypeQuest window always was.
- A new test reads the source and fails if any command that opens a window is not run in the background, so this can't happen again with another window.

## v1.1.49 (20 December 2026)

**The Typing Lab, and test builds**
- **Typing Lab.** A new window (Auto Typer screen → **Typing Lab**, or **Settings → About → Open the Typing Lab**) with three editors side by side: the real **VS Code editor** (Monaco, as on vscode.dev, LeetCode and StackBlitz), **CodeMirror** (the kind used by Replit and Jupyter) and a **plain text box** (chats, forms, email). Each is set up as on those sites: auto-indent, closing brackets, quotes and tags, suggestions.
  - Pick a sample (JavaScript, Python, HTML, an address form, a chat message) and press **Run test**: the Auto Typer types it into each editor in turn. **Run all** does every sample in every editor.
  - Every result is checked against the original, character by character: **Passed** or **Failed**, with a table of the lines that differ and what is wrong with each ("4 extra spaces at the start", "extra `}` at the end", "line missing").
  - Choose **Code editor mode** Auto, On or Off for the run (Off shows what goes wrong without it), and **Fast test** (140 words a minute, no typos) or **My settings**.
  - It is the only NEXUS window the Auto Typer will type into, and only during a run the Lab starts. Keep your hands off the keyboard and mouse while it types; Esc stops.
- **Test builds.** **Settings → About → Get test builds** also offers versions published for testing (GitHub pre-releases) before they are released to everyone. Copies of NEXUS with it off are never offered them, because GitHub's "latest" release stays the last full release. The build workflow has a matching **prerelease** option.
- **Code editor mode**, found by the Lab: HTML editors finish "</" into a whole closing tag as soon as "/" follows "<", so the tag's name was typed twice. In code editor mode the "/" is now typed first and "<" put in front of it, which gives the same "</" without the editor stepping in.

## v1.1.48 (20 December 2026)

**Code editor mode: indentation that stays right**
- Code editors on the web (VS Code, LeetCode, CodePen, Colab, Replit and others) indent each new line and close brackets, quotes and tags by themselves. The Auto Typer then typed the code's own indentation and closers on top, so lines drifted right and brackets doubled.
- **Code editor mode** undoes the editor's additions as it types, without needing to know whether the site makes them:
  - before each Enter (and at the end) it selects to the end of the line and types over it, removing auto-closed brackets, quotes and tags;
  - after each Enter it selects to the start of the line and types over it, twice (some editors' Home stops at the indentation first), removing the editor's indentation; then it types the code's own spaces or tabs.
  Where the site adds nothing, these steps remove nothing. Tested on a plain text box and two kinds of code editor, with typos and with chat lines on: the code comes out character for character.
- **Auto** (the default) turns it on when the text looks like code: more than one line, with indented lines, lines ending in `{ [ ( : ;`, lines starting with a closing bracket, or closing tags. Letters, forms and addresses are typed as before. **On** and **Off** are under **Behaviour → Code editors** on the Auto Typer screen and in the **Code** row of the overlay's Auto Typer; the status line says "code editor mode" when it is on.
- Start in an empty editor or at the end of a line: at each line end it clears what is after the cursor.
- Dictation is never in code editor mode.

## v1.1.47 (19 December 2026)

**Chat lines: new lines that don't send**
- Text with several lines used to be typed with a plain Enter at every line break, which **sends the message** in Claude, ChatGPT, WhatsApp, Teams, Slack and most other chats, so a pasted form or note went out one line at a time.
- New setting **New lines with Shift+Enter (for chats)** under Behaviour on the Auto Typer screen, and the **Chat lines** chip in the overlay's Auto Typer. With it on, every line break is typed as Shift+Enter: a new line in a chat, the whole text stays in the box. It is remembered, and dictation follows it too.
- Leave it off for Word and Google Docs, where Enter starts a new paragraph (Shift+Enter there is a line break inside the paragraph).
- **Press Enter after each repeat** (**Send** in the overlay) is still a plain Enter, so with both on the text is typed with its lines and then sent once.

## v1.1.46 (19 December 2026)

**The Auto Typer in the floating overlay**
- **Turn the overlay over.** The overlay now has two faces: tasks and clocks on one, the **Auto Typer** on the other. Switch with the **keyboard button** at the top of the overlay (also in Mini mode), the **Typer** button beside Voice and Add task, or **In overlay** on the Auto Typer screen. It turns over like a card (not with "Reduce motion" on). Press the button again, now showing a dashboard icon, to turn back. *Settings → Floating overlay → Shows* sets it too.
- **The same Auto Typer, not a copy.** The text box is shared with the Auto Typer screen: what you write or paste in one appears in the other. The settings are the same settings, so a change in the overlay is a change on the screen and the other way round. It types with the same engine, waits for you to click into another app as before, and never types into NEXUS. **F6** (or your start/stop key) works whenever the overlay shows the Auto Typer, even with the Auto Typer screen closed; Esc still stops.
- **A start ring.** One round button starts and stops. During the countdown the number is inside it; while typing, a ring fills with the progress, the status says how much is done and about how long is left, and a thin bar across the top of the overlay shows it from a distance. A lock appears when "Lock" is holding the text box.
- **One-tap settings.** Speed (Calm 35, Natural 60, Quick 90, Turbo 140 words a minute, or the slider), typos (Clean, Human, Sloppy), countdown (0, 3, 5 or 10 seconds), formatting (Bold/italic, Plain, Exact), **Lock**, **Enter** after each repeat, and repeats (− ×1 +). Values set on the Auto Typer screen that are not a preset simply show no preset lit.
- **The clipboard.** **Paste** puts the clipboard's text in the box. **Type clipboard** types whatever is on the clipboard at once, without touching the box: copy, press, click into the target.
- **Recent.** The last six texts you started typing are kept on this PC. Open **Recent** to put one back in the box, type it again straight away, or remove it.
- **Still the overlay.** It keeps its opacity, pin, click-through and position, has a size of its own for the Auto Typer face (resize it and it is remembered), and shows Kenya and Texas time and the work clock along the bottom. **Full Auto Typer** opens the whole screen for dictation, reading from the screen and the rest of the rhythm settings.

## v1.1.45 (5 December 2026)

**Suggestions from your history when adding tasks**
- **Type a few letters, get your past tasks.** In the quick-add box and in New task, NEXUS lists tasks you have added before that match what you are typing ("glad" finds "Gladys English Document Comparative Evaluation"). Use ↑/↓ to choose and **Tab** (or a click) to use one; Esc hides the list.
- **It brings what your history knows:** the category and priority you normally use, **how long it really takes you** (from time tracked and clocked on it, not just the old estimate), the time of day you usually start it, and the **checklist from last time**, unticked.
- **Numbered series carry on:** after "AfterQuery Exams trial 3" the suggestion is "AfterQuery Exams trial 4".
- **Click the empty quick-add box** to see your usual tasks. The ones you often do on this day of the week come first, so repeat work is one click away. Tasks that are still open are not offered again.
- **Due at the usual time:** after picking a suggestion, one click makes it due at the time you normally do it, plus how long it takes. A date typed in the box (for example "tomorrow 5pm") still wins.
- Choose **Don't use** to add the task with just its title.

## v1.1.44 (4 December 2026)

**No false "Overdue" for tasks booked later**
- **Fixed:** a task could show "Overdue" while its time on the calendar was still days ahead. This happened when its block was moved to a later day *before* the deadline came: the deadline stayed on the old day, and once that time passed the task was marked overdue even though its work was planned for later.
- NEXUS now checks every minute: an unfinished task whose deadline has passed but which still has time booked ahead is due when that booked time ends, the same as when you move a block after its deadline. A "No longer overdue" notice tells you the new due time.
- Tasks already stuck like this are corrected within a minute of updating. A task with no time booked ahead still shows as overdue.

## v1.1.43 (2 December 2026)

**Extraction: table headers and headings**
- **Table headers are kept when extraction starts on a table.** Before, a table whose header row sat at the very top of the reading region was taken as a table you had scrolled into, so its headers were dropped and its rows showed "Column 1, Column 2…". Now the top row is used as the headings when it reads like headings (short labels, mostly without figures, not sentences).
- **Large bold headings and coloured header bands are read correctly.** The image clean-up before reading treated the inside of thick bold letters as background (wiping parts of them out) or as a dark band (turning the heading inside out). Both are fixed, so headings like "Appendix B: …" and header rows on coloured bands come through.
- Scrolling down the same table still adds rows under the same headings; a row that carries on a table is never mistaken for a new header row.

## v1.1.42 (2 December 2026)

**Full screen**
- **NEXUS can take the whole screen.** In full screen, NEXUS covers all of the screen it is on, the taskbar of that screen included. On a PC with several screens, only the screen NEXUS is on changes: the others keep their taskbars and windows.
- **Three ways to switch it:** press **F11** (it works on every page, even while typing), click the new full-screen button at the top right next to Minimise, or use Settings → Appearance → **Full screen**.
- **Remembered.** If NEXUS was full screen when you last used it, it opens full screen again. If Windows takes it out of full screen (for example Win+Down), the setting follows.
- To use full screen on another screen, leave full screen, move NEXUS to that screen, and switch it on again.

## v1.1.41 (2 December 2026)

**System monitor: more gaming**
- **The rings climb from the lower left.** The CPU and RAM rings now start at the lower left (south-west) and fill clockwise, up the left side, over the top and down the right, as the load rises. Both dials fill the same way. The orange and red zones are at the end, on the right.
- **No time.** The time has been taken out of the system monitor (only there). In its place is a **drive mode** for the CPU's load: **CRUISE** (normal), **SPORT** (from your Elevated level) and **OVERDRIVE** (from your High level), which flares while it lasts.
- **More gaming.** All the system monitor's text uses **Oxanium**, a gaming typeface that stays easy to read, now bundled with NEXUS. The rings are cut into LED segments with a bright head that travels round with the reading, a dashed HUD ring turns slowly inside each dial, the figures glow in their own colour, and the dial names are shown as [ CPU ] and [ RAM ].
- With "Reduce motion" on, nothing turns or flares, and the rings go straight to the reading.

## v1.1.40 (2 December 2026)

**System monitor: your cluster picture, live**
- **Your picture, as it is.** The system monitor on the Dashboard now uses the instrument-cluster picture you supplied as its background: the chrome frame, the two dials, the road and the arrows are the picture itself, cut out cleanly from its dark background.
- **Live readings in the picture's own places.**
  - **CPU** (left dial) and **RAM** (right dial): each ring fills with the load in the picture's colours (cyan on the left, white into cyan on the right), with the figure large in the middle, "% CPU" or "% RAM" under it, and the load or the memory in use below. The orange and red marks outside each ring show your Elevated and High levels from Settings; the red one pulses while a reading is in it.
  - **GPU**: the picture's eight slanted bars at the top light up with the load, with the figure beside them.
  - **Middle**: the load in words and the time, and **VRAM** and **temperature** above the two arrows.
- The rings fill and empty once when the Dashboard opens. Click a dial, the GPU bars, VRAM or temperature to show it on the graph beside the cluster.
- The card stays as compact as before, and the graph now takes the width the cluster does not need.

## v1.1.39 (2 December 2026)

**System monitor: a digital sports-car cluster**
- **A new look, after a sports car's digital dashboard.** The system monitor on the Dashboard is one instrument cluster in a chrome frame, in place of the separate needle dials of v1.1.35–v1.1.37:
  - **CPU** (left) and **RAM** (right) are two large ring dials. A glowing ring fills as the load rises, the figure is shown large in the middle with its unit under it, and the scale is numbered round the outside (CPU 0–100; RAM 0–10 like a rev counter, in tens of percent). The upper zones are marked in orange and red from your Elevated and High levels in Settings, and the red zone pulses while a reading is in it. Under the RAM figure: the memory in use.
  - **The middle panel** shows the **GPU** as a bar of slanted segments that light up with the load (green, then amber and red near the top) with the figure beside it, the load in words (Normal, Elevated or High load), the time, and a road with a car on it whose stripes run faster the harder the CPU is working. **VRAM** and **temperature** are either side of the road.
- When the Dashboard opens, both rings fill and empty once, as a car's dials do when it starts. With "Reduce motion" on, the rings go straight to the reading and the road stands still.
- **Click** either dial, the GPU bar, VRAM or temperature to show it on the live graph beside the cluster; a small light marks the selected dial.
- The card stays about as compact as in v1.1.37, so it is in view without scrolling.

## v1.1.38 (1 December 2026)

**Relay, a lighter screen, and the Auto Typer on its own**
- **Relay: answers from a chat app you already use, with no API and no cost.** On the Auto Typer screen, switch from **Auto Typer** to **Relay**. Mark the part of the chat window where messages appear (WhatsApp Desktop, for example) and save the place of two text boxes: the answering one (ChatGPT, for example) and the chat's own. A new message is read from the chat and then **waits for your key**. The key (F6) pastes it into the answering box; you send it there and copy the answer; the key again pastes the answer into the chat. Nothing is clicked, pasted or sent by itself, and pressing Enter after a paste is off unless you switch it on. The two tools are separate and you switch between them, so only one set of options is on screen at a time.
- **The API options are in Settings and are off by default.** *Settings → Linked chats (OpenAI API)* has a switch; the Linked chat panel under the Auto Typer's text box only appears when it is on. **If you were using linked chats, switch it on there**: your chats and your key are kept. The Claude API option is likewise off until switched on, and its key and model fields only appear then.
- **A shorter menu.** Dashboard, Tasks, Calendar, Focus & Timers, Insights, Auto Typer, Accounts. The Assistant and History pages are removed.
- **World clocks live in the header.** Click the clocks in the header to open the world clock page, where you choose which clocks the header shows (up to six).
- **The header stays visible** while you fill in a new task or any other dialog.
- **Play starts the task now.** Pressing play on a queued task reschedules it to start immediately; the task under way gives up its place.
- **One duration per task.** The minutes in the task editor and the time added with Extend are the same number: changing either changes the reserved time and the other. Tasks can now be shortened too (−15 and −30 minutes, or a smaller number in the editor), down to five minutes.
- **Reminders clear themselves.** The reminder for a task or appointment disappears once it has started. Other notices close by themselves after a while; only reminders and update notices stay until you answer them.
- **The calendar opens centred on now.** Today is the middle column of the week, and the current time is in the middle of the screen when the day is zoomed in.
- **The Auto Typer alone.** Search for **NEXUS Auto Typer** in the Start menu, pick **Auto Typer alone** in the tray menu, or press **Open alone** on its screen: only the Auto Typer is shown, without the menu and the other pages. **All of NEXUS** brings the rest back.
## v1.1.37 (1 December 2026)

**Smaller gauges: the system monitor fits on screen**
- The instrument cluster introduced in v1.1.35 ran below the bottom of the window on a 1080p screen, so you had to scroll to see it. The dials are now smaller (the CPU rev counter about two thirds of its former size, the others in proportion) and the card is about half as tall, so the whole system monitor is in view when the Dashboard opens.
- The "System monitor" title sits inside the cluster instead of on a line of its own, and the graph beside it keeps to the cluster's height. It stays beside the dials on narrower windows too.
- Everything else is as before: needles, zones, digital windows, the start-up sweep, and clicking a dial to graph it.

## v1.1.36 (1 December 2026)

**Reading region: NEXUS stays put on another screen**
- **Fixed: NEXUS was minimised every time you marked a reading region**, even when it was on one screen and the region on another. With more than one screen, NEXUS now stays where it is while you mark the region and afterwards, so you can keep watching the captured text and the linked chat.
- **It only moves aside when it is in the way.** If the region you marked overlaps the NEXUS window, NEXUS is minimised so it does not cover what is being read; the region's **NEXUS** button and closing the region bring it back, as before.
- **One screen:** NEXUS steps aside while you mark (otherwise it would hide what you want to mark), and comes straight back if the marked region does not cover it.

## v1.1.35 (1 December 2026)

**System monitor as a sports-car instrument cluster**
- **Dials instead of tiles.** The Dashboard's system monitor is laid out like a sports car's instrument cluster, in a dark binnacle: the **CPU** is the large rev counter in the middle (0 to 10, read as tens of percent), **RAM** and **GPU** are the dials either side, and **VRAM** and **TEMP** are small gauges at the ends. The temperature gauge reads from C (cold) to H (hot), like a car's.
- **How each dial reads.** A red needle swings to the reading and settles with a slight overshoot. A lit ring round the edge follows the reading in its level colour (green, yellow, red). The yellow and red zones start where your levels in Settings are set (Elevated and High); the red zone pulses while a reading is in it. A digital window shows the exact figure, with the memory in use or the graphics card's name underneath.
- **The sweep.** When the Dashboard opens, the needles sweep to the end stop and back, as a car's do when it starts. With "Reduce motion" on, they go straight to the reading.
- **Graph.** Click a dial to show it on the live graph beside the cluster; a small light under the dial shows which one is selected. The graph keeps its history as before.
- The dials scale to fit one row at any window width. Gauges a PC cannot report (no graphics card readings, no temperature sensor) are left out.

## v1.1.34 (29 November 2026)

**Settings: the OpenAI key is accepted wherever it is pasted**
- **Fixed: saving the OpenAI key from Settings could fail.** Settings has two key fields: **Linked chats (OpenAI)** and, further down, **AI assistant (optional)**, which takes an Anthropic (Claude) key and refused anything else ("That doesn't look like an Anthropic API key"). Its label only said "API key saved…" once a key was there, so it was easy to use the wrong one. In v1.1.32 it was the only key field in Settings.
- An OpenAI key (starting with sk-) pasted into the AI assistant's field is now recognised and saved for Linked chats, with a notice saying so. Anthropic keys are saved for the AI assistant as before.
- Both fields now say which key they take and what it is for.

## v1.1.33 (29 November 2026)

**Linked chats: change the API key easily**
- **API key button.** The Linked chat panel under the Auto Typer's text box now has an **API key** button next to **New chat**. It shows whether a key is saved and whether it works (how many chat models it can use, or why OpenAI refused it), with **Change key** and **Remove**. Before, changing the key was hidden at the bottom of a chat's settings.
- **In Settings too.** Settings → **Linked chats (OpenAI)** has the same controls.
- **When the key stops working.** If OpenAI does not accept the saved key, a red notice in the panel says so, with a **Change key** button.
- Changing the key applies to every linked chat; the chats and their history stay.

## v1.1.32 (29 November 2026)

**Linked chats: send text or screen captures to GPT**
- **A linked chat under the Auto Typer's text box.** Connect your OpenAI API key once, create a chat (a name, the model, and standing instructions), and press **Send to chat** or **Ctrl+Enter**. Whatever is in the text box goes to the chat: typed, pasted, or captured with the reading region. The reply appears under the text box as it is written, and can be stopped at any time.
- **Use the reply.** **Copy** it, **Put in text box** (replace what is there, or add it below), or **Type it** into another app with your usual rhythm settings; the text box is left as it is. Double-clicking the reply copies it too.
- **It remembers like a chat.** Follow-up messages continue the same conversation. Each chat keeps its own history in NEXUS (**History**), which can be cleared; if OpenAI no longer has the earlier conversation, it is rebuilt from that history automatically.
- **Several chats.** Pick the chat from the list; each has its own model and instructions. To carry on from a ChatGPT chat, paste what it needs to know into the instructions. Chats in the ChatGPT app itself cannot be reached by other apps, so they do not appear here.
- **One press from the screen (optional).** With **Send each reading-region capture to this chat** on, a right-click in the reading region captures the text and sends what is new straight away. The region's bar shows "Sent to the linked chat…", then **Reply ready** with a **COPY REPLY** button, so you never have to switch to NEXUS.
- **Privacy and cost.** The API key is kept in the Windows Credential Manager, never in NEXUS's screens or files. The first time you send to a chat, NEXUS shows where the text is going and asks; nothing is sent otherwise. Screen reading still happens on your PC. Use of the OpenAI API is billed by OpenAI, separately from a ChatGPT subscription.
- Clear messages when something is wrong: no key, a key OpenAI does not accept, no credit or too many requests, a model the key cannot use, or no connection. The text stays in the box.

## v1.1.31 (29 November 2026)

**Update check: a second route, and a way forward when it fails**
- **The check no longer depends on one address.** To find a newer version NEXUS asks GitHub's API. That API allows only a few anonymous requests an hour from one internet address, so on a shared connection (an office, a mobile network, a VPN) it can refuse, and the check ended with "Could not check for updates" and nothing else. When the API refuses or cannot be reached, NEXUS now reads the same answer from the public release pages, which are not limited that way.
- **One click still works on that route.** Every release now publishes the installer's checksum in a small file next to the installer, so an update found through the release pages is still downloaded, checked and installed with **Install now**.
- **Never stuck.** If neither route answers, the notice says why (too many requests from this connection, no connection, a certificate problem, no answer in time) and has an **Open download page** button, which opens the newest release in your browser.
- **If your current version cannot check for updates, install this one by hand once:** download `NEXUS_1.1.31_x64-setup.exe` from the release page and run it over your current version. Your tasks, history, settings and TypeQuest progress are kept. From this version on the check has both routes.

## v1.1.30 (29 November 2026)

**TypeQuest: a touch-typing game inside NEXUS**
- **A game, not a typing lesson.** TypeQuest teaches fast, accurate typing with your eyes on the screen. It opens in its own window (side bar, Dashboard card, tray, or `Ctrl+Shift+Q`), which can be resized, minimized, maximized, pinned on top, made compact or floating, or put in full screen, while NEXUS carries on.
- **Ten ways to play.** A **campaign** of eight worlds, 56 missions and eight bosses; **Speed Highway**, a neon race where clean typing builds momentum and five clean words light the nitro, against computer rivals and your own ghost; **Keyboard Defender**, a space defence with waves, power-ups and a boss every fifth wave; **Adventure**, five stories with forks you choose by typing; **Speed Challenge** from 15 seconds to 5 minutes; **Code Hacker** in eight languages, against a trace if you like; **Knowledge**, where you type a fact and then recall it; **Zen**, with no clock and no score; a **Training Lab**; and **certification tests** that give a certificate.
- **It learns how you type.** Every key is tracked: mistakes, what you pressed instead, slow reaches, hard letter pairs, capitals, punctuation, numbers and symbols. Practice text leans towards what is weak without becoming repetitive. The on-screen keyboard shows which finger types each key and fades away as you learn. Accuracy comes before speed everywhere.
- **Progress that reflects real improvement.** Experience, levels, coins, achievements, trophies, daily and weekly missions, a monthly season, records, a rival ladder and ten ranks from Keyboard Rookie to Typing Legend. Ranks need accuracy, rhythm and key mastery across several kinds of exercise, not speed alone. A missed streak is covered by rest days and never wiped. Nothing is sold for money.
- **Analytics.** Speed and accuracy over time, a keyboard heat map, finger and letter mastery, hard pairs, keys you mix up, results by mode, and every past round can be reviewed.
- **Fits around work.** The game reads the keyboard only while its own window is in front, never opens by itself, and pauses the moment it loses the focus. Time in the game counts as a break: a running work clock is paused while the game is in front. Sessions come in sizes from 15 seconds to 20 minutes. NEXUS can offer a round when you come back from being away, start a break or finish a task early: a quiet note with a Play button, never during a focus timer, with a daily limit and a "Not today" link (*Settings → TypeQuest*).
- **Your data.** Progress is saved after every round in the NEXUS database, in new tables of its own: nothing existing was changed, and the database is backed up before the update as always. Backups and the NEXUS export include it; the game can also export, restore and reset its own progress without touching anything else.

## v1.1.29 (27 November 2026)

**Auto Typer: Stop can be clicked while locked**
- **Stop works with the lock on.** With "Lock onto the text box" switched on, every mouse click was ignored while typing, including a click on NEXUS's own Stop button, which was shown greyed out. Now clicks on NEXUS itself go through, and Stop is always available.
- **The lock still protects the text box.** Clicks on any other app are ignored as before, so a stray click cannot move the cursor out of the box being typed in.
- Clicking NEXUS takes the focus away from the text box, so typing pauses at that moment, as it does whenever the window changes. Press Stop to end it; to carry on instead, go back to the text box with Alt+Tab (clicks on it are still ignored while locked).
- The keyboard ways of stopping are unchanged: the start/stop shortcut, or Esc.

## v1.1.28 (27 November 2026)

**Reading region: drag to mark it, every time**
- **Mark the region by dragging.** Pressing **Reading region** no longer puts the frame where it was last time. NEXUS steps aside and the screen dims slightly: press the mouse where the region should start, drag to the opposite corner, and let go. The size is shown while you drag. The frame appears exactly around what you marked. Esc or a right-click cancels, and works across all your monitors.
- **Set up afresh each time.** The region is not remembered. When you close it and open it again, you mark a new one.
- **Fine-tuning still works.** Once the frame is there you can still drag its bar to move it and its edges or corners to resize it, and right-click inside it to capture.
- **NEXUS stays out of the way.** After you mark the region, NEXUS stays minimised so it does not cover what you want to read. The frame's bar has a **NEXUS** button that brings the window back with the text captured so far, and closing the region (× on the frame) brings it back as well. If you cancel the marking, NEXUS comes straight back.
- Capturing itself is unchanged: only on a right-click inside the region, added in reading order, without changing what was already captured.

## v1.1.27 (27 November 2026)

**Two-column tables are captured as "this - that" lines**
- **Two columns: one row per line.** A table with two columns (a list of pairs, such as Scenario and Result) is now written with each row on its own line, the two cells joined by " - ", and a blank line between rows:

  ```
  Scheduled run with nobody logged in - Created the backup and removed old ones as configured

  Existing rule cron trigger firing in the same minute - Fired. The webhook delivery itself was blocked by …

  Manual backup - Works, and is refused at 10
  ```

  A cell that runs over two lines in the table is joined into one. The heading row ("Scenario", "Result") is not written.
- **Three or more columns are unchanged:** each row is listed under the table's headings, as in v1.1.24.
- **Tables drawn with lines are read.** The upright and horizontal lines of a drawn table (a terminal's box characters, a grid) are removed from the picture before reading, so they are not read as "|", "I" or "l" between the columns. Any that are still read as characters are dropped from the text. Light text on a dark screen is turned into dark on light first, as before.
- **A heading row centred over its columns** is recognised as part of the table.
- **Scrolling down a table still works:** the next capture adds only the rows that are new, and the text after the table is ordinary text again. A table first met part-way down, with its heading row out of view, keeps its first visible row as a row.
- Rows of a table are told apart more reliably when most of them have a single line.
- Everything that is not a table is captured exactly as before.

## v1.1.26 (27 November 2026)

**Updating no longer interrupts what is running**
- **The work clock carries on through an update.** Until now, if installing a new version kept NEXUS closed for more than a minute and a half, that time was treated like the PC having been switched off: the clock was paused from the moment NEXUS closed and you were welcomed back with "… of inactivity wasn't counted". Now the first start of a new version is recognised as an update: the clock keeps the session it had, with no pause put in, and the minutes the installer took count like any others.
- **Everything that was running continues.** The task under way and its clocked time, the active task, and focus and countdown timers are exactly as they were. A break or pause that was on when you updated is still on afterwards.
- **The same page.** NEXUS now reopens on the page you were on (after an update or any restart), instead of always on the Dashboard. Pages shown by the wallpaper effect are not remembered.
- The "Updated to NEXUS …" notice says that everything carried on.
- The limit: this applies when NEXUS was closed for up to 30 minutes around the update. If it was closed for longer (shut down in the evening, updated the next morning), the time away is still not counted, as before.
- This takes effect from the next update onward: it is the new version that has to recognise the update when it starts.

## v1.1.25 (27 November 2026)

**Screen capture: misread words fixed**
- **Fixed: words in a capture came out wrong** ("Desel" for "Description", "dwamentatlon" for "documentation", "æll" for "call", "Ad&ess" for "Address"). The picture preparation added in v1.1.20–v1.1.23 was damaging letters in two ways:
  - **Underline removal cut into text.** A row of pixels through the middle of bold or tightly set text can be one unbroken line of ink, and it was being taken for an underline and erased, slicing the word in two. A run of ink is now only removed when there is nothing just above it or nothing just below it (an underline, a field or table border). The tail of a letter that passes through an underline is kept.
  - **Strengthening thickened letters.** To make grey text readable, everything darker than the background was pushed towards black, including the soft edges of ordinary black letters, so neighbouring letters ran together. Contrast is now stretched to what the text in that spot actually uses: grey text becomes black, and black text is left exactly as it was.
- Grey hints, placeholder text, coloured links and light-on-colour header rows are still made readable, as before.
- Table output is as introduced in v1.1.24: each row listed under the table's headings. (A capture made with v1.1.23 shows one tab-separated line per row instead.)

## v1.1.24 (27 November 2026)

**Captured tables are listed row by row under their headings**
- **A table is written as a list.** Instead of one tab-separated line per row, each row of a table is now written out under the table's own headings:

  ```
  Behavioral Issue:
  Code Hallucinations

  Description:
  Invents or assumes existence of functions, APIs, libraries, …

  Example of what to watch for:
  Invents a method on a real class; invents API functions; …

  What to document:
  The specific hallucinated code element and what actually exists, …


  Behavioral Issue:
  Documentation Issues

  Description:
  …
  ```

  One blank line between the fields of a row, two between rows. The heading row is not written on its own. A cell that is empty is left out.
- **The same table continues under the same headings.** When you scroll down and capture the next part of a table, NEXUS lines the capture up with the rows it already has (the overlap) and recognises that it is still in the same table, so the new rows get the same headings, even though the header row is no longer on screen. A table that starts right at the top edge of the region, with nothing above it, is treated as one that was scrolled into, never as a new table.
- **A new table gets its own headings.** A table that begins after other text, or has a different number of columns, starts afresh with its first row as the headings.
- **A row cut off by the edge** is still completed by the next capture, as in v1.1.23.
- If only the heading row of a table is in view, it is shown as one line until a row is captured; it then turns into the headings of that row.
- **Unchanged:** everything that is not a table (paragraphs, headings, lists, indentation, paragraph gaps) is captured exactly as before, and captured text is still only added to.

## v1.1.23 (27 November 2026)

**Screen capture understands tables**
- **Tables are captured as tables.** Before, a table was read straight across: the first line of every cell, then the second line of every cell, so the columns were mixed together. Now NEXUS recognises the columns and rebuilds the table:
  - one line of text per table row;
  - each cell's text kept together, however many lines it has in the cell (a word split with a hyphen at the end of a line is joined again);
  - a **tab** between cells, and an empty place for an empty cell.
- **What you can do with it.** Copy the text and paste it into Excel, Google Sheets or a table in Word: every cell lands in its own cell. In the text box the cells of a row appear separated by wide gaps.
- **Coloured header rows are read.** Light text on a coloured band (a table's header row, a button) is turned into dark text on white before reading, like the rest of the picture.
- **A row cut off by the edge is completed.** If the bottom of the region slices through a table row, that row is captured as far as it shows. When the next capture shows the whole row, its cells are filled in, and nothing is repeated. This is the one case where captured text is added to in place.
- **Everything else is unchanged.** Ordinary text, headings, indentation and paragraph gaps are captured as before. A label with its value on the same line, or a paragraph, is not treated as a table: a table needs at least two columns and at least two rows with text in more than one of them.
- How it decides: text that starts at the same few horizontal positions over several rows is a table; inside a cell the lines are close together, and a new row begins after a larger gap with text in several columns.
- Limits: merged cells and tables without clear gaps between columns may come out with cells shifted. Send me a screenshot when that happens.

## v1.1.22 (27 November 2026)

**Screen capture: numbers no longer read as letters**
- **Fixed: "10" was captured as "IO".** In many screen fonts a one looks like a capital I or a small L, and a nought like a capital O, so the recogniser sometimes returns letters for a number. Captured text is now checked for that in three ways:
  - **Two readings.** Each capture is already read twice. Where the readings of a line differ only in this way and one of them saw a plain number, the number is used.
  - **Mixed digits and look-alikes.** A word made only of digits and look-alikes, with at least one real digit, is a number: "1O" → 10, "l0" → 10, "2O24" → 2024, "1OO" → 100, "1Oth" → 10th.
  - **Look-alikes where a number is expected.** "IO", "lOO", "IOOO" become 10, 100, 1000 when they follow a word that introduces a number, such as "at", "of", "than", "to", "limit", "every" ("full at IO" → "full at 10").
- **Left alone on purpose:** "I/O", and "IO" where nothing suggests a number ("the IO layer"). Words, names and codes with other letters in them are never touched.
- The limit of this: a lone "IO" after a word that is not on the list stays as it was read, because it cannot be told from the abbreviation. Tell me the phrases where that happens and I will add them.

## v1.1.21 (27 November 2026)

**Screen capture reads right up to the edges**
- **Fixed: lines at the edges of the reading region were missed.** Two things caused it:
  - Text recognition skips or misreads text that touches the border of the picture it is given. The capture now gets a band of white space on every side before it is read, so the first and last lines, and text against the left or right side, are read like the rest.
  - NEXUS itself left out any line whose box touched the top or bottom edge, to avoid half-cut lines. That was too strict and dropped whole lines too. Now a line is only left out when the edge really cuts through it (it touches the edge and is clearly shorter than the other lines); a whole line against the edge is kept.
- The frame's outline now sits one pixel further from the region, so it cannot show up in the capture as a stray mark at the edge.
- A line that is sliced in half by the edge is still left for the next capture, so it is picked up whole after you scroll or enlarge the region.

## v1.1.20 (27 November 2026)

**Screen capture reads grey text, links and small text**
- **Fixed: parts of a form were missing or garbled.** Capturing a region skipped light-grey text (hints under a label, placeholder text and values inside fields, such as "C#"), turned an underlined link into nonsense, and misread small help text.
- The captured picture is now prepared before it is read:
  - every pixel is compared with the background around it, so grey text in a white field, text in a grey field, and coloured links all become dark text on white;
  - light text on a dark page is turned into dark on light;
  - thin horizontal rules (the underline of a link, the border of a field) are taken out, so they are not read as part of the letters;
  - the picture is enlarged smoothly, up to three times, instead of by doubling each pixel.
- The region is read twice, once with faint text strengthened and once more gently, and lines that only one reading finds are kept. A capture therefore takes a little longer than before.
- Nothing else about the reading region changed: it still reads only on a right-click, and captured text is still only added to.
- For the best results: capture at 100% zoom or larger (Ctrl + plus in a browser makes small text much easier to read), and keep the region to the part you need.
- Still not possible: text inside a field that scrolls sideways is only read as far as it is visible, so a long link that is cut off by the edge of its field is captured cut off.

## v1.1.19 (26 November 2026)

**Reading region: move, resize, right-click to capture**
- **A region you place yourself.** Auto Typer → Text → **Reading region** puts a thin frame on the screen, where it was last time. Drag its small bar to move it anywhere, on any monitor. Drag an edge or a corner to resize it. Its place and size are remembered.
- **Right-click to capture, and only then.** Nothing is scanned, read or extracted while the region is simply open, moved or resized. Text is read once each time you right-click inside the region. That right-click is taken by NEXUS, so the app underneath does not show its own menu.
- **The window underneath stays usable.** Inside the region, ordinary clicks and scrolling go straight through to the app below, so you can scroll to the next section and right-click again.
- **Close it when you are done.** Press **×** on the frame's bar, or **Close region** in NEXUS. The frame disappears and the mouse watcher stops; nothing can be captured until you open the region again.
- **Captured text is never changed.** Each capture is lined up with what was captured before, and only the new lines are added: after the earlier text, or in front of it when the new section comes from above. Lines already captured are left exactly as they are, even when they are read slightly differently a second time, and nothing is added twice. Capturing the same place again adds nothing.
- **Your edits are kept.** If you change the captured text in the box between captures, your changes are not overwritten: the new lines are added at the end. Text you had in the box before starting stays where it is.
- **Layout is kept** as before: indentation, paragraph gaps, text on the same row, and larger text as headings. Lines cut in half by the top or bottom edge of the region are left out of that capture and picked up whole by the next one.
- The frame says what each capture did ("+3 lines captured", "Nothing new here", "No text found"), and so does the row above the text box in NEXUS.
- Replaces the automatic "Extract from screen… Stop" reading of v1.1.17 and v1.1.18.

## v1.1.18 (26 November 2026)

**Screen extraction inside the Text box**
- **One text box.** The separate Screen tab, with its reading panel and output area, is gone. Extraction now lives in the Text section of the Auto Typer, as one row above the text box: **Extract from screen**, **Change region** and **Copy**.
- **Extract first, until you press Stop.** Press Extract from screen (the first time you mark the region on the way), scroll the other window, and press **Stop** when you have everything. Nothing is typed anywhere during extraction; the text is only collected in the box.
- **Then copy or type.** The extracted text is in the same box you normally type from: edit it, press **Copy**, or press **Start** to have it typed into another app. Start is unavailable while an extraction is running.
- The row shows what is happening: "Extracting…", how many new lines the last reading added and the total so far. The region is still outlined on the screen while it is read.
- Unchanged from v1.1.17: text is followed as you scroll, nothing already scanned is taken again, and indentation, paragraph gaps and headings are kept.

## v1.1.17 (26 November 2026)

**Screen text extraction that follows your scrolling**
- **Extract while scrolling.** In Auto Typer → Screen, select a region, press **Start extracting** and scroll the other window. Each reading is laid over what was read before: the overlapping part is recognised and skipped, and only the new text is added. Scrolling back up, or stopping on the same view, adds nothing.
- **No repeats.** Text that was already scanned is not taken again, even when a few characters are misread the second time. Lines that genuinely repeat in the source (a closing bracket, a repeated sentence) are kept, because lines are matched by their place in the text, not just their wording. After a jump to a different part of the page, only text not read before is added.
- **You can see what it is working on.** The region is outlined on the screen itself with a labelled frame that pulses while reading and flashes green when new text is taken; clicks and scrolling pass straight through it. In NEXUS, the "Reading this part of the screen" box shows the current reading with new lines in green and lines already extracted in grey, and a count of lines extracted.
- **Output goes to the editing pad.** The extracted text is written into the normal Auto Typer pad as it comes in (after any text already there). Editing is paused while extracting and free again afterwards.
- **Same layout as the source.** Indentation, paragraph gaps, text on the same row, and larger text (as headings) are kept. Bold, italic, colours and fonts cannot be recognised from a screen image, so those are not reproduced.
- **Then type it elsewhere.** **Mark done** ends the extraction. Check or edit the text, then **Type it into another app** types it with your usual rhythm settings. **Continue** carries on the same extraction; **New extraction** starts another one.
- Replaces the earlier Screen mode, which typed new lines straight into another app as they appeared.
- Tip: scroll in steps that leave a few lines of the previous view visible. That overlap is what lets NEXUS know where it is.

## v1.1.16 (26 November 2026)

**Full-screen calendar with a compact toolbar**
- **The calendar fills the window.** It now uses the full width and runs to the bottom of the window in Day, Week, Month and Agenda, instead of sitting in a narrower column with the page scrolling under it. The page title, the legend row and the paragraph of tips no longer take space around it.
- **One line of controls instead of two.** Left: previous / Today / next, the date (click it to jump to a date) and Day · Week · Month · Agenda. Right: a search icon that opens when clicked (or press /), then three menus and **New**.
- **Filter** menu: All, Tasks, Appointments, Overdue, Completed. The button shows the filter in use.
- **View** menu: the time zone the calendar is shown in, zoom and "Fit day", Time zone & working hours, Daily routine, the legend and the short tips.
- **Plan** menu: Auto-plan, Reschedule all and AI Schedule.
- Nothing was removed: every control is still there, and the keyboard shortcuts (T, D, W, M, ←/→, /, + and −) work as before. On a narrow window the menu buttons shrink to icons.

## v1.1.15 (26 November 2026)

**Wallpaper effect: easy to turn off or re-time**
- The wallpaper effect (ambient mode, where NEXUS drifts between pages when left alone) now has its own section in Settings, **Wallpaper effect (ambient mode)**, right under Appearance, with a clear on/off switch.
- **Your own timing.** Type the number of minutes without input before it starts (1 to 240) and the seconds it stays on each page (10 to 3600), instead of choosing from a short list. Four quick choices set both at once: Soon · quick, Balanced, Calm and Rarely.
- **Turn off from where it happens.** The first time the effect runs after NEXUS starts, a notice explains what it was, says where its settings are, and has a **Turn off** button.
- Choosing the pages and "Preview now" are unchanged.

## v1.1.14 (25 November 2026)

**New tasks are scheduled automatically**
- **Every new task gets a time.** When you add a task without giving it a start time, NEXUS reserves the soonest free time in your working hours for it, before its deadline. Before, this only happened for tasks that had an estimated duration; a task without one now gets one hour.
- **The deadline comes first.** If your working hours have no room before the deadline, the soonest free time at any hour is used instead (still around fixed appointments and your personal time), and the notice says so. Only when there is no free time at all before the deadline is the task placed after it, with a warning.
- The notice shows the time chosen and has **Undo**. Existing tasks and appointments are never moved to make room. Long tasks are still split into blocks as before.
- The setting is now called "Schedule new tasks automatically" (Settings → Smart scheduling) and can be turned off.

## v1.1.13 (25 November 2026)

**One-click updates; more time for overdue tasks**
- **Fewer pop-ups when updating.** The "new version is available" notice now has **Install now**. NEXUS downloads the installer from its own releases page, checks it against the checksum published for it, and runs it in passive mode: a progress bar and nothing to click (no welcome, folder or finish pages, no "close NEXUS first" question). NEXUS closes, updates and opens again by itself, with your data kept. If the download or the check fails, nothing is installed and the notice offers the download page instead.
- This starts working for the update *after* this one: you still install v1.1.13 the usual way, and later versions can be installed with one click. Running the installer by hand still shows its normal pages.
- **Extend a task that ran out of time.** Overdue tasks get an **Extend** button (the queue, the task list, and "Missed" on the Dashboard): +15 min, +30 min, +1 hour, +2 hours or +3 hours, counted from now. The task's block is extended to then, it stops being overdue, and the tasks after it move along in the same order. An overdue task that never had time reserved gets a block starting now.
- Extending now keeps the work clock honest: time already clocked stays, and the time added is what is left to do.

## v1.1.12 (25 November 2026)

**Calendar opens at now; continuous system graph**
- **Calendar goes to the current time by default.** Opening the Calendar shows today with the current-time line in view, about a third of the way down, so what is under way and what comes next are both visible. Before, a zoomed-in calendar opened in the early morning. **Today** (or the T key) returns to today and the current time from anywhere.
- **The System Monitor graph is continuous.** It used to stop recording when you left the Dashboard and start empty when you came back. It now keeps recording on every page while NEXUS is open, so the graph continues from its history (the last minute, as before). Recording still pauses while the window is hidden, and the "Show system monitor" setting still turns it off completely.

## v1.1.11 (25 November 2026)

**Deadline glow removed**
- Removed the deadline visual effects added in v1.1.10: the amber/orange/red glow and moving light on task rows, the queue and calendar blocks, the flame icons and "time left" chips, the line along the bottom of rows, and the Deadline radar strip on the Dashboard and Calendar.
- Unchanged: overdue tasks are still shown in red with the warning icon, and due times still show "Due in …" as before. Extend, Repeat and ambient mode stay.
- The installer is still published as both `NEXUS_x.y.z_x64-setup.exe` (the usual one) and `.msi`.

## v1.1.10 (25 November 2026)

**Extend, repeat, deadline glow and ambient mode**
- **Extend a task.** The task under way (Dashboard), any task in the queue (open its row), gets an **Extend** button: +15 min, +30 min, +1 hour, +2 hours or +3 hours. Its block grows by that much and the tasks after it move along in the same order. One notice lists what moved, with Undo. A block whose time has already passed is extended from now. Fixed appointments are never moved; you are told if the extension runs into one.
- **Repeat a task.** The **Repeat** button (task rows, the queue, the current task) adds one more session as long as the last one. *Right after* puts it straight after the task's current time, or now, and moves later tasks along. *Next free time* finds a gap and moves nothing. A finished task is repeated as a new open task with the same details and an unticked checklist. Undo removes it again.
- **Deadline glow.** A task heats up as its deadline comes closer: amber and slow within a day, orange and quicker within two hours, red and fast once late. It is also orange when the time reserved for it ends after its deadline. The same glow, running light and flame icon appear on task rows, the queue, calendar blocks, the calendar's task chips and the agenda. A thin line along the bottom of a row fills as the last day runs out.
- **Deadline radar.** A strip on the Dashboard and above the Calendar lists the tasks that are running out, most urgent first, each with a ring that empties as time goes. It is hidden when nothing is close.
- **Ambient mode.** After 3 minutes without mouse or keyboard, NEXUS moves between Dashboard, Calendar, Tasks, World Clocks and Insights every 30 seconds, with slow, varied transitions and soft moving light behind the page. Moving the mouse or pressing a key returns you to the page you were on. It never starts with a dialog open, while a field has the cursor, or from Accounts, the Auto Typer, the Assistant or Settings. Settings → Appearance: turn it off, choose the idle time, the time per page and the pages, or preview it.
- With "Reduce motion" on, deadline levels are shown as a steady coloured outline and ambient transitions are plain.

## v1.1.9 (24 November 2026)

**A rescheduled task is no longer overdue**
- **Fixed:** an overdue task that you dragged to a later time kept its old due time, so it stayed in Overdue (and in the red count on Tasks) even though it had a new plan.
- When you give an overdue task a new time that is still ahead, its due time now moves to the end of that new time. It leaves Overdue in the task list, the dashboard, the calendar and the pop-up, and its reminders follow the new time. A short notice confirms it.
- This applies however you move it: dragging or resizing on the calendar, editing the time, reordering the queue, Start now, the +15 min to +2 h buttons, and "reschedule all".
- Not changed: a deadline that has not passed yet stays exactly as you set it when you move the task, and a task moved to another time that is also in the past stays overdue. Moves NEXUS makes by itself do not change due times.

## v1.1.8 (24 November 2026)

**Time saved goes to what is next**
- **Finishing early frees the rest of the block.** When you mark a task complete while its block is still running, the block ends at that moment, so the calendar shows the time really used.
- **What was next comes forward.** The flexible tasks that follow move up to use the time saved, in the same order, each straight after the one before. The next task starts at the moment you finished.
- The same happens when a task is completed before its block has begun: the block is removed and the tasks after it move into its place.
- A notice says how much time was saved and shows each task's old and new time, with **Undo**.
- Not moved: fixed appointments, personal time (sleep, meals, gym), and tasks planned more than 18 hours ahead, so later days stay as you planned them. Nothing is ever moved later by this.

## v1.1.7 (24 November 2026)

**Accounts: managed accounts, taskers and money**
- **New Accounts area** in the side bar. It is locked until someone signs in, and locks again when you leave it.
- **Accounts.** Each managed account has a name, an owner, the owner's share of the profit (the rest is yours), a tax rate and a currency. One person can own several accounts, each with its own terms.
- **People.** Owners and taskers. A tasker can be assigned to one account or several, and can only be given tasks on accounts they are assigned to.
- **Projects and tasks.** A project is in one account at a time. It can be moved to another account, or copied so that another account has the same project. Tasks are given to a tasker at a fixed amount or an hourly rate, and go from assigned to in progress, submitted, approved and paid.
- **Money.** Per account and in total: revenue, tax, tasker pay, expenses, profit, the owner's share and yours, and what is still owed in tax, to owners and to taskers. A ledger records payments actually made. Amounts in different currencies are never added together.
- **Signing in.** The manager signs in with Windows Hello (fingerprint, face or PIN) or a passcode. Taskers sign in with their name and their own PIN and see only their own tasks, accounts and pay; the account's revenue and other people's figures are hidden from them. Passcodes and PINs are stored only in scrambled form.
- The module is self-contained (its own data layer, rules and money maths, all covered by tests) so that a separate taskers' interface can be added later on the same foundation. For now taskers sign in on this computer; signing in from their own devices needs a hosted server, which is not part of this release.
- Existing data is untouched: the update only adds a new table to the database, after the usual automatic backup.

## v1.1.6 (24 November 2026)

**Work clock counts only real work**
- **Fixed: more than 24 hours in a day, and counting while paused.** Two parts of NEXUS could start the work clock at the same moment (the idle check and an activity report, or a click and either), each opening a session. Only one of them was ever paused; the other kept counting around the clock, on top of the real one.
- Everything that starts, pauses, resumes or stops the clock now runs strictly one at a time, so a second session cannot be opened.
- Stray open sessions already in your data are closed when NEXUS starts, where their work really stopped; a pure duplicate counts for nothing. NEXUS tells you once when it has done this. Your real sessions are not changed.
- The same minute is never counted twice, so a day's total can never exceed the time that actually passed.
- As before, time is counted only while you are active: not while away from the keyboard, not on a break, not while the PC is locked or asleep, and not after clocking out.

## v1.1.5 (23 November 2026)

**Dictation that hears everything**
- **Fixed: words went missing while dictating.** Dictation listened to one phrase at a time and restarted the recogniser in between; whatever was said during a restart was never heard. It now keeps one recogniser open for the whole session (Windows' continuous dictation), so every phrase is handed over as it finishes. Windows ending a session after a long silence is handled by starting it again.
- It uses Windows' dictation model, which is meant for sentences rather than short commands.
- The phrase being spoken appears live in the input box before it is finished and typed; a phrase Windows was not confident about is marked “(unsure)”.
- **Keep up with my speech** (on by default): live text is typed quickly and without deliberate typos, so nothing queues up while you talk.

## v1.1.4 (23 November 2026)

- **Fixed: selecting a screen region closed NEXUS.** Closing the selection window was treated as closing the last window of the app. Helper windows can no longer quit NEXUS.
- **Extended screens.** The region picker opens on every monitor (one sheet per screen, so different display scaling is handled correctly); drag on whichever screen holds the text. A region on a second monitor is read like any other.
- **Microphone.** Dictation shows the microphone in use (the Windows default input), a live input level with a peak marker, a *Test* button, the other microphones Windows knows about, and *Change*, which opens Windows sound settings to pick another one.

## v1.1.3 (23 November 2026)

**Auto Typer: live input and output**
- The Auto Typer has three sources: *Text* (as before), *Voice* and *Screen*. The live ones show an **Input → Output** view: what came in on the left, what was typed on the right.
- **Voice**: press *Start dictating*, click into any text box, and speak. Each phrase is typed there with your typing settings. Sentences get capitals; say “comma”, “full stop”, “question mark”, “new line”, “new paragraph”; “delete that” removes the last phrase; “stop dictation” ends it.
- **Screen (beta)**: *Select region*, drag a rectangle over part of the screen, then *Start following*. NEXUS reads the text inside it every second with the recognition built into Windows (nothing leaves the PC) and types whatever newly appears into the text box you click in. A line is typed only after it has been read the same way twice, never twice, and a line that keeps growing (live captions) is followed.
- Either mode can also just collect the text in the output box instead of typing it into another app.

## v1.1.2 (23 November 2026)

**Calendar: zoom, depth and motion**
- Zoom in and out with the slider, Ctrl + wheel (the time under the pointer stays put), or `+` and `−`; `0` or *Fit day* fits the whole waking day again. The zoom level is remembered.
- Zoomed in, blocks have room for more: their length, checklist progress and notes, and the half and quarter hours are labelled.
- Blocks are raised, lit tiles with a shadow in their own colour; they lift under the pointer, the one under way breathes, finished ones sit flat, and the block being dragged lifts off the page.
- A hairline follows the pointer across the days and shows the time it points at.
- Switching view tips the new one into place; stepping through time slides the days in from the side you came from. Motion is reduced when Windows asks for less animation.

## v1.1.1 (23 November 2026)

**A schedule that adapts to you**
- Flexible routine (on by default): the times in *Daily routine* are a starting point, not a timetable.
- While you are still working, sleep that is due moves later and keeps its full length; the next day shifts with it.
- After four hours with no activity NEXUS asks whether that was your sleep, or your sleep and breakfast. A yes makes it so: the day starts when you are back.
- After sleep, admin and planning tasks go to the front of the queue, and the rest of the day is refitted into the time you have.
- The whole waking day after the morning routine is open for work (12 hours at most). Only the gym keeps its fixed time and is never rescheduled.

**Calendar**
- *Fit day*: the hours size themselves so the whole waking day is visible without scrolling.
- Slide the days sideways one at a time (trackpad, Shift + wheel, or the small arrows).
- Task blocks take their category's colour, with a flag for high priority; short blocks show their time beside the title.
- Smoother switching between Day, Week, Month and Agenda.

**Releases**
- Builds can be published as a release from the build workflow after all tests pass.

## v1.1.0 (22 November 2026)

- Start any task now: it begins in the next minute, the work clock counts, and tasks in the way follow in order.
- "now" and "in a minute" in AI Schedule mean exactly then.
- Start-up fix: saved data always loads after a Windows restart. Recovery screen, safe opening of the database, and more backups (daily and every three hours).
- Daily routine (sleep, sessions, breaks, lunch, gym) and first-in, first-out scheduling.
- Queue drag-and-drop, exact pushes with Undo, task switching, split-task merging.
- Calendar: Agenda view, search and filters, drag across weeks, snapping, resize from both edges.
- Time zone and working-hours panel.
- Auto Typer: correct punctuation keys, shortest corrections, word-processor editing pad.
- Compact work clock, version and build labels, update check and feedback form.

## v1.0.0

- First version: tasks, calendar, focus timers, world clocks, floating overlay, voice commands and smart scheduling.
