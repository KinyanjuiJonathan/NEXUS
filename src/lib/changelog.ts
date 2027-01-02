/**
 * What each version brought, newest first. Shown in Settings → About, so an
 * update can be recognised by its number and by what changed.
 */
export interface Release {
  version: string;
  date: string;
  title: string;
  changes: string[];
}

export const CHANGELOG: Release[] = [
  {
    version: "1.1.77",
    date: "2027-01-02",
    title: "Every place keeps its own tabs",
    changes: [
      "Screens: with tabs in more than one place, a bar could show the tabs of another place, hide its own computers, and say “This tab is no longer in the layout”. Each bar now shows only its own computers.",
      "Screens: a message on the tab bar goes away by itself after a few seconds.",
    ],
  },
  {
    version: "1.1.76",
    date: "2027-01-01",
    title: "RustDesk computers by name, several in one place",
    changes: [
      "Screens: RustDesk computers are found by their name, so no ID has to be typed. Layouts you saved before get their IDs by themselves.",
      "Screens: put several computers in one place, as tabs. The tabs are on RustDesk's own bar, left of its + and window buttons, so there is one bar. They follow the window when you move it.",
      "Screens: close a tab and the connection closes and its tab goes. The computer stays in the saved layout, so Open brings it back.",
      "Screens: a computer that went offline is marked red and connected again by itself after some time. This can be switched off, and its tab has a button to do it at once.",
      "Screens: a computer you open in RustDesk itself stays a normal RustDesk window.",
      "Your own taskbar no longer comes up over a remote computer's taskbar: with the mouse on a RustDesk window it stays hidden, and over every other program it comes up as usual. Only for a taskbar that hides itself; the switch is in Screens.",
      "Screens is on the Dashboard instead of in the side menu: all your saved layouts in a row that scrolls, each with an Open button.",
      "Screens: suggested arrangements, four tab designs for all computers, Duplicate, and Switch to this, which puts your other layout away first.",
      "Screens: choose computers from RustDesk's own list, several at once.",
      "Screens: cards stand where the windows are; some were drawn a little to the side.",
      "Release control refreshes by itself, every minute and when you come back to NEXUS, and Preview always takes the newest build. After a version was built again it could say that the download did not match its checksum.",
    ],
  },
  {
    version: "1.1.75",
    date: "2026-12-31",
    title: "A calmer calendar and a work order that follows",
    changes: [
      "Calendar: the list of due tasks above the cards is gone. A task with a card is shown only as that card, in Week, Day, Month and Agenda.",
      "A due task that has no card yet is still shown, at its own time between the cards.",
      "Change a task's time and the work order follows at once: from 3 hours to 2, the part no longer needed goes and the next tasks come forward. The same when you change the length of its card on the calendar.",
      "Calendar, Day: the hours take about half the width. Beside them: now and next, the day at a glance, and the tasks without a time, each with a button that plans it.",
      "Tasks: your daily routine is above To do, with what is on now and next, and a button to change it.",
      "Screens, new in the side menu: open RustDesk connections, programs and websites together with one click, each in its place on the monitor you choose. Open all, one at a time, or only one and close the rest.",
      "A task is archived for being postponed only when its turn had come: its time ran out, or you put it off while it was next. Being pushed back because another task ran late no longer counts. Counts start again, and tasks archived under the old rule are offered back.",
      "Overlay: tasks and the Auto Typer switch under the work clock, the window keeps its size, and today's idle time is shown.",
      "After the computer has slept, NEXUS no longer asks whether you were working, and the time asleep cannot be counted as work.",
      "Dashboard: under the work clock, a rolling card shows the time left for the current task. It empties as the time is used, from blue to amber to red, and stops while the clock is paused.",
      "Dashboard: JSON / Excel takes the place of AI Schedule at the top. AI Schedule is still in the calendar, under Plan.",
      "Calendar, Day: the same raised cards as the week, with the times down the side and the side column as before. The hour grid is still there, under View, Day as.",
      "Calendar: You are here goes down through the card you are in, a meeting, a task or a part of your routine, as its time passes.",
      "Starting a task from the archive takes it out, puts it on today and makes it the current task.",
      "NEXUS Preview: its name is at the logo, in the taskbar and the tray, and What's new lists the changes to try. It starts from your real data each time it opens, and never changes it.",
    ],
  },
  {
    version: "1.1.74",
    date: "2026-12-30",
    title: "A daily routine of your own",
    changes: [
      "Daily routine: rename, reorder, take out or add activities, after waking up or at a set time on the days you choose. Your current routine stays as it is.",
      "Go on with a started task another day: the hours you worked stay on today's calendar, and only the rest moves. You can say how much time it still needs.",
      "Idle time no longer includes time asleep, also on PCs that run on for a while with the screen off. Press the idle time on the Work clock to see Asleep as its own figure.",
      "Accounts shows only on the manager's computer: the one with the release key. Nothing recorded elsewhere is deleted.",
      "Accounts can be filled from one JSON text: platforms, clients, people, accounts, projects, tasks and the ledger, checked before it is saved.",
      "Users: the manager's computer sets itself up, with no code to paste. Test builds are no longer counted as released versions.",
      "Calendar: Day, Month and Agenda have the raised 3D cards of the week.",
      "Free time in every view: Agenda lists the empty spots of each day with their length, Day shows them between your blocks, and Month says how much is free each day. Click a spot in Agenda to plan something, or drop a card in it.",
      "Start from a ready-made day: Simple day, Active day, Night shift, or Only sleep and work.",
      "New users start without a routine and are offered one, instead of getting somebody else's gym and breakfast times.",
    ],
  },
  {
    version: "1.1.73",
    date: "2026-12-30",
    title: "Sleep when away works from the tray",
    changes: [
      "Sleep when away: fixed. With NEXUS in the tray, or with unfinished tasks that NEXUS kept moving ahead, the computer could stay awake for hours. Now only appointments and real deadlines keep it awake.",
      "Settings, Startup, tray & sleep says what happened the last time you were away: when the computer slept, or why it stayed awake. If another program keeps it awake, you can choose to sleep anyway.",
      "Work clock: the two times now say what they are: Started (when you clocked in) and Planned (your working hours).",
      "Tasks, Today: Postpone appears when you point at a task, beside Archive and Delete.",
    ],
  },
  {
    version: "1.1.72",
    date: "2026-12-30",
    title: "The calendar as a card board, and two tasks at once",
    changes: [
      "The calendar's week is a board of raised cards, with today lifted out and wider. On top: what is on now, what is next and the free time left today. Drag a card into a free slot or onto another day. The hour grid is still there: View, Week as, Hour grid.",
      "You are here: a red marker with the time shows the present moment on the board, on the hour grid and in the Agenda.",
      "Work on two tasks at the same time. When you start a task while another is under way, choose Both at once or Switch. The work clock counts for both, and later tasks wait for both.",
      "The computer can sleep when you are away, to save power. It is off until you turn it on under Settings, Startup, tray & sleep. A notice comes 1 minute before.",
      "Release control: new changes are added to the same version until it is released. Only then does the next number begin.",
    ],
  },
  {
    version: "1.1.71",
    date: "2026-12-30",
    title: "Fewer, bigger updates",
    changes: [
      "Release control has a limit: at most so many releases in so many days (one every 7 days to begin with). Approved versions build up in between and go out as one update. An urgent fix can still go out at once.",
    ],
  },
  {
    version: "1.1.70",
    date: "2026-12-30",
    title: "How long the computer is on but idle",
    changes: [
      "The Work clock shows today's idle time beside the time worked: the computer was on, but nobody used the keyboard or mouse. It counts whether or not you are clocked in. Sleep and switched-off time are not counted.",
      "Press it to see when it was idle, how long the computer was on, and the last 7 days.",
    ],
  },
  {
    version: "1.1.69",
    date: "2026-12-30",
    title: "Create tasks from JSON or Excel",
    changes: [
      "JSON / Excel, in Quick add and in the New task window: copy a JSON form, headings for Excel, or a ready request for ChatGPT or Claude. Fill it in, paste it into the input, and NEXUS creates the tasks with title, notes, priority, category, start, due time, duration, repeat, reminders and subtasks.",
      "You see every task before it is added, with a note where something could not be read. One Undo removes them all. Copy as JSON turns rows from Excel into JSON.",
    ],
  },
  {
    version: "1.1.68",
    date: "2026-12-30",
    title: "Postpone a task from Today",
    changes: [
      "Every task in Today has a Postpone button: later today, tomorrow, next week, or a date and time you choose. Each choice shows the exact time it would get. Its time on the calendar moves too, and Undo puts everything back.",
      "When a postponement would send the task to the Archive, the window says so first, and you can keep it on your list.",
    ],
  },
  {
    version: "1.1.67",
    date: "2026-12-30",
    title: "Clearer task lists",
    changes: [
      "Tasks has three groups. To do: Today (late tasks on top), Tomorrow & later (by week), No date, and All open tasks. Plan: Work order (it was called Queue) and Calendar. History: Completed, Archive and Trash.",
      "Each open task is in only one of Today, Tomorrow & later and No date, so the numbers add up. Every list says in one line what is in it.",
      "When a task you add belongs in another list, a message says which one.",
    ],
  },
  {
    version: "1.1.66",
    date: "2026-12-29",
    title: "Choose the dashboard's two clocks",
    changes: [
      "Press the place name on either dashboard clock to choose what it shows: Kenya, Texas, US Eastern, Mountain or Pacific, the UK, and every other zone. The list shows the time in each common place. The round button between the clocks swaps them.",
    ],
  },
  {
    version: "1.1.65",
    date: "2026-12-29",
    title: "Installations counted automatically, and downloads by version",
    changes: [
      "NEXUS counts its installations by itself, once a day: a random number for the PC, the NEXUS version and the Windows version, nothing else. There is no message and no switch any more; Settings, Backup & privacy says what is sent.",
      "Accounts, Users also shows how often each version was downloaded.",
    ],
  },
  {
    version: "1.1.64",
    date: "2026-12-28",
    title: "Bullets in the Auto Typer",
    changes: [
      "Select lines in the Auto Typer and press Bullets (or Ctrl+Shift+8): each gets a bullet. Press again to take them away. It works in the overlay too.",
    ],
  },
  {
    version: "1.1.63",
    date: "2026-12-28",
    title: "Settings in menus, a click-through button that works both ways, automatic archiving",
    changes: [
      "Overlay: the click-through button now works both ways. While clicks pass through the overlay, this button still takes them, so one press turns click-through off again.",
      "Settings opens on an overview: groups with their topics and how each is set now, a menu at the side, and a search. Long explanations show one sentence, with More for the rest.",
      "Tasks postponed twice, 14 days overdue, or untouched for 30 days with no due date go to the Archive by themselves, with the reason and Undo. The first time NEXUS asks. Important and repeating tasks stay. You can change the limits or turn it off in Settings, under Smart Scheduling.",
      "Linked chats can be archived with their history, read, and brought back.",
      "Updates: NEXUS looks every hour, downloads in the background, and installs when you step away for 5 minutes or close it.",
      "Release control: approving a version can release it to everyone straight away. If a version is withdrawn, every copy goes to the newest approved one, copies on test builds included.",
      "NEXUS counts how many PCs use it: a random number, the NEXUS version and the Windows version, once a day. Nothing you write or do is sent.",
      "Typing in windows such as Add person works again (from 1.1.62).",
    ],
  },
  {
    version: "1.1.62",
    date: "2026-12-24",
    title: "Fixed: typing in windows",
    changes: [
      "Typing in windows such as Add person, the client file and Add platform works again. The cursor jumped back to the first box after every letter, so only the first letter arrived.",
    ],
  },
  {
    version: "1.1.61",
    date: "2026-12-24",
    title: "Texas time is always current, and Texas hours follow the clock change",
    changes: [
      "The times in Time zone & working hours are live. They used to stay at the time NEXUS was started.",
      "Working hours given in Texas time stay at that Texas time when the clocks change there (the first Sunday of November and the second Sunday of March). They used to stay at the Kenya time instead, an hour off in Texas.",
      "Weekly hours, the daily routine and the gym start at the right time on the day of the change itself.",
    ],
  },
  {
    version: "1.1.60",
    date: "2026-12-23",
    title: "Accounts: documents, and 286 platforms with payment and review information",
    changes: [
      "Each client, tasker and project can keep documents: CVs, project details, documentation, images and source code. Add files, or link a folder that stays where it is. Press File to find them, above your notes and ratings. Only the manager sees them. Files are not encrypted by NEXUS.",
      "The platform list grew from 104 to 286, most of them AI training, voice and video work.",
      "90 platforms show what public sources say, checked on 23 December 2026: whether they pay and the main complaint, how many listings are open, and their Trustpilot score with a warning when it needs care. The rest say so when there is no information.",
      "Add your own platforms, and give any platform your own stars for payment, amount of work and experience, with a note.",
    ],
  },
  {
    version: "1.1.59",
    date: "2026-12-23",
    title: "Accounts: a private file on each person and project",
    changes: [
      "Every client, tasker, referrer and project now has a private file: star ratings, dated reviews, notes and links. Press File under People, Clients or Projects & tasks. Only the manager sees it, and the average rating shows on the button.",
      "The Add and Edit person window opens in the middle of the screen again instead of low down and cut off.",
    ],
  },
  {
    version: "1.1.58",
    date: "2026-12-23",
    title: "Accounts: clients, platforms, statuses, tax held and referrers",
    changes: [
      "A new Clients tab (manager only) shows every client with their accounts: status, whether there is work, which taskers are helping, revenue and tax held. Search, or filter by status, by work, or by check-ins that are due.",
      "A list of 104 platforms to choose from (AI training, freelance marketplaces, tutoring, remote employers and more), each marked 1099 or W-2. Tick the ones a client is on and their accounts are added in one go.",
      "Each account now has a status (working, work in progress, waiting for work, onboarding, not yet activated, under review, suspended, closed, or your own wording), a has-work switch, the dates it was opened, activated and got its first project, a check-in date and a history of notes.",
      "Money per account: record earnings, working expenses and tax paid from the account itself. New accounts start with 15% withholding, and \"Tax held\" shows what is not yet paid. A referrer can be set per account with their own percentage of the revenue after tax, and payments to them go in the ledger.",
      "People can have a client number and be marked as referrers.",
    ],
  },
  {
    version: "1.1.57",
    date: "2026-12-22",
    title: "Bundle test builds into one update",
    changes: [
      "Release control collects the test builds since the last release under \"Next update\". Approve each change when you're happy with it, without releasing it, then press Release all to send them to everyone as one update. Every copy sees one update listing all the changes.",
      "NEXUS Preview's checklist now covers every change in the next update, grouped by version, so one preview tries them all. Approve collects them, and Approve and release now sends the whole update straight away.",
    ],
  },
  {
    version: "1.1.56",
    date: "2026-12-22",
    title: "Updates install NEXUS again, not NEXUS Preview",
    changes: [
      "Since test builds started carrying a second installer for NEXUS Preview, updating could install and open NEXUS Preview instead of updating NEXUS, because NEXUS took the first installer it found. NEXUS now picks its own installer by its exact name, and the Preview's installer has a name older versions of NEXUS can't mistake for an update. Your data was never touched: it stays in NEXUS's own folder.",
    ],
  },
  {
    version: "1.1.55",
    date: "2026-12-21",
    title: "Captures always reach the clipboard",
    changes: [
      "After a right-click in the reading region, the whole Auto Typer text box is now copied straight through Windows. Before, the copy went through the NEXUS window, which doesn't have focus at that moment and could be refused. One Ctrl+V pastes everything captured.",
    ],
  },
  {
    version: "1.1.54",
    date: "2026-12-21",
    title: "Important appointments stay until you mark them done",
    changes: [
      "NEXUS never moves an important (★) appointment by itself: not when its time passes unfinished, not to make room for another appointment, not to pull work forward and not in the queue. Other blocks are fitted around it. You can still move it yourself, after confirming.",
      "When an important appointment's time is over and it isn't marked done, it stays at the top of the dashboard under \"Important — not done yet\", even after the next appointment begins. Press Mark done there or in the appointment to let it go. One with a task is done when its task is.",
    ],
  },
  {
    version: "1.1.53",
    date: "2026-12-21",
    title: "Captures copy the whole text box; resizing always works",
    changes: [
      "Auto Typer: each right-click in the reading region now also copies everything in the text box, so Ctrl+V pastes all of it anywhere. The region bar says \"all copied\". It's copied as plain text, without formatting marks, and you can turn it off with \"Copy the text box after each capture\".",
      "The NEXUS window can be resized by its edges and corners straight away. With two monitors at different scales, the borders Windows gives a frameless window could stop answering until the window was maximized and restored. NEXUS now draws its own resize borders, and settles the window once when it first appears.",
    ],
  },
  {
    version: "1.1.52",
    date: "2026-12-21",
    title: "No more oversized text at start-up",
    changes: [
      "Sometimes NEXUS opened with its text far too large until the window was maximized and restored. Windows' web view had kept drawing at the scale of another display after NEXUS put the window back where it was. NEXUS now notices this as it opens, when it comes back into view and when the display's scale changes, and corrects it straight away.",
    ],
  },
  {
    version: "1.1.51",
    date: "2026-12-20",
    title: "Release control: preview, approve, roll back",
    changes: [
      "Release control (Settings → About), on the PC that publishes NEXUS: the test builds waiting for approval, what changed in each, the version everyone runs, and earlier versions to roll back to. It needs a GitHub key that can only release NEXUS, kept in Windows Credential Manager on that PC alone.",
      "Preview this update installs the test build as NEXUS Preview, a separate app next to NEXUS, with a copy of your data. It runs for real; nothing done in it changes your real data.",
      "In NEXUS Preview, Test this update lists what to check for that version. Mark each one Works or Problem. When every check works, Approve and publish releases it to everyone; Report problem sends your notes to GitHub.",
      "Every copy of NEXUS now installs a new release by itself, 30 seconds after telling you (Later waits until the next start). Roll back withdraws the latest version, and every copy on it goes back to the earlier one by itself, keeping its data.",
      "A roll-back is refused when the earlier version couldn't open today's data.",
    ],
  },
  {
    version: "1.1.50",
    date: "2026-12-20",
    title: "Opening the Typing Lab no longer freezes NEXUS",
    changes: [
      "In 1.1.49, opening the Typing Lab froze the whole app: the dashboard stopped responding and the Lab window couldn't be closed. The Lab now opens the same way as the TypeQuest window, without stopping the rest of NEXUS.",
      "A new check makes sure no window can be opened that way again.",
    ],
  },
  {
    version: "1.1.49",
    date: "2026-12-20",
    title: "The Typing Lab, and test builds",
    changes: [
      "Typing Lab: a window with the real VS Code editor (Monaco), CodeMirror and a plain text box. The Auto Typer types a sample into each one and the result is checked against the original, character by character, with each difference named (\"4 extra spaces at the start\", \"extra } at the end\"). Open it from the Auto Typer screen or Settings → About.",
      "Samples in JavaScript, Python and HTML, an address form and a chat message. Run test types one; Run all types every sample into every editor. Switch code editor mode Off to see what it fixes.",
      "Get test builds (Settings → About): also offers versions published for testing before everyone gets them. Copies with it off never see them.",
      "Code editor mode now types the \"</\" of a closing tag so HTML editors don't complete the tag by themselves and type its name twice.",
    ],
  },
  {
    version: "1.1.48",
    date: "2026-12-20",
    title: "Code editor mode: indentation that stays right",
    changes: [
      "Sites like VS Code, LeetCode, CodePen, Colab and Replit indent new lines and close brackets, quotes and tags by themselves, which doubled the indentation and the closing brackets when the Auto Typer typed code.",
      "Code editor mode undoes that as it types: before each Enter it clears what the editor put after the cursor, and after each Enter it clears the indentation the editor added, then types the code's own. The code comes out exactly as written, whether the site auto-indents or not.",
      "Auto (the default) turns it on when the text looks like code, and leaves letters, forms and addresses as before. On and Off are under Behaviour → Code editors, and in the overlay's Auto Typer (Code).",
      "Start in an empty editor or at the end of a line: at each line end it clears what is after the cursor.",
    ],
  },
  {
    version: "1.1.47",
    date: "2026-12-19",
    title: "Chat lines: new lines that don't send",
    changes: [
      "New setting \"New lines with Shift+Enter (for chats)\" on the Auto Typer screen, and \"Chat lines\" in the overlay's Auto Typer. With it on, each line break is typed as Shift+Enter, so Claude, ChatGPT, WhatsApp, Teams and Slack start a new line instead of sending the message.",
      "Leave it off for Word and Google Docs, where Enter starts a new paragraph.",
      "\"Press Enter after each repeat\" (\"Send\" in the overlay) is still a plain Enter, so it sends the message when the text is finished.",
      "Dictation follows the same setting.",
    ],
  },
  {
    version: "1.1.46",
    date: "2026-12-19",
    title: "The Auto Typer in the floating overlay",
    changes: [
      "The overlay turns over to the Auto Typer: press the keyboard button at the top of the overlay, Typer under the clock-in row, or In overlay on the Auto Typer screen. Press it again to turn back to tasks and clocks.",
      "It is the same Auto Typer: the same text (what you write in one shows in the other), the same settings and the same start/stop key (F6), which works while the overlay shows the Auto Typer.",
      "A start ring that fills as the text is typed, with the countdown inside it, how much is done and about how long is left.",
      "One tap for speed (Calm, Natural, Quick, Turbo, or the slider), typos (Clean, Human, Sloppy), the countdown, formatting, Lock, Enter after each repeat and the number of repeats.",
      "Paste puts the clipboard's text in the box; Type clipboard types it straight away without changing the box.",
      "Recent keeps the last six texts you typed, to put back in the box or type again.",
      "The overlay keeps its own size for the Auto Typer, its opacity, pin and click-through, and shows the Kenya and Texas time and the work clock along the bottom.",
    ],
  },
  {
    version: "1.1.45",
    date: "2026-12-05",
    title: "Suggestions from your history when adding tasks",
    changes: [
      "As you type a new task (quick add or New task), NEXUS suggests matching tasks you have done before. Press Tab or click to use one.",
      "A suggestion brings its category, priority, how long it really took you, the time you usually do it, and its checklist.",
      "Numbered series continue: after \"AfterQuery Exams trial 3\" it offers \"trial 4\".",
      "Click the empty quick-add box to see your usual tasks, with the ones you often do on this day of the week first.",
      "\"Due at the usual time\" makes a suggested task due at the time you normally do it.",
    ],
  },
  {
    version: "1.1.44",
    date: "2026-12-04",
    title: "No false \"Overdue\" for tasks booked later",
    changes: [
      "A task whose time block was moved to a later day before its deadline no longer turns \"Overdue\" when the old deadline passes. It is due when its booked time ends, and you get a \"No longer overdue\" notice.",
      "Tasks already showing this are fixed within a minute of updating. Tasks with no time booked ahead still show as overdue.",
    ],
  },
  {
    version: "1.1.43",
    date: "2026-12-02",
    title: "Extraction: table headers and headings",
    changes: [
      "When extraction starts on a table, its header row is kept as the headings instead of being treated as an ordinary row (no more \"Column 1\").",
      "Large bold headings and coloured header bands are read properly: thick letters are no longer wiped out or turned inside out before reading.",
      "Scrolling further down the same table still adds rows under the same headings.",
    ],
  },
  {
    version: "1.1.42",
    date: "2026-12-02",
    title: "Full screen",
    changes: [
      "NEXUS can cover the whole of the screen it is on, including that screen's taskbar. Other screens keep theirs.",
      "Switch it with F11, the button at the top right, or Settings → Appearance. NEXUS opens the same way next time.",
    ],
  },
  {
    version: "1.1.41",
    date: "2026-12-02",
    title: "System monitor: more gaming",
    changes: [
      "The CPU and RAM rings now start at the lower left and climb over the top as the load rises.",
      "The time is no longer shown in the system monitor; a drive mode (Cruise, Sport, Overdrive) takes its place.",
      "A readable gaming font, LED-segment rings with a bright head that travels with the reading, a turning HUD ring and glowing figures.",
    ],
  },
  {
    version: "1.1.40",
    date: "2026-12-02",
    title: "System monitor: your cluster picture, live",
    changes: [
      "The system monitor now uses your instrument-cluster picture as it is: chrome frame, dials, road and arrows.",
      "The live readings are drawn in its own places: the CPU and RAM rings fill with the load, the GPU lights its slanted bars, and the middle shows the load, the time, VRAM and temperature.",
      "The frame is cut out cleanly, and the card stays compact with the graph beside it.",
    ],
  },
  {
    version: "1.1.39",
    date: "2026-12-02",
    title: "System monitor: a digital sports-car cluster",
    changes: [
      "The system monitor is redrawn as a digital instrument cluster in a chrome frame: CPU and RAM as two large glowing ring dials with the figure in the middle.",
      "Between them: the GPU as lit segments, the load in words, the time, and a road whose stripes run faster as the CPU works harder, with VRAM and temperature either side.",
      "Click either dial, the GPU bar, VRAM or temperature to show it on the graph. The card stays the same compact height.",
    ],
  },
  {
    version: "1.1.38",
    date: "2026-12-01",
    title: "Relay, a lighter screen, and the Auto Typer on its own",
    changes: [
      "Relay (Auto Typer screen): a chat message is read from the screen and waits for your key; the key pastes it into an answering app such as ChatGPT, and again pastes the copied answer back into the chat. No API, no cost, nothing sent by itself.",
      "The API options are in Settings and off by default: Linked chats (OpenAI) only appear on the Auto Typer screen once switched on in Settings → Linked chats. Your chats and key are kept.",
      "A shorter menu; the Assistant and History pages are removed.",
      "World clocks are opened from the header, and you choose which clocks the header shows.",
      "The header stays visible while a task is being filled in.",
      "Play on a queued task starts it immediately.",
      "The minutes in the task editor and Extend are one number, and a task can be shortened as well as extended.",
      "A reminder disappears once its task has started; other notices close by themselves, except reminders and update notices.",
      "The calendar opens with today and the current time in the middle.",
      "The Auto Typer can be opened alone: “NEXUS Auto Typer” in the Start menu, the tray menu, or “Open alone” on its screen.",
    ],
  },
  {
    version: "1.1.37",
    date: "2026-12-01",
    title: "Smaller gauges: the system monitor fits on screen",
    changes: [
      "The system monitor's dials are smaller and the card is about half as tall, so it is in view on the Dashboard without scrolling.",
      "The title sits inside the cluster, and the graph keeps to the cluster's height beside it.",
    ],
  },
  {
    version: "1.1.36",
    date: "2026-12-01",
    title: "Reading region: NEXUS stays put on another screen",
    changes: [
      "With more than one screen, NEXUS is no longer minimised when you mark a reading region; it stays where it is.",
      "It only moves aside when the region you marked is on top of the NEXUS window.",
      "With a single screen, NEXUS still steps aside while you mark, and comes back if the region does not cover it.",
    ],
  },
  {
    version: "1.1.35",
    date: "2026-12-01",
    title: "System monitor as a sports-car instrument cluster",
    changes: [
      "The Dashboard's system monitor is now a row of dials: a CPU rev counter in the middle, RAM and GPU beside it, and small VRAM and temperature gauges at the ends.",
      "Needles swing to each reading, with yellow and red zones, a lit ring and a digital window. The dials sweep once when the Dashboard opens.",
      "Click a dial to show it on the live graph beside the cluster.",
    ],
  },
  {
    version: "1.1.34",
    date: "2026-11-29",
    title: "Settings: the OpenAI key is accepted wherever it is pasted",
    changes: [
      "An OpenAI key pasted into the AI assistant's key field in Settings is now saved for Linked chats, instead of being refused.",
      "The two key fields in Settings say clearly which is which: OpenAI for Linked chats, Anthropic (Claude) for the AI assistant.",
    ],
  },
  {
    version: "1.1.33",
    date: "2026-11-29",
    title: "Linked chats: change the API key easily",
    changes: [
      "An API key button in the Linked chat panel opens the key: change it or remove it.",
      "The same controls are in Settings → Linked chats (OpenAI).",
      "When OpenAI rejects the saved key, the panel says so with a Change key button.",
    ],
  },
  {
    version: "1.1.32",
    date: "2026-11-29",
    title: "Linked chats: send text or screen captures to GPT",
    changes: [
      "New in the Auto Typer: a linked chat under the text box. Send the text box to a GPT chat and the reply appears in NEXUS as it is written.",
      "Copy the reply, put it in the text box, or have it typed into another app. Each chat keeps its history and remembers the conversation.",
      "Optional one press: each reading-region capture is sent to the chat, and the reply can be copied from the region's bar.",
      "Uses your OpenAI API key, kept in the Windows Credential Manager. Nothing is sent until you allow it for each chat.",
    ],
  },
  {
    version: "1.1.31",
    date: "2026-11-29",
    title: "Update check: a second route, and a way forward when it fails",
    changes: [
      "When GitHub's API refuses or cannot be reached (it allows few requests an hour from one internet connection), the update check now reads the answer from the public release pages instead.",
      "Updates found that way can still be installed with one click: each release now publishes the installer's checksum next to it.",
      "If the check still fails, the notice says why and has an “Open download page” button.",
    ],
  },
  {
    version: "1.1.30",
    date: "2026-11-29",
    title: "TypeQuest: a touch-typing game inside NEXUS",
    changes: [
      "A typing game in its own window: open it from the side bar, the Dashboard card, the tray or with Ctrl+Shift+Q.",
      "Ten ways to play: a campaign of eight worlds with bosses, a neon highway race, a space defence, stories, speed tests, code hacking, knowledge rounds, Zen, a training lab and certification tests.",
      "It learns your weak keys and builds practice around them; the on-screen keyboard shows the right finger and fades as you learn.",
      "Levels, coins, achievements, missions, records, rivals and ten ranks that need accuracy and mastery, not speed alone. Nothing is sold for money.",
      "Analytics with charts, a keyboard heat map, finger and letter mastery, and a review of every round.",
      "It never opens by itself and reads the keyboard only in its own window. Time in the game counts as a break for the work clock.",
      "Progress is kept in the NEXUS database in new tables of its own; existing data is untouched and backups include it.",
    ],
  },
  {
    version: "1.1.29",
    date: "2026-11-27",
    title: "Auto Typer: Stop can be clicked while locked",
    changes: [
      "With “Lock onto the text box” on, the Stop button in NEXUS can now be clicked.",
      "The lock still ignores clicks on every other app; only clicks on NEXUS itself go through.",
    ],
  },
  {
    version: "1.1.28",
    date: "2026-11-27",
    title: "Reading region: drag to mark it, every time",
    changes: [
      "Opening the reading region now starts with marking it: press where it starts, drag to the opposite corner, release.",
      "The region is not remembered: each time you open it, you mark it afresh.",
      "NEXUS stays out of the way while you capture; the frame has a NEXUS button to bring it back, and closing the region brings it back too.",
    ],
  },
  {
    version: "1.1.27",
    date: "2026-11-27",
    title: "Two-column tables are captured as “this - that” lines",
    changes: [
      "A captured table with two columns is written one row per line: first cell, a dash, second cell. Its heading row is left out.",
      "Tables drawn with lines (as in a terminal) are read: the box lines are removed before reading, and dark screens are handled.",
      "Tables with three or more columns are still listed under their headings, as before.",
    ],
  },
  {
    version: "1.1.26",
    date: "2026-11-27",
    title: "Updating no longer interrupts what is running",
    changes: [
      "After an update the work clock carries on counting from where it was; the time the installer took is not turned into a break.",
      "The task under way, the active task and running timers continue unchanged. A break that was on stays on.",
      "NEXUS reopens on the page you were on.",
    ],
  },
  {
    version: "1.1.25",
    date: "2026-11-27",
    title: "Screen capture: misread words fixed",
    changes: [
      "Fixed words coming out wrong in captures (“Desel” for Description, “dwamentatlon”, “æll”): two preparation steps were damaging the letters.",
      "Removing underlines no longer cuts slices out of bold or tightly set text.",
      "Grey text is now strengthened by stretching its contrast, which leaves black text exactly as sharp as it was.",
    ],
  },
  {
    version: "1.1.24",
    date: "2026-11-27",
    title: "Captured tables are listed row by row under their headings",
    changes: [
      "A captured table is written as a list: for each row, every column's heading followed by that row's text.",
      "Continuing down the same table in the next capture keeps the same headings, even when the header has scrolled out of view.",
      "A new table gets its own headings. Text that is not a table is captured exactly as before.",
    ],
  },
  {
    version: "1.1.23",
    date: "2026-11-27",
    title: "Screen capture understands tables",
    changes: [
      "A table in the reading region is captured row by row: each cell's text is kept together, with a tab between cells.",
      "Paste the result into Excel, Sheets or a Word table and it lands in the right cells.",
      "Header rows with light text on a coloured band are read too.",
      "A table row cut off by the edge of the region is completed by the next capture. Ordinary text is captured as before.",
    ],
  },
  {
    version: "1.1.22",
    date: "2026-11-27",
    title: "Screen capture: numbers no longer read as letters",
    changes: [
      "Numbers the recogniser reads as letters are put right: “IO” becomes 10, “2O24” becomes 2024, “1Oth” becomes 10th.",
      "Where the two readings of a line disagree and one saw a number, the number is used.",
      "Real words are left alone: “I/O”, and “IO” where no number is expected.",
    ],
  },
  {
    version: "1.1.21",
    date: "2026-11-27",
    title: "Screen capture reads right up to the edges",
    changes: [
      "Lines at the top, bottom and sides of the reading region are no longer missed.",
      "White space is added around the capture before it is read, so text against the edge is read like the rest.",
      "A whole line that sits against the edge is kept; only a line the edge slices through is left for the next capture.",
    ],
  },
  {
    version: "1.1.20",
    date: "2026-11-27",
    title: "Screen capture reads grey text, links and small text",
    changes: [
      "Light-grey text (hints, placeholder and field values), coloured links and small text are now picked up when capturing a region.",
      "The picture is cleaned to dark-on-white, enlarged smoothly up to three times, and read twice; underlines and field borders are taken out first.",
      "Light text on dark pages is handled the same way.",
    ],
  },
  {
    version: "1.1.19",
    date: "2026-11-26",
    title: "Reading region: move, resize, right-click to capture",
    changes: [
      "The reading region is a frame on the screen you can drag by its bar and resize by its edges and corners.",
      "Text is captured only when you right-click inside the region. Nothing is read automatically.",
      "Each capture is added in reading order, without repeats and without changing text already captured or edited.",
      "Close the region with × on the frame or Close region in NEXUS; the frame disappears and all capturing stops.",
    ],
  },
  {
    version: "1.1.18",
    date: "2026-11-26",
    title: "Screen extraction inside the Text box",
    changes: [
      "Extracting from the screen is now part of the Text section: one text box, no separate input and output panels.",
      "Extract from screen reads until you press Stop; the text lands in the box.",
      "From the same box you can edit it, Copy it, or press Start to type it into another app.",
    ],
  },
  {
    version: "1.1.17",
    date: "2026-11-26",
    title: "Screen text extraction that follows your scrolling",
    changes: [
      "Auto Typer → Screen now extracts text as you scroll: it adds what comes into view and never takes the same text twice.",
      "The area being read is outlined on the screen, and the panel shows which lines are new and which were already extracted.",
      "The text is written into the main editing pad, keeping indentation, paragraph gaps and headings.",
      "Mark done, check or edit the text, then Type it into another app.",
    ],
  },
  {
    version: "1.1.16",
    date: "2026-11-26",
    title: "Full-screen calendar with a compact toolbar",
    changes: [
      "The Calendar now fills the whole window, edge to edge and down to the bottom, in every view.",
      "Its two rows of controls are one line: date navigation, the view switch, search, and three menus (Filter, View, Plan).",
      "Zone, zoom, working hours, routine, the legend and the tips are under View; Auto-plan, Reschedule all and AI Schedule are under Plan.",
    ],
  },
  {
    version: "1.1.15",
    date: "2026-11-26",
    title: "Wallpaper effect: easy to turn off or re-time",
    changes: [
      "The wallpaper effect (ambient mode) has its own section in Settings, with an on/off switch.",
      "Set exactly when it starts (1 to 240 minutes) and how long it stays on a page (10 seconds to an hour), or pick a quick choice.",
      "The first time it runs in a session, a notice offers Turn off and says where the settings are.",
    ],
  },
  {
    version: "1.1.14",
    date: "2026-11-25",
    title: "New tasks are scheduled automatically",
    changes: [
      "A new task with no start time is put on the calendar at the soonest free time, before its deadline.",
      "A task without an estimate gets one hour. Before, only tasks with an estimate were scheduled.",
      "If working hours have no room before the deadline, the soonest free time at any hour is used.",
    ],
  },
  {
    version: "1.1.13",
    date: "2026-11-25",
    title: "One-click updates; more time for overdue tasks",
    changes: [
      "Install now: when a new version is out, one click downloads it, checks it and updates NEXUS without the installer's pages. NEXUS reopens by itself.",
      "Extend an overdue task: a task that ran out of time can be given 15 minutes to 3 hours more, starting now. It stops being overdue and later tasks move along.",
    ],
  },
  {
    version: "1.1.12",
    date: "2026-11-25",
    title: "Calendar opens at now; continuous system graph",
    changes: [
      "The Calendar opens on today with the current time in view, and the Today button (or T) brings it back there.",
      "The System Monitor graph keeps recording while you are on other pages, so it continues from its history instead of starting empty.",
    ],
  },
  {
    version: "1.1.11",
    date: "2026-11-25",
    title: "Deadline glow removed",
    changes: [
      "Removed the glowing deadline effects and the Deadline radar from the Dashboard, task lists, queue and Calendar.",
      "Overdue tasks are still marked in red as before. Extend, Repeat and ambient mode are unchanged.",
    ],
  },
  {
    version: "1.1.10",
    date: "2026-11-25",
    title: "Extend, repeat, deadline glow and ambient mode",
    changes: [
      "Extend: give a task 15 minutes to 3 hours more; the tasks after it move along in the same order.",
      "Repeat: add one more session of a task, right after it or in the next free time. A finished task is repeated as a new one.",
      "Tasks close to their deadline glow: amber within a day, orange within two hours, red once late, on the lists and on the calendar.",
      "Deadline radar on the Dashboard and Calendar shows what is running out, most urgent first.",
      "Ambient mode: left alone, NEXUS drifts between pages with smooth transitions; any input returns you to where you were.",
    ],
  },
  {
    version: "1.1.9",
    date: "2026-11-24",
    title: "A rescheduled task is no longer overdue",
    changes: [
      "Moving an overdue task to a time that is still ahead updates its due time to match, so it stops showing as overdue everywhere.",
      "This applies to dragging on the calendar, reordering the queue, Start now, the +time buttons and rescheduling all tasks.",
      "A deadline that has not passed yet is never changed by moving the task.",
    ],
  },
  {
    version: "1.1.8",
    date: "2026-11-24",
    title: "Time saved goes to what is next",
    changes: [
      "Marking a task complete early ends its block on the calendar at that moment; the unused time is removed.",
      "The tasks that follow come forward to use the time saved, in the same order, one straight after the other.",
      "A notice shows how much was saved and each task's old and new time, with Undo.",
      "Fixed appointments, personal time and tasks planned for later days are not moved.",
    ],
  },
  {
    version: "1.1.7",
    date: "2026-11-24",
    title: "Accounts: managed accounts, taskers and money",
    changes: [
      "New Accounts area: the accounts you manage for other people, each with its own owner, profit split, tax rate and currency. One person can own several.",
      "Assign taskers to accounts, give them tasks at a fixed or hourly rate, and approve and pay the work.",
      "Balances and analysis: revenue, tax, tasker pay, profit, the owner's share and yours, and what is still owed to whom.",
      "Sign in with Windows Hello (fingerprint, face or PIN) or a manager passcode; taskers sign in with their own PIN and see only their own work and pay.",
      "A project belongs to one account at a time; it can be moved, or copied so another account has the same project.",
    ],
  },
  {
    version: "1.1.6",
    date: "2026-11-24",
    title: "Work clock counts only real work",
    changes: [
      "Fixed: the work clock could show more than 24 hours in a day and keep counting while paused.",
      "Stray work sessions left open in the background are closed automatically, and can no longer be created.",
      "The same minute is never counted twice.",
    ],
  },
  {
    version: "1.1.5",
    date: "2026-11-23",
    title: "Dictation that hears everything",
    changes: [
      "Dictation now listens continuously: one recogniser stays open, so words said between phrases are no longer lost.",
      "The phrase being spoken is shown live before it is typed.",
      "“Keep up with my speech” types quickly and without deliberate typos so nothing queues up.",
      "Uses Windows' dictation model, meant for sentences; phrases Windows is unsure about are marked.",
    ],
  },
  {
    version: "1.1.4",
    date: "2026-11-23",
    title: "Region picker fixes and the microphone in view",
    changes: [
      "Fixed: selecting a screen region no longer closes NEXUS.",
      "The region picker now opens on every monitor, so a region on an extended screen can be selected.",
      "Dictation shows the microphone in use, a live input level, a Test button, the other microphones found and a shortcut to Windows sound settings.",
    ],
  },
  {
    version: "1.1.3",
    date: "2026-11-23",
    title: "Auto Typer: dictate, and mirror text from the screen",
    changes: [
      "Voice: speak and NEXUS types what you say into the text box you click in, with spoken punctuation and “delete that”.",
      "Screen (beta): select part of the screen; text that appears there is read on this PC and typed into another app.",
      "An Input → Output view shows what came in and what was typed.",
    ],
  },
  {
    version: "1.1.2",
    date: "2026-11-23",
    title: "Calendar: zoom, depth and motion",
    changes: [
      "Zoom the calendar: slider, Ctrl + wheel around the pointer, or + and − (0 fits the day).",
      "Zoomed in, blocks show their length, checklist progress and notes; half and quarter hours are labelled.",
      "Blocks are raised, lit tiles with coloured shadows; the one you drag lifts off the page.",
      "A hairline follows the pointer and shows the time it points at.",
      "Views tip into place and days slide in from the side you came from.",
    ],
  },
  {
    version: "1.1.1",
    date: "2026-11-23",
    title: "A schedule that adapts to you, and a calendar you can read at a glance",
    changes: [
      "Flexible routine: sleep moves later while you are still working, with its full length kept.",
      "After four hours away NEXUS asks whether that was your sleep (and breakfast); your day then starts when you are back.",
      "Admin and planning tasks go first after sleep; the rest of the day is refitted around the time you have.",
      "The whole waking day is open for work; only the gym keeps its fixed time.",
      "Calendar: the day fits the window, days slide sideways, blocks are coloured by category with priority flags.",
      "Releases are published from the build workflow; versions stay within 1.x.",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-11-22",
    title: "Start now, safer start-up, daily routine",
    changes: [
      "Start any task now: it begins in the next minute, the work clock counts, and tasks in the way follow in order.",
      "“now” and “in a minute” in AI Schedule mean exactly then.",
      "Start-up fix: saved data always loads after a Windows restart; recovery screen and more backups.",
      "Daily routine (sleep, sessions, breaks, lunch, gym) and first-in, first-out scheduling.",
      "Queue drag-and-drop, exact pushes with Undo, calendar redesign, time zone and working hours panel.",
      "Auto Typer: correct punctuation keys, shortest corrections, word-processor editing pad.",
      "Compact work clock, version and build labels, update check and feedback.",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-10-01",
    title: "First release",
    changes: ["Tasks, calendar, focus timers, world clocks, overlay, voice commands and smart scheduling."],
  },
];

/** "v1.1.0 · build 845442c · 22 Nov 2026" */
export function versionLabel(version: string, build: string, builtOn: string): string {
  const d = new Date(`${builtOn}T00:00:00Z`);
  const date = Number.isNaN(d.getTime()) ? builtOn : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `v${version} · build ${build} · ${date}`;
}

/** NEXUS stays on version 1 until its owner says otherwise. */
export const MAJOR = 1;
