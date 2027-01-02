/**
 * Release control in the UI: what a copy of NEXUS does about a published version, the data
 * format each release uses, and the checklist each test build is tried against in NEXUS Preview.
 * Pure, so the rules are tested without GitHub.
 */
import { isNewer } from "./updates";
import type { ReleaseRow } from "./platform";

// ---------------------------------------------------------------- data formats

/** The data format (database schema version) a release uses: its marker, or what is known for older releases. Mirrors the Rust rule. */
export function schemaOf(tag: string, notes: string): number | null {
  const m = notes.match(/<!-- nexus-schema:\s*(\d+)\s*-->/);
  if (m) return Number(m[1]);
  const v = tag.replace(/^v/i, "").split(".").map(Number);
  if (v.length !== 3 || v.some((n) => !Number.isInteger(n))) return null;
  const key = v[0] * 1e6 + v[1] * 1e3 + v[2];
  return key >= 1_001_030 && key <= 1_001_050 ? 6 : null;
}

// ---------------------------------------------------------------- what this copy does

export interface LatestInfo {
  version: string;
  notes: string;
}

export interface OwnStatus {
  found: boolean;
  withdrawn: boolean;
  prerelease: boolean;
}

export type UpdateDecision =
  | { kind: "none" }
  /** A newer full release: install it. */
  | { kind: "update"; to: string }
  /** This version was withdrawn: go back to the latest full release. */
  | { kind: "rollback"; to: string }
  /** This version was withdrawn, but the latest release cannot open this copy's data. */
  | { kind: "blocked"; to: string; reason: string };

/**
 * The build number in a release's notes. From 1.1.72 a version collects changes until it is released:
 * each time some are added it is built again under the same number, with a higher build.
 */
export const buildOf = (notes: string): number => Number(notes.match(/<!-- nexus-build:\s*(\d+)\s*-->/)?.[1] ?? 0);
/** The files of this version are being replaced right now. */
export const isBuilding = (notes: string): boolean => /<!-- nexus-building -->/.test(notes);
/** The same version as this copy, built again since. A copy that does not know its own build is left alone. */
export function newerBuild(rel: LatestInfo, current: string, build: number): boolean {
  return build > 0 && rel.version.replace(/^v/i, "") === current.replace(/^v/i, "") && buildOf(rel.notes) > build;
}

/**
 * What a copy of NEXUS does about the latest full release. `status` is GitHub's word on this
 * copy's own version (asked only when it is ahead of the latest release). NEXUS Preview never
 * updates itself: test builds reach it from the normal NEXUS.
 */
export function decideUpdate(o: { current: string; /** The build number of this copy. */ build?: number; latest: LatestInfo | null; status: OwnStatus | null; preview: boolean; schema: number }): UpdateDecision {
  if (o.preview || !o.latest) return { kind: "none" };
  const to = o.latest.version;
  if (isNewer(to, o.current) || newerBuild(o.latest, o.current, o.build ?? 0)) return { kind: "update", to };
  if (!isNewer(o.current, to) || !o.status?.withdrawn) return { kind: "none" };
  const target = schemaOf(to, o.latest.notes);
  if (target === null) return { kind: "blocked", to, reason: `The data format of ${to} is not known, so going back could leave NEXUS unable to open your data.` };
  if (target < o.schema) return { kind: "blocked", to, reason: `${to} uses an older data format than this version, so it could not open the data saved since.` };
  return { kind: "rollback", to };
}

// ---------------------------------------------------------------- the checklist for a test build

export type CheckAction = "lab" | "overlay-typer" | "typer" | "calendar" | "tasks" | "settings" | "dashboard" | "accounts" | "screens";

export interface ReleaseCheck {
  id: string;
  /** What to try, in a few words. */
  title: string;
  /** How to try it and what should happen. */
  how: string;
  /** Opens the place to try it. */
  open?: CheckAction;
}

/**
 * What each version asks to be checked before it is published, written with the change itself.
 * NEXUS Preview shows the list for its own version.
 */
export const RELEASE_CHECKS: Record<string, ReleaseCheck[]> = {
  "1.1.77": [
    { id: "own-tabs", title: "Every place keeps its own tabs", how: "Open a layout with tabs in two places, such as three computers at the top left and two below. Each bar shows only its own computers. Switch tabs in one place, then close one: the other bar does not change.", open: "screens" },
  ],
  "1.1.76": [
    { id: "rustdesk-names", title: "RustDesk computers by name", how: "In RustDesk turn off Settings, General, Other, Open connection in new tab, and close its window with the tabs. Open Screens: your computers no longer ask for an ID. Press Open on one of them: it opens in its place.", open: "screens" },
    { id: "rustdesk-tabs", title: "Several computers in one place", how: "In Screens press Add a window, RustDesk, tick three computers and leave Put these in one place on. Press Open them: all three open in the same spot, and there is one bar: the tabs at the left, RustDesk's + and window buttons at the right. Press the tabs to switch. Drag the window by the gap before the +, and maximise it: the tabs go with it. Close one with its X: it closes, and its tab goes.", open: "screens" },
    { id: "screens-dashboard", title: "Screens on the Dashboard", how: "Screens is no longer in the side menu. On the Dashboard scroll down to Screens, below TypeQuest: your saved layouts are in a row. Scroll it, press Open on one, then Arrange. Use Duplicate to make a second layout, and Switch to this to change between them.", open: "dashboard" },
    { id: "screens-design", title: "Arrangements and tab designs", how: "In Screens press a picture under Suggested arrangements, then Undo. At the bottom, under Computer tabs, choose another design with a tab bar open: it changes at once on every computer.", open: "screens" },
    { id: "screens-reconnect", title: "Connects again after being offline", how: "Open a computer from Screens and turn that computer's internet off for two minutes. Its tab turns red. Turn the internet on again and leave the keyboard and mouse alone: it connects again by itself, or at once with the round arrow on its tab.", open: "screens" },
    { id: "taskbar-away", title: "Your taskbar stays away over remote computers", how: "Windows must be set to hide the taskbar automatically. On each screen put the mouse at the bottom of a RustDesk window: your taskbar stays hidden and you can click the remote one. Do the same over Chrome: your taskbar comes up. Press the last button on the tabs: your taskbar comes up over RustDesk. Close NEXUS: the taskbar works as usual.", open: "screens" },
    { id: "rustdesk-itself", title: "Opened in RustDesk itself", how: "While a tab bar is open, open another computer of that layout from RustDesk's own window. It stays a normal RustDesk window without NEXUS tabs." },
    { id: "only-these", title: "Only these", how: "Press Only these on a group: its computers stay and the other windows of the layout close. Then press Open all.", open: "screens" },
  ],
  "1.1.75": [
    { id: "no-repeats", title: "Each task once on the calendar", how: "Open the calendar in Week. Nothing is listed above the cards any more: every planned task is only its card. Look at Day, Month and Agenda too.", open: "calendar" },
    { id: "work-order-time", title: "The work order follows a changed time", how: "Open Tasks, Work order. Click a task of 3 hours, change its minutes to 120 and save. It now takes 2 hours in the list, and the tasks after it start earlier. Undo puts it back.", open: "tasks" },
    { id: "day-side", title: "Day beside its side column", how: "Open the calendar, Day. Under Tasks without a time press the button on one: it gets a card at the time shown on the button.", open: "calendar" },
    { id: "routine-nav", title: "Daily routine above To do", how: "Open Tasks. Daily routine is at the top of the side menu, above To do. Click it: today's activities open below it. Press Change my routine: the editor opens.", open: "tasks" },
    { id: "screens", title: "Open your windows with one click", how: "Open two programs and put them side by side. In Screens press Save what is open, close both programs, then press Open all: both come back in their places. Press Only this on one: the other closes. Then add a RustDesk ID with Add a window.", open: "screens" },
    { id: "own-turn", title: "Only a missed turn counts", how: "Open Settings, Planning: the text under Archive tasks that wait too long says when a postponement counts. Plan three tasks today and let the first run late: a task that is pushed to tomorrow before its turn does not get the mark postponed 1x.", open: "tasks" },
    { id: "overlay-switch", title: "The overlay keeps its size", how: "Show the overlay and switch between Tasks and Auto Typer under the work clock. The window stays the same size, and idle time is beside the clock.", open: "dashboard" },
    { id: "asleep-no-question", title: "No question after sleep", how: "Clock in, start a task, and let the computer sleep for 10 minutes. Wake it: NEXUS does not ask whether you were working, and the time asleep is not offered under I was working.", open: "dashboard" },
    { id: "time-left", title: "Time left on the current task", how: "Start a task with the work clock running. On the Dashboard the card under the work clock rolls down and slowly empties, and the current task has its green bar. Take a break: it stops and says Paused. JSON / Excel is at the top of the Dashboard, where AI Schedule was.", open: "dashboard" },
    { id: "day-cards", title: "Day as cards", how: "Open the calendar and choose Day. The day is a column of raised cards with the times at the left, and the side column is as before. Drag a card into a free slot. Under View, Day as, Hour grid brings the old look back.", open: "calendar" },
    { id: "here-on-card", title: "You are here, on the card", how: "Start a task, or look while a part of your routine is going on. In the calendar the red line is on that card, and moves down it as the time passes.", open: "calendar" },
    { id: "start-archived", title: "Start from the archive", how: "Archive a task, open the Archive in Tasks and press play on it. It leaves the archive, shows under Today and is the current task on the Dashboard.", open: "tasks" },
    { id: "preview-name", title: "The Preview says what it is", how: "PREVIEW is beside the logo. Hover over this window's icon in the taskbar, and over its icon in the tray: both say NEXUS Preview." },
    { id: "preview-fresh", title: "The Preview starts from your real data", how: "Add a task called Test here. It is not in your normal NEXUS. Close this window and open NEXUS Preview again from the Start menu: Test is gone, and your real tasks are here.", open: "tasks" },
  ],
  "1.1.74": [
    { id: "own-routine", title: "A routine of your own", how: "Open the calendar, View, Daily routine. Check that your own times are still there. Rename Gym, add Prayer under At a set time and pick its days and time, and move Breakfast up. The day on the right changes with it, and the calendar shows the new names.", open: "calendar" },
    { id: "continue-later", title: "Go on another day", how: "Start a task and let the work clock run for a few minutes. On the Dashboard press the calendar arrow on it (Continue later) and choose Tomorrow. Today's calendar keeps the time you worked, marked Worked, and tomorrow has only the rest. Undo joins it up again.", open: "dashboard" },
    { id: "asleep", title: "Asleep is not idle", how: "Let the computer sleep for at least 10 minutes and wake it. On the Dashboard press the idle time in the Work clock: Asleep has gone up by about that long, and Idle only by the minutes before it slept.", open: "dashboard" },
    { id: "accounts-json", title: "Fill Accounts from JSON", how: "Open Accounts, sign in, press Fill from JSON and Copy JSON form. Fill in one client and one account, paste it back and look at the list before saving. Paste the same text again: it says Already there.", open: "accounts" },
    { id: "users-setup", title: "Users without a code, and the right versions", how: "Open Accounts, Users. If it asks for a setup: copy the text, run it in Supabase, then press Show the numbers. Under Downloads the newest version is the newest released one; test builds are named below it.", open: "accounts" },
    { id: "cards-everywhere", title: "3D cards in every calendar view", how: "Open the calendar and press Day, Month and Agenda in turn. In Agenda each day shows its free time and its empty spots: drag a card into a green spot, then click another spot to plan something. In Month each day says how much is free.", open: "calendar" },
    { id: "routine-presets", title: "Ready-made days", how: "In Daily routine press Simple day: the gym and exercise go. Press Undo in the notice: your own routine is back.", open: "calendar" },
  ],
  "1.1.73": [
    { id: "sleep-tray", title: "Sleep when away, from the tray", how: "In your normal NEXUS, once it runs this version: under Settings, Startup, tray & sleep, choose 10 minutes, then close the window so NEXUS is only in the tray. Leave the computer alone. After 9 minutes the notice appears, and a minute later the computer sleeps. Wake it and open that page again: Last time away says it was put to sleep, or names what kept it awake.", open: "settings" },
    { id: "postpone-hover", title: "Postpone appears on hover", how: "Under Tasks, Today, no row shows Postpone until you point at it. Then its icon is beside Archive and Delete. Press it: the choices open as before.", open: "tasks" },
  ],
  "1.1.72": [
    { id: "card-board", title: "The calendar's card board", how: "Open the calendar, Week. Today is the wide column, and the red marker says You are here with the time now. Drag a card into a free slot: it moves there. Drag one onto another day. Press Undo or drag it back. Then try View, Week as, Hour grid.", open: "calendar" },
    { id: "two-tasks", title: "Two tasks at once", how: "Start a task, then press the play button on another one and choose Both at once. The Dashboard says Two tasks: 1 and 2 choose the one shown. Let a few minutes pass: both count the time. Complete one: the other carries on.", open: "tasks" },
    { id: "sleep-away", title: "Sleep when away", how: "Under Settings, Startup, tray & sleep, turn on Let the computer sleep when I'm away and choose 10 minutes. Leave the keyboard and mouse alone, with no video playing and nothing planned soon. After 9 minutes a notice appears: move the mouse and it goes away. Leave it again: a minute after the notice the computer sleeps. Wake it: it must not go straight back to sleep.", open: "settings" },
  ],
  "1.1.71": [
    { id: "release-limit", title: "Updates build up before a release", how: "In your normal NEXUS, once it runs this version, open Settings, About, Release control. Under Next update set how many releases are allowed in how many days. Until then Approve only collects, and you see the date from which you can release. In the Preview, only look at it.", open: "settings" },
  ],
  "1.1.70": [
    { id: "idle-time", title: "Computer idle time", how: "On the Dashboard, look at the Work clock: the idle time is on the right of its big number. Leave the keyboard and mouse alone for three minutes: it grows by about three. Press it for the times and the last 7 days. If you can, let the PC sleep for a few minutes: that time must not be added.", open: "dashboard" },
  ],
  "1.1.69": [
    { id: "json-tasks", title: "Tasks from JSON", how: "Under Tasks press JSON / Excel, then Copy JSON form. Paste it into Notepad, fill in a title and a due date, copy it, and paste it into the Quick add line. A window shows the task: press Add. Then press Undo in the message.", open: "tasks" },
    { id: "excel-tasks", title: "Tasks from Excel", how: "Press Copy Excel headings and paste into cell A1 in Excel. Fill in two or three rows, copy them together with the headings, and paste into Quick add. Check the dates in the list before you press Add.", open: "tasks" },
  ],
  "1.1.68": [
    { id: "postpone", title: "Postpone a task", how: "Under Tasks, Today, press Postpone on a task. Each choice shows the exact new time. Choose Tomorrow: the task leaves Today and appears under Tomorrow & later, and on the calendar. Press Undo in the message: it is back where it was.", open: "tasks" },
  ],
  "1.1.67": [
    { id: "task-lists", title: "The new task lists", how: "Open Tasks. The numbers beside Today, Tomorrow & later and No date add up to All open tasks. Late tasks are at the top of Today. Tomorrow & later has headings by week. Press History for Completed, Archive and Trash.", open: "tasks" },
    { id: "task-added-where", title: "A new task says where it went", how: "In Today, type a task without a date and press Add. If it was not planned for today, a message says which list it is in, and Show it opens that list.", open: "tasks" },
  ],
  "1.1.66": [
    { id: "dash-clocks", title: "Choose the dashboard's two clocks", how: "On the Dashboard press the place name on a clock and choose another, for example US Eastern. Press the round button between the clocks to swap them. Close and open the Preview: your choice is still there.", open: "dashboard" },
  ],
  "1.1.65": [
    { id: "downloads", title: "Downloads by version", how: "Under Accounts, Users, look at Downloads: the total and each version. It needs no code. Your own previews and tests are not PCs, so expect it to be higher than the number of users." },
    { id: "count-quiet", title: "Counting without a message", how: "After you release this version, start your normal NEXUS and wait a minute. No message about counting appears, and Accounts, Users shows this PC under Used today (once nexus-users.sql has been run)." },
  ],
  "1.1.64": [
    { id: "bullets", title: "Bullet the selected text", how: "In the Auto Typer select a few lines and press Bullets. Each gets a bullet; press again and they go. Then press Start and type them into the app you use, to see the bullets arrive once per line.", open: "typer" },
  ],
  "1.1.63": [
    { id: "click-through", title: "Click-through on and off", how: "In the overlay press the click-through button: clicks now go to the app underneath. Point at the same button and press it again: it turns off. Try it in the small size and in the Auto Typer face too." },
    { id: "settings-menu", title: "Settings in menus", how: "Open Settings: you see groups with their topics. Open one, then another from the menu at the side. Type click through in Find a setting. Press More on a long explanation: the switch beside it must not change.", open: "settings" },
    { id: "archive-task", title: "Archive and bring back a task", how: "Under Tasks, point at a task and press Archive. It leaves the list and the calendar and appears under Archive. Unarchive it: it comes back.", open: "tasks" },
    { id: "archive-ask", title: "Old tasks: NEXUS asks first", how: "About a minute after NEXUS Preview opens, if you have tasks that waited too long it asks whether to archive them, and lists them with the reason. Try Archive them, then Undo. The limits are in Settings, under Smart Scheduling.", open: "tasks" },
    { id: "archive-chat", title: "Archive a chat", how: "Under Auto Typer, in Linked chat, press the archive button next to a chat. It leaves the list; Archived shows it with its history. Restore it. (Skip this if you have no linked chats.)", open: "typer" },
    { id: "users-page", title: "The Users page", how: "Run nexus-users.sql in Supabase, then under Accounts, Users, paste the manager code. The page should open with the numbers, all zero at first: NEXUS Preview itself is never counted." },
    { id: "approve-release", title: "Approve and release", how: "In your normal NEXUS, once it runs this version, Release control has the switch Release to everyone as soon as I approve. In the Preview, look at it under Settings, About.", open: "settings" },
  ],
  "1.1.62": [
    { id: "typing", title: "Typing in windows works", how: "Under Accounts, People, press Add person and type a full name, then a contact. Then press File on someone and type a whole sentence in Notes. Every letter should appear in the box you clicked, and the cursor should stay there." },
  ],
  "1.1.61": [
    { id: "texas-live", title: "Texas time is live everywhere", how: "Open Time zone & working hours and leave it open for a minute or two. The Texas time in it should keep up with the TX clock at the top, and with a Texas clock online." },
    { id: "texas-hours", title: "Texas hours stay at Texas time", how: "Set today's working hours as 8 AM Texas time. It should show 5 PM in Kenya (winter time in Texas). Days without hours of their own should follow it at 8 AM Texas time too." },
  ],
  "1.1.60": [
    { id: "documents", title: "Documents for a client", how: "Under Accounts, Clients, press File on a client. Choose CV and add a PDF, then press its name: it opens. Delete it, and check your original file is still where it was." },
    { id: "linked-folder", title: "Link a folder", how: "In the same place press Link a folder and choose a project's source code folder. Press its name: the folder opens. Unlink it, and check the folder is untouched." },
    { id: "platform-list", title: "Platforms with payment, work and reviews", how: "Under Platforms, sort by Best reviews and by Most open listings, and open Outlier. It should show what public sources say, and let you add your own stars and a note." },
    { id: "own-platform", title: "Add your own platform", how: "Press Add platform, give it a name and save. It should appear under Added by me and in Add accounts on a client." },
  ],
  "1.1.59": [
    { id: "private-file", title: "A private file on each person", how: "Open Accounts as the manager, go to People and press File on a tasker or client. Set some stars, add a review, a note and a link, press Done, then open it again: everything is still there, and the average shows next to File." },
    { id: "project-file", title: "And on each project", how: "Under Projects & tasks, press File on a project and rate it. Under Clients, the same File button is next to each client's name." },
    { id: "file-hidden", title: "Taskers cannot see it", how: "Sign out and sign in as a tasker you wrote about. Nothing from the file should appear anywhere on their side." },
  ],
  "1.1.58": [
    { id: "clients", title: "Clients and their accounts", how: "Open Accounts and sign in as the manager. Under People, add a client (Owns accounts) with a client number. Under Clients, press Add accounts, tick a few platforms and add them: each appears as Not yet activated with 15% withholding." },
    { id: "status-work", title: "Status, work and taskers", how: "Under Clients, change an account's status from the list and switch it to Has work. With nobody helping it shows \"Nobody yet\"; put a tasker on it under Accounts and the name appears. The filter \"Has work, no tasker helping\" finds the rest." },
    { id: "money", title: "Earnings, expenses and tax held", how: "Open an account and record earnings of 1,000, a working expense and some tax paid. Tax at 15% should be 150, and Tax held should be 150 minus what you recorded as paid. Set a referrer with a percentage on the account and check the Referrer figure." },
    { id: "old-data", title: "Your existing accounts are intact", how: "Accounts, people, tasks and ledger entries you already had should all still be there, with the same figures (accounts with no referrer are unchanged)." },
  ],
  "1.1.57": [
    { id: "bundle-list", title: "The whole update in one checklist", how: "This checklist should show the checks of every test build since the last release (1.1.56 and 1.1.57), each under its version." },
    { id: "approve-collects", title: "Approve collects, without releasing", how: "In your normal NEXUS, open Settings → About → Release control. Under Next update, press Approve on one test build: it turns green and says approved, and nothing is released (Everyone runs stays the same). Take back approval works too.", open: "settings" },
    { id: "release-bundle", title: "Release them together", how: "Approve every test build, then press Release all. Everyone runs shows the newest version, and its What changed lists every version in the update." },
  ],
  "1.1.56": [
    { id: "update-is-nexus", title: "Updating gives you NEXUS, not the Preview", how: "In your normal NEXUS, check for updates and install this version. NEXUS itself should restart on the new version (Settings → About shows it), with your own tasks and calendar. NEXUS Preview should not open." },
  ],
  "1.1.55": [
    { id: "capture-paste", title: "Right-click, then paste everything", how: "In the Auto Typer, mark a reading region and right-click inside it a few times over different text, without clicking on NEXUS in between. Then click into Notepad and press Ctrl+V once: everything in the Auto Typer's text box should paste." },
  ],
  "1.1.54": [
    { id: "held", title: "An important appointment waits for you", how: "Add a short appointment marked Important (★) that ends in a few minutes. When its time is over, the dashboard should show it under \"Important — not done yet\" and keep it there, even after the next appointment begins.", open: "dashboard" },
    { id: "mark-done", title: "Mark done lets it go", how: "Press Mark done on it (or open it and press Mark done). It should leave the dashboard. Open it again and press Mark not done: it comes back." },
    { id: "not-moved", title: "NEXUS never moves it", how: "Give a task a time block, open the block, mark it Important, and let its time pass without finishing the task. It should stay where it was, not be pushed forward, and wait on the dashboard instead.", open: "calendar" },
  ],
  "1.1.53": [
    { id: "resize-edges", title: "Resize the window by its edges", how: "Open NEXUS Preview without maximizing it, then drag each edge and a corner of the window. It should resize straight away, on both of your monitors, with no need to maximize first." },
    { id: "capture-copies", title: "Each capture copies the whole text box", how: "In the Auto Typer, mark a reading region and right-click inside it two or three times over different text. After each right-click the region bar should say \"all copied\". Then press Ctrl+V in Notepad: everything in the text box should paste." },
    { id: "capture-copy-off", title: "Copying can be turned off", how: "Turn off \"Copy the text box after each capture\" in the Auto Typer settings, right-click in the region again, and check the clipboard is left alone." },
  ],
  "1.1.52": [
    { id: "opens-right-size", title: "Opens with normal-size text", how: "Quit NEXUS Preview completely (tray icon → Quit), open it again, and repeat a few times. The text should be its normal size every time, with no need to maximize and restore." },
    { id: "other-display", title: "On another display", how: "If you use a second screen or display scaling (Windows Settings → Display → Scale), move the window there, quit, and open it again: still normal size.", open: "dashboard" },
    { id: "lab-and-typequest", title: "Typing Lab and TypeQuest open normally", how: "Open the Typing Lab, and TypeQuest from the dashboard: both should show normal-size text.", open: "lab" },
  ],
  "1.1.51": [
    { id: "preview-data", title: "Your data is here", how: "Your tasks, calendar and settings should look as they do in your normal NEXUS. Changes you make here stay in the preview.", open: "dashboard" },
    { id: "lab", title: "The Typing Lab runs", how: "Open the Typing Lab and press Run all. NEXUS should keep working while it types, the window should close normally, and every result should pass.", open: "lab" },
    { id: "overlay", title: "The overlay's Auto Typer", how: "Open the overlay, press the keyboard button, paste a few lines and type them into Notepad.", open: "overlay-typer" },
    { id: "calendar", title: "Calendar and tasks as usual", how: "Add a task with a deadline and check it lands on the calendar where you expect.", open: "calendar" },
  ],
};

export const checksFor = (version: string): ReleaseCheck[] => RELEASE_CHECKS[version.replace(/^v/i, "")] ?? [];

export type Mark = "works" | "problem";

export interface CheckMark {
  mark: Mark;
  note?: string;
}

/** Ready to publish: every check marked as working. A version with no checks needs none. */
export function readyToPublish(checks: ReleaseCheck[], marks: Record<string, CheckMark | undefined>): boolean {
  return checks.every((c) => marks[c.id]?.mark === "works");
}

/** The report sent to GitHub for the checks marked as a problem. */
export function problemReport(checks: ReleaseCheck[], marks: Record<string, CheckMark | undefined>, extra = ""): { title: string; body: string } | null {
  const bad = checks.filter((c) => marks[c.id]?.mark === "problem");
  if (!bad.length && !extra.trim()) return null;
  const title = bad.length ? `Problem with ${bad.map((c) => c.title.toLowerCase()).join(", ")}` : "Problem found while testing";
  const lines = bad.map((c) => `- **${c.title}**${marks[c.id]?.note?.trim() ? `: ${marks[c.id]!.note!.trim()}` : ""}`);
  const passed = checks.filter((c) => marks[c.id]?.mark === "works").map((c) => c.title);
  const body = [lines.join("\n"), extra.trim(), passed.length ? `Working: ${passed.join(", ")}.` : ""].filter(Boolean).join("\n\n");
  return { title, body };
}

// ---------------------------------------------------------------- bundles

/**
 * The next update: the test builds after the latest full release, oldest first. Each build holds
 * every change before it, so releasing the newest releases them all, with all their notes.
 * Withdrawn builds are left out (their notes are not shown). What is released is the newest
 * approved build (`target`), with everything before it; builds after it keep waiting.
 */
export interface Bundle {
  latest: ReleaseRow | null;
  builds: ReleaseRow[];
  newest: ReleaseRow | null;
  approved: number;
  /** The newest approved build: the version everyone moves to. */
  target: ReleaseRow | null;
  /** What `target` brings: the builds up to and including it. */
  included: ReleaseRow[];
}

/** The builds up to and including `r`: approving `r` approves them, because it contains them. */
export const upTo = (builds: ReleaseRow[], r: ReleaseRow) => builds.filter((b) => !isNewer(b.tag, r.tag));

/**
 * Versions everyone can go back to, newest first: full releases, and test builds that were approved,
 * older than the current one and not withdrawn. The first is where everyone goes when the current one is withdrawn.
 */
export function fallbacks(rows: ReleaseRow[]): ReleaseRow[] {
  const latest = rows.find((r) => r.latest);
  if (!latest) return [];
  return rows.filter((r) => !r.withdrawn && !r.latest && (!r.prerelease || r.approved) && isNewer(latest.tag, r.tag)).sort((a, b) => (isNewer(a.tag, b.tag) ? -1 : 1));
}

export function bundleOf(rows: ReleaseRow[]): Bundle {
  const latest = rows.find((r) => r.latest) ?? null;
  const builds = rows
    .filter((r) => r.prerelease && !r.withdrawn && (!latest || isNewer(r.tag, latest.tag)))
    .sort((a, b) => (isNewer(a.tag, b.tag) ? 1 : isNewer(b.tag, a.tag) ? -1 : 0));
  const approved = builds.filter((r) => r.approved).length;
  const target = builds.filter((r) => r.approved).at(-1) ?? null;
  return { latest, builds, newest: builds.at(-1) ?? null, approved, target, included: target ? upTo(builds, target) : [] };
}

/** The checks NEXUS Preview at `current` shows: every version after the latest full release up to its own, oldest first. */
export function bundleChecks(current: string, latestTag: string | null): { version: string; checks: ReleaseCheck[] }[] {
  const cur = current.replace(/^v/i, "");
  return Object.keys(RELEASE_CHECKS)
    .filter((v) => v === cur || (isNewer(cur, v) && (!latestTag || isNewer(v, latestTag))))
    .sort((a, b) => (isNewer(a, b) ? 1 : isNewer(b, a) ? -1 : 0))
    .map((version) => ({ version, checks: RELEASE_CHECKS[version] }));
}

// ---------------------------------------------------------------- how often updates go out

/** The manager's own limit: at most `max` releases in any `days` days, so updates build up in between. 1.1.71. */
export interface ReleaseLimit {
  enabled: boolean;
  max: number;
  days: number;
}
export const DEFAULT_RELEASE_LIMIT: ReleaseLimit = { enabled: true, max: 1, days: 7 };
export function normalizeReleaseLimit(raw: Partial<ReleaseLimit> | undefined): ReleaseLimit {
  const n = (v: unknown, d: number, top: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(top, Math.max(1, Math.round(v))) : d);
  return { enabled: raw?.enabled !== false, max: n(raw?.max, DEFAULT_RELEASE_LIMIT.max, 20), days: n(raw?.days, DEFAULT_RELEASE_LIMIT.days, 90) };
}

/** When a version went to everyone; null when it never did. Before 1.1.71 only the day it was built is known. */
export function releasedAt(r: ReleaseRow): number | null {
  const m = r.notes.match(/<!-- nexus-released:\s*(\d+)\s*-->/);
  if (m) return Number(m[1]);
  const built = Date.parse(r.publishedAt);
  return !r.prerelease && Number.isFinite(built) ? built : null;
}

export interface ReleaseGate {
  open: boolean;
  /** When the next release is allowed, while closed. */
  nextAt: number | null;
  /** Releases that count now, newest first. A withdrawn one does not count, so its replacement can go out. */
  recent: { tag: string; at: number }[];
}
export function releaseGate(rows: ReleaseRow[], limit: ReleaseLimit, now: number): ReleaseGate {
  const span = limit.days * 86_400_000;
  const recent = rows
    .filter((r) => !r.withdrawn)
    .flatMap((r) => { const at = releasedAt(r); return at != null && at > now - span ? [{ tag: r.tag, at: Math.min(at, now) }] : []; })
    .sort((a, b) => b.at - a.at);
  if (!limit.enabled || recent.length < limit.max) return { open: true, nextAt: null, recent };
  return { open: false, nextAt: recent[limit.max - 1].at + span, recent };
}
