import { DateTime } from "luxon";
import { parseMoney } from "./finance";
import { PLATFORM_CATEGORIES, WITHHOLDING_PCT, allPlatforms, type Platform, type PlatformCategory } from "./platforms";
import { CRITERIA, checkFile, type FileKind, type PrivateFile } from "./privateFile";
import { checkAccount, checkJob, checkProject } from "./rules";
import { ACCOUNT_STATUSES, type Account, type Books, type Entry, type EntryKind, type Id, type Job, type JobStatus, type Person, type PlatformRecord, type Project, type WorkType } from "./types";

/**
 * Filling Accounts from one JSON text: platforms, clients and other people, accounts, projects, tasks and the ledger (1.1.74).
 * Everything refers to the rest by name, so it can be written by hand or by an AI. Reading only plans; the store saves.
 */

export type ImportKind = "platform" | "person" | "account" | "project" | "job" | "entry";
export type ImportRecord = { [K in ImportKind]: { kind: K; record: { platform: PlatformRecord; person: Person; account: Account; project: Project; job: Job; entry: Entry }[K] } }[ImportKind];
export interface ImportLine {
  kind: ImportKind;
  label: string;
  detail: string;
  /** same: it is there already and stays as it is. skip: it cannot be added, `why` says so. */
  action: "add" | "update" | "same" | "skip";
  why?: string;
  warnings: string[];
}
export interface BooksImport {
  error: string | null;
  lines: ImportLine[];
  /** In the order they have to be saved. */
  records: ImportRecord[];
  /** About the whole text. */
  notes: string[];
}

const ORDER: ImportKind[] = ["platform", "person", "account", "project", "job", "entry"];
export const KIND_LABEL: Record<ImportKind, [string, string]> = { platform: ["platform", "platforms"], person: ["person", "people"], account: ["account", "accounts"], project: ["project", "projects"], job: ["task", "tasks"], entry: ["ledger entry", "ledger entries"] };
const MAX = 3000;

const keyOf = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "");
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Names of things NEXUS does not keep in Accounts. */
const SECRET = /pass(word|code|phrase)|^pins?$|secret|apikey|accesskey|token|ssn|socialsecurity|idnumber|nationalid|passport|driv\w*licen|cardnumber|cvv|recovery|backupcode|2fa|otp|bankaccount|routing|iban|login/;

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);

/** One entry of the text: fields by any of their names, and what was left unread. */
class Fields {
  private map = new Map<string, { name: string; value: unknown }>();
  private used = new Set<string>();
  warnings: string[] = [];
  constructor(raw: Raw) {
    for (const [k, v] of Object.entries(raw)) this.map.set(keyOf(k), { name: k, value: v });
  }
  get(...names: string[]): unknown {
    let found: unknown;
    for (const n of names) {
      const hit = this.map.get(n);
      if (!hit) continue;
      this.used.add(n);
      const v = typeof hit.value === "string" ? hit.value.trim() : hit.value;
      if (found === undefined && v !== "" && v != null && !(typeof v === "string" && /^y{4}-m{2}-d{2}/i.test(v))) found = v;
    }
    return found;
  }
  text(...names: string[]): string | undefined {
    const v = this.get(...names);
    return typeof v === "string" ? v : typeof v === "number" ? String(v) : undefined;
  }
  yes(...names: string[]): boolean | undefined {
    const v = this.get(...names);
    if (typeof v === "boolean") return v;
    return v == null ? undefined : /^(yes|y|true|1|active|on)$/i.test(String(v));
  }
  list(...names: string[]): unknown[] | undefined {
    const v = this.get(...names);
    if (v == null) return undefined;
    return (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,;]/) : [v]).map((x) => (typeof x === "string" ? x.trim() : x)).filter((x) => x !== "" && x != null);
  }
  pct(what: string, ...names: string[]): number | undefined {
    const v = this.get(...names);
    if (v == null) return undefined;
    const n = Number(String(v).replace("%", ""));
    if (Number.isFinite(n) && n >= 0 && n <= 100) return n;
    this.warnings.push(`${what} “${String(v)}” is not a percentage from 0 to 100, so it was left out.`);
    return undefined;
  }
  cents(what: string, ...names: string[]): number | undefined {
    const v = this.get(...names);
    if (v == null) return undefined;
    const n = parseMoney(String(v).replace(/[A-Za-z$€£₦]/g, ""));
    if (n != null) return n;
    this.warnings.push(`${what} “${String(v)}” is not an amount, so it was left out.`);
    return undefined;
  }
  /** YYYY-MM-DD. 03/04/2027 can mean two days, so it is refused rather than guessed. */
  day(what: string, ...names: string[]): string | undefined {
    const v = this.text(...names);
    if (!v) return undefined;
    for (const f of ["yyyy-MM-dd", "yyyy/MM/dd", "d LLL yyyy", "d LLLL yyyy", "LLL d, yyyy", "LLLL d, yyyy"]) {
      const d = DateTime.fromFormat(v, f, { locale: "en" });
      if (d.isValid) return d.toISODate()!;
    }
    const iso = DateTime.fromISO(v);
    if (iso.isValid && /^\d{4}-/.test(v)) return iso.toISODate()!;
    this.warnings.push(`${what} “${v}” was not understood. Write dates as 2027-01-31.`);
    return undefined;
  }
  /** Say what was not used, once everything else has been read. */
  done(): string[] {
    const left = [...this.map].filter(([k, x]) => !this.used.has(k) && x.value != null && x.value !== "");
    const secret = left.filter(([k]) => SECRET.test(k)).map(([, x]) => `“${x.name}”`);
    const other = left.filter(([k]) => !SECRET.test(k)).map(([, x]) => `“${x.name}”`);
    if (secret.length) this.warnings.push(`${secret.join(", ")} not saved: passwords, keys and ID numbers are not kept in Accounts.`);
    if (other.length) this.warnings.push(`${other.join(", ")} not understood, so left out.`);
    return this.warnings;
  }
}

const workType = (v: string | undefined): WorkType | undefined => (v == null ? undefined : /1099|contract|freelanc/i.test(v) ? "1099" : /w-?2|employ/i.test(v) ? "W2" : /either|both/i.test(v) ? "either" : undefined);
const KINDS: [RegExp, EntryKind][] = [
  [/tasker|adviser|advisor/, "tasker_pay"],
  [/owner|client|payout/, "owner_payout"],
  [/refer|introduc/, "referrer_pay"],
  [/tax|withh/, "tax"],
  [/expense|cost|spent/, "expense"],
  [/income|earn|revenue|received/, "income"],
];
const STATUS: [RegExp, JobStatus][] = [[/paid/, "paid"], [/approv/, "approved"], [/submit|review/, "submitted"], [/progress|started|working/, "in_progress"], [/assign|new|open|todo/, "assigned"]];

export interface ReadOptions {
  now: number;
  /** Also change what is there already, with the fields the text gives. Otherwise it is left alone. */
  update: boolean;
  id?: () => string;
}

export function readBooks(src: string, books: Books, o: ReadOptions): BooksImport {
  const out: BooksImport = { error: null, lines: [], records: [], notes: [] };
  if (!src.trim()) return out;
  const newId = o.id ?? (() => crypto.randomUUID());
  let root: unknown;
  try {
    // an answer from an AI often comes with a code fence or a sentence around it
    const a = src.indexOf("{");
    const b = src.lastIndexOf("}");
    root = JSON.parse(a >= 0 && b > a && src.trim()[0] !== "[" ? src.slice(a, b + 1) : src);
  } catch (e) {
    return { ...out, error: `This is not complete JSON yet (${e instanceof Error ? e.message : String(e)}). A missing comma or quote is the usual reason.` };
  }
  if (!isObj(root)) return { ...out, error: "Start with the form: one { } with lists such as \"clients\" and \"accounts\" in it." };

  // ---- the lists
  const lists: Record<ImportKind, { raw: Raw; role?: "owner" | "tasker" | "referrer" }[]> = { platform: [], person: [], account: [], project: [], job: [], entry: [] };
  const SECTIONS: Record<string, [ImportKind, ("owner" | "tasker" | "referrer")?]> = {
    platforms: ["platform"], people: ["person"], persons: ["person"], clients: ["person", "owner"], owners: ["person", "owner"], taskers: ["person", "tasker"], advisers: ["person", "tasker"], advisors: ["person", "tasker"], users: ["person", "tasker"], team: ["person", "tasker"],
    referrers: ["person", "referrer"], accounts: ["account"], projects: ["project"], tasks: ["job"], jobs: ["job"], work: ["job"], ledger: ["entry"], ledgers: ["entry"], payments: ["entry"], entries: ["entry"], transactions: ["entry"],
  };
  let count = 0;
  // parts of the form nobody filled in
  const blank = new Set(Object.values(JSON.parse(booksForm()) as Record<string, unknown[]>).map((l) => JSON.stringify(l[0])));
  for (const [name, value] of Object.entries(root)) {
    const s = SECTIONS[keyOf(name)] ?? SECTIONS[`${keyOf(name)}s`];
    if (!s) {
      out.notes.push(keyOf(name).startsWith("doc") ? "Documents cannot come from JSON: add the files under a person or project." : `The list “${name}” was not understood, so it was left out.`);
      continue;
    }
    for (const x of Array.isArray(value) ? value : [value]) {
      if (++count > MAX) return { ...out, error: `That is more than ${MAX.toLocaleString("en")} entries. Paste them in parts.` };
      if (blank.has(JSON.stringify(x))) continue;
      const nameField = s[0] === "job" ? "title" : "name";
      if (isObj(x)) lists[s[0]].push({ raw: x, role: s[1] });
      else if (typeof x === "string" && x.trim()) lists[s[0]].push({ raw: { [nameField]: x }, role: s[1] });
    }
  }

  // ---- a copy of the books that fills up as entries are read, so every rule sees the ones before it
  const sim: Books = { ...books, people: [...books.people], accounts: [...books.accounts], projects: [...books.projects], jobs: [...books.jobs], entries: [...books.entries], platforms: [...books.platforms] };
  const LIST = { platform: "platforms", person: "people", account: "accounts", project: "projects", job: "jobs", entry: "entries" } as const;
  const changed = new Map<string, ImportRecord>();
  const made = new Set<Id>();
  const put = (r: ImportRecord) => {
    const list = sim[LIST[r.kind]] as { id: Id }[];
    const i = list.findIndex((x) => x.id === r.record.id);
    if (i >= 0) list[i] = r.record;
    else {
      list.push(r.record);
      made.add(r.record.id);
    }
    changed.set(`${r.kind}:${r.record.id}`, r);
  };
  const line = (kind: ImportKind, label: string, action: ImportLine["action"], detail: (string | undefined | false)[], warnings: string[], why?: string) => {
    out.lines.push({ kind, label, action, detail: detail.filter(Boolean).join(" · "), warnings, why });
  };
  /** Only the fields the text gave. */
  const given = <T extends object>(x: T): Partial<T> => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as Partial<T>;

  const findPerson = (name: string) => sim.people.find((p) => same(p.name, name));
  const ROLE_NAME = { owner: "a client", tasker: "a tasker", referrer: "a referrer" };
  /** The person an entry names, with the role it needs; added when there is none yet. */
  const need = (name: string, role: "owner" | "tasker" | "referrer", w: string[]): Id => {
    const p = findPerson(name);
    if (p) {
      if (!p[role]) {
        put({ kind: "person", record: { ...p, [role]: true } });
        w.push(`${p.name} is now also marked as ${ROLE_NAME[role]}.`);
      }
      return p.id;
    }
    const record: Person = { id: newId(), name: name.trim(), owner: false, tasker: false, contact: "", pin: null, active: true, createdAt: o.now, [role]: true };
    put({ kind: "person", record });
    line("person", record.name, "add", [`Added as ${ROLE_NAME[role]}, because another entry names them`], []);
    return record.id;
  };
  const findPlatform = (name: string): Platform | undefined => allPlatforms(sim.platforms).find((p) => keyOf(p.name) === keyOf(name) || p.id === name);

  /** Ratings, notes, reviews and links for the private file. */
  const file = (kind: FileKind, f: Fields, cur: PrivateFile | undefined, note: string | undefined): PrivateFile | undefined => {
    const ratings = f.get("ratings", "rating");
    const links = f.list("links", "link");
    const reviews = f.list("reviews", "review");
    if (!note && !ratings && !links && !reviews) return cur;
    const next: PrivateFile = { ratings: { ...(cur?.ratings ?? {}) }, notes: [...(cur?.notes ?? [])], reviews: [...(cur?.reviews ?? [])], links: [...(cur?.links ?? [])] };
    if (note && !next.notes.some((n) => n.text === note)) next.notes.push({ id: newId(), at: o.now, text: note });
    if (isObj(ratings)) {
      for (const [k, v] of Object.entries(ratings)) {
        const c = CRITERIA[kind].find((x) => x.id === keyOf(k) || keyOf(x.label) === keyOf(k));
        const n = Number(v);
        if (c && Number.isInteger(n) && n >= 1 && n <= 5) next.ratings[c.id] = n;
        else if (v !== "" && v != null && n !== 0) f.warnings.push(`Rating “${k}: ${String(v)}” left out. Use 1 to 5 for ${CRITERIA[kind].map((x) => x.id).join(", ")}.`);
      }
    }
    for (const r of reviews ?? []) if (isObj(r) && String(r.text ?? "").trim()) next.reviews.push({ id: newId(), at: o.now, stars: Number(r.stars), text: String(r.text).trim() });
    for (const l of links ?? []) {
      const url = isObj(l) ? String(l.url ?? "").trim() : String(l);
      if (url && !next.links.some((x) => x.url === url)) next.links.push({ id: newId(), label: (isObj(l) && String(l.label ?? "").trim()) || url.replace(/^https?:\/\//, "").split("/")[0], url });
    }
    const bad = checkFile(kind, next);
    if (!bad) return next;
    f.warnings.push(`The private notes were left out: ${bad}`);
    return cur;
  };

  // ---- platforms
  for (const { raw } of lists.platform) {
    const f = new Fields(raw);
    const name = f.text("name", "platform", "title");
    const cat = f.text("category", "kind", "group");
    const type = workType(f.text("worktype", "type", "paytype"));
    const note = f.text("note", "notes", "description");
    const rate = f.get("myratings", "ratings", "rating");
    const r = isObj(rate) ? new Fields(rate) : f;
    const stars = (...n: string[]) => {
      const v = r.get(...n);
      if (v == null || Number(v) === 0) return undefined;
      const x = Number(v);
      if (Number.isInteger(x) && x >= 1 && x <= 5) return x;
      f.warnings.push(`Rating “${String(v)}” left out: use 1 to 5.`);
      return undefined;
    };
    const mine = given({ payment: stars("payment", "pay"), tasks: stars("tasks", "work"), reputation: stars("reputation"), note: r === f ? undefined : r.text("note", "notes") });
    const w = f.done();
    if (!name) {
      if (Object.values(raw).some((v) => v !== "" && v != null)) line("platform", "(no name)", "skip", [], w, "It has no name.");
      continue;
    }
    const known = findPlatform(name);
    const cur = known && sim.platforms.find((p) => p.id === known.id);
    const rated = Object.keys(mine).length > 0;
    if (known) {
      if (!rated || (cur?.mine && !o.update)) line("platform", known.name, "same", [], w);
      else {
        put({ kind: "platform", record: { ...cur, id: known.id, mine: { ...cur?.mine, ...mine } } });
        line("platform", known.name, "update", ["Your ratings"], w);
      }
      continue;
    }
    const category = (Object.keys(PLATFORM_CATEGORIES) as PlatformCategory[]).find((c) => cat && (c === cat.toLowerCase() || keyOf(PLATFORM_CATEGORIES[c]) === keyOf(cat))) ?? (cat ? (Object.keys(PLATFORM_CATEGORIES) as PlatformCategory[]).find((c) => keyOf(PLATFORM_CATEGORIES[c]).includes(keyOf(cat))) : undefined);
    if (!category) w.push(`Put under “${PLATFORM_CATEGORIES.free}”${cat ? `, because “${cat}” is not one of the groups` : ""}.`);
    put({ kind: "platform", record: { id: `own-${newId()}`, own: { name, category: category ?? "free", type: type ?? "", note: note ?? "" }, ...(rated ? { mine } : {}) } });
    line("platform", name, "add", [PLATFORM_CATEGORIES[category ?? "free"], type], w);
  }

  // ---- people
  for (const { raw, role } of lists.person) {
    const f = new Fields(raw);
    const name = f.text("name", "fullname", "client", "person", "user");
    const roles = (f.list("roles", "role", "type") ?? []).map((x) => String(x).toLowerCase());
    const is = (re: RegExp) => (roles.some((x) => re.test(x)) ? true : undefined);
    const contact = [f.text("contact", "contacts"), f.text("email", "emailaddress"), f.text("phone", "phonenumber", "mobile", "whatsapp")].filter(Boolean).join(" · ") || undefined;
    const clientNo = f.text("clientno", "clientnumber", "number", "no");
    const active = f.yes("active");
    const note = f.text("notes", "note", "comment");
    const flags = given({ owner: role === "owner" || f.yes("owner", "isowner") || is(/owner|client/) || undefined, tasker: role === "tasker" && !roles.length ? true : f.yes("tasker") || is(/task|advis|user/) || undefined, referrer: role === "referrer" || f.yes("referrer") || is(/refer/) || undefined });
    const cur = name ? findPerson(name) : undefined;
    const pf = file("person", f, cur?.file, note);
    const w = f.done();
    if (!name) {
      if (Object.values(raw).some((v) => (Array.isArray(v) ? v.length : v !== "" && v != null))) line("person", "(no name)", "skip", [], w, "It has no name.");
      continue;
    }
    if (cur && !o.update && !made.has(cur.id)) {
      line("person", cur.name, "same", [], w);
      continue;
    }
    if (clientNo && sim.people.some((p) => p.id !== cur?.id && p.clientNo && same(p.clientNo, clientNo))) {
      line("person", name, "skip", [], w, `Client number ${clientNo} belongs to somebody else.`);
      continue;
    }
    if (!cur && !flags.owner && !flags.tasker && !flags.referrer) {
      flags.tasker = true;
      w.push("No role given, so marked as a tasker.");
    }
    const base: Person = cur ?? { id: newId(), name, owner: false, tasker: false, contact: "", pin: null, active: true, createdAt: o.now };
    const next: Person = { ...base, ...flags, ...given({ contact, clientNo, active }), ...(pf ? { file: pf } : {}) };
    put({ kind: "person", record: next });
    line("person", name, cur ? "update" : "add", [[next.owner && "Client", next.tasker && "Tasker", next.referrer && "Referrer"].filter(Boolean).join(", "), next.clientNo, next.contact], w);
  }

  // ---- accounts
  const accountOf = (f: Fields): { account?: Account; asked: string } => {
    const asked = f.text("account", "accountname") ?? "";
    return { asked, account: asked ? sim.accounts.find((a) => same(a.name, asked)) : undefined };
  };
  for (const { raw } of lists.account) {
    const f = new Fields(raw);
    const owner = f.text("owner", "client", "ownername", "clientname");
    const platform = f.text("platform", "platformname", "site");
    const pf = platform ? findPlatform(platform) : undefined;
    const name = f.text("name", "account", "accountname", "title") ?? (platform && owner ? `${pf?.name ?? platform} · ${owner}` : undefined);
    const status = f.text("status", "state");
    const st = status && (Object.keys(ACCOUNT_STATUSES) as (keyof typeof ACCOUNT_STATUSES)[]).find((k) => keyOf(k) === keyOf(status) || keyOf(ACCOUNT_STATUSES[k].label) === keyOf(status));
    const currency = f.text("currency")?.toUpperCase();
    const taskers = f.list("taskers", "tasker", "members", "advisers", "team");
    const referrer = f.text("referrer", "introducedby", "referredby");
    const wt = f.text("worktype", "type", "paytype");
    const log = f.list("history", "log");
    const patch = given({
      ownerSharePct: f.pct("Owner's share", "ownersharepercent", "ownersharepct", "ownershare", "split"),
      taxPct: f.pct("Tax", "taxpercent", "taxpct", "tax", "withholding", "withholdingpercent"),
      referrerPct: f.pct("Referrer's percentage", "referrerpercent", "referrerpct", "referralpercent"),
      openedOn: f.day("Opened", "opened", "openedon", "dateopened"),
      activatedOn: f.day("Activated", "activated", "activatedon", "dateactivated"),
      firstProjectOn: f.day("First project", "firstproject", "firstprojecton"),
      followUpOn: f.day("Follow-up", "followup", "followupon", "nextcheck"),
      hasWork: f.yes("haswork", "workavailable"),
      workNote: f.text("worknote", "currentwork", "project"),
      notes: f.text("notes", "note"),
      active: f.yes("active"),
      status: st || status,
      platformId: pf?.id,
      workType: workType(wt) ?? (wt ? undefined : pf?.type),
    });
    if (currency && /^[A-Z]{3}$/.test(currency)) (patch as Partial<Account>).currency = currency;
    else if (currency) f.warnings.push(`Currency “${currency}” is not a three-letter code such as USD or KES.`);
    if (platform && !pf) f.warnings.push(`“${platform}” is not in the list of platforms. Add it under "platforms" in the same text, or leave it: the account is added without one.`);
    const w = f.done();
    if (!name) {
      if (Object.values(raw).some((v) => (Array.isArray(v) ? v.length : v !== "" && v != null))) line("account", "(no name)", "skip", [], w, "Give it a name, or a platform and an owner.");
      continue;
    }
    const cur = sim.accounts.find((a) => same(a.name, name));
    if (cur && !o.update && !made.has(cur.id)) {
      line("account", cur.name, "same", [], w);
      continue;
    }
    const ownerId = owner ? need(owner, "owner", w) : undefined;
    const referrerId = referrer ? need(referrer, "referrer", w) : undefined;
    const members = (taskers ?? []).map((t) => need(String(t), "tasker", w));
    const base: Account = cur ?? { id: newId(), name, ownerId: null, ownerSharePct: 50, taxPct: WITHHOLDING_PCT, currency: "USD", memberIds: [], notes: "", active: true, createdAt: o.now, status: "not_activated", hasWork: false };
    const next: Account = { ...base, ...patch, ...given({ ownerId, referrerId }), memberIds: [...new Set([...base.memberIds, ...members])] };
    for (const l of log ?? []) {
      const text = (isObj(l) ? String(l.text ?? l.note ?? "") : String(l)).trim();
      const at = isObj(l) && l.date ? DateTime.fromISO(String(l.date)) : null;
      if (text && !next.log?.some((x) => x.text === text)) next.log = [...(next.log ?? []), { at: at?.isValid ? at.toMillis() : o.now, text }];
    }
    const bad = checkAccount(sim, next);
    if (bad) {
      line("account", name, "skip", [], w, bad);
      continue;
    }
    put({ kind: "account", record: next });
    const label = next.status && next.status in ACCOUNT_STATUSES ? ACCOUNT_STATUSES[next.status as keyof typeof ACCOUNT_STATUSES].label : next.status;
    line("account", name, cur ? "update" : "add", [owner, label, `${next.ownerSharePct}% to the owner`, `${next.taxPct}% tax`, next.currency, members.length > 0 && `${members.length} tasker${members.length === 1 ? "" : "s"}`], w);
  }

  // ---- projects
  for (const { raw } of lists.project) {
    const f = new Fields(raw);
    const name = f.text("name", "project", "title");
    const { account, asked } = accountOf(f);
    const status = f.text("status", "state");
    const notes = f.text("notes", "note", "description");
    const cur = name && account ? sim.projects.find((p) => p.accountId === account.id && same(p.name, name)) : undefined;
    const pf = file("project", f, cur?.file, f.text("privatenotes", "privatenote"));
    const w = f.done();
    if (!name && !asked) continue;
    if (!name || !account) {
      line("project", name ?? "(no name)", "skip", [], w, !name ? "It has no name." : asked ? `There is no account called “${asked}”.` : "Say which account it is in.");
      continue;
    }
    if (cur && !o.update && !made.has(cur.id)) {
      line("project", cur.name, "same", [account.name], w);
      continue;
    }
    const base: Project = cur ?? { id: newId(), accountId: account.id, name, status: "active", notes: "", createdAt: o.now };
    const next: Project = { ...base, ...given({ notes, status: status ? (/done|finish|complete/i.test(status) ? ("done" as const) : /pause|hold/i.test(status) ? ("paused" as const) : ("active" as const)) : undefined }), ...(pf ? { file: pf } : {}) };
    const bad = checkProject(sim, next);
    if (bad) line("project", name, "skip", [], w, bad);
    else {
      put({ kind: "project", record: next });
      line("project", name, cur ? "update" : "add", [account.name, next.status], w);
    }
  }

  // ---- tasks
  for (const { raw } of lists.job) {
    const f = new Fields(raw);
    const title = f.text("title", "task", "name");
    const projectName = f.text("project", "projectname");
    const { account, asked } = accountOf(f);
    const who = f.text("tasker", "assignee", "assignedto", "adviser", "person");
    const status = f.text("status", "state");
    const rateType = f.text("ratetype", "paytype");
    const due = f.day("Due", "due", "duedate", "deadline");
    const approved = f.day("Approved", "approved", "approvedon");
    const hours = f.text("hours", "hoursworked");
    const patch = given({ notes: f.text("notes", "note", "description"), rate: f.cents("Rate", "rate", "pay", "amount"), revenue: f.cents("Revenue", "revenue", "earns", "income"), hours: hours == null ? undefined : Math.max(0, Number(hours) || 0) });
    const w = f.done();
    if (!title && !projectName) continue;
    const found = projectName ? sim.projects.filter((p) => same(p.name, projectName) && (!account || p.accountId === account.id)) : [];
    const why = !title ? "It has no title." : !projectName ? "Say which project it is in." : asked && !account ? `There is no account called “${asked}”.` : !found.length ? `There is no project called “${projectName}”.` : found.length > 1 ? `More than one account has a project called “${projectName}”. Add "account".` : null;
    if (why || !title) {
      line("job", title ?? "(no title)", "skip", [], w, why ?? "");
      continue;
    }
    const project = found[0];
    const existing = sim.jobs.find((j) => j.projectId === project.id && same(j.title, title) && (!who || !j.assigneeId || findPerson(who)?.id === j.assigneeId));
    if (existing && !o.update) {
      line("job", title, "same", [project.name], w);
      continue;
    }
    const assigneeId = who ? need(who, "tasker", w) : undefined;
    const acc = sim.accounts.find((a) => a.id === project.accountId)!;
    if (assigneeId && !acc.memberIds.includes(assigneeId)) {
      put({ kind: "account", record: { ...acc, memberIds: [...acc.memberIds, assigneeId] } });
      w.push(`${who} is now also assigned to “${acc.name}”.`);
    }
    const st = status ? (STATUS.find(([re]) => re.test(status.toLowerCase()))?.[1] ?? "assigned") : undefined;
    const base: Job = existing ?? { id: newId(), projectId: project.id, assigneeId: null, title, notes: "", rateType: "fixed", rate: 0, hours: 0, revenue: 0, status: "assigned", dueAt: null, createdAt: o.now, approvedAt: null };
    const next: Job = { ...base, ...patch, ...given({ assigneeId, status: st, rateType: rateType ? (/hour/i.test(rateType) ? ("hourly" as const) : ("fixed" as const)) : undefined, dueAt: due ? DateTime.fromISO(due).set({ hour: 17 }).toMillis() : undefined }) };
    next.approvedAt = next.status === "approved" || next.status === "paid" ? (approved ? DateTime.fromISO(approved).set({ hour: 12 }).toMillis() : (base.approvedAt ?? o.now)) : null;
    const bad = checkJob(sim, next);
    if (bad) line("job", title, "skip", [], w, bad);
    else {
      put({ kind: "job", record: next });
      line("job", title, existing ? "update" : "add", [project.name, who, next.status.replace("_", " ")], w);
    }
  }

  // ---- ledger
  for (const { raw } of lists.entry) {
    const f = new Fields(raw);
    const { account, asked } = accountOf(f);
    const what = f.text("kind", "type", "what");
    const kind = what ? KINDS.find(([re]) => re.test(what.toLowerCase()))?.[1] : undefined;
    const amount = f.cents("Amount", "amount", "sum", "value");
    const who = f.text("person", "who", "paidto", "tasker", "name");
    const task = f.text("task", "job");
    const note = f.text("note", "notes", "description") ?? "";
    const day = f.day("Date", "date", "on", "day");
    const w = f.done();
    if (!asked && amount == null) continue;
    const label = `${what ?? "Entry"}${account ? ` · ${account.name}` : ""}`;
    const paysSomeone = kind === "tasker_pay" || kind === "owner_payout" || kind === "referrer_pay";
    const why = !account ? (asked ? `There is no account called “${asked}”.` : "Say which account it belongs to.") : !kind ? "\"kind\" is one of: income, expense, tasker pay, owner payout, tax, referrer pay." : !amount ? "It needs an amount above zero." : paysSomeone && !who ? "Say who was paid." : null;
    if (why || !account || !kind || !amount) {
      line("entry", label, "skip", [], w, why ?? "");
      continue;
    }
    const personId = who ? need(who, kind === "owner_payout" ? "owner" : kind === "referrer_pay" ? "referrer" : "tasker", w) : null;
    const at = day ? DateTime.fromISO(day).set({ hour: 12 }).toMillis() : o.now;
    const on = (ms: number) => DateTime.fromMillis(ms).toISODate();
    const detail = [`${(amount / 100).toLocaleString("en", { minimumFractionDigits: 2 })} ${account.currency}`, who, on(at)!, note];
    if (books.entries.some((e) => e.accountId === account.id && e.kind === kind && e.amount === amount && e.personId === personId && e.note === note && on(e.at) === on(at))) {
      line("entry", label, "same", detail, w);
      continue;
    }
    const jobId = task ? (sim.jobs.find((j) => same(j.title, task) && sim.projects.some((p) => p.id === j.projectId && p.accountId === account.id))?.id ?? null) : null;
    if (task && !jobId) w.push(`No task called “${task}” on this account, so it is not linked to one.`);
    put({ kind: "entry", record: { id: newId(), accountId: account.id, kind, amount, personId, jobId, note, at } });
    line("entry", label, "add", detail, w);
  }

  out.records = ORDER.flatMap((k) => [...changed.values()].filter((r) => r.kind === k));
  out.lines.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  if (out.lines.some((l) => l.kind === "person" && l.action === "add" && /Tasker/.test(l.detail))) out.notes.push("Taskers come without a PIN. Give one under People to anyone who should sign in.");
  return out;
}

/* ── what the user copies ── */

const DAY = "YYYY-MM-DD";
/** The empty form. Lists and fields that are not needed can be deleted. */
export function booksForm(): string {
  return JSON.stringify(
    {
      platforms: [{ name: "", category: "", work_type: "1099", note: "", ratings: { payment: 0, tasks: 0, reputation: 0 } }],
      clients: [{ name: "", client_number: "", contact: "", notes: "" }],
      people: [{ name: "", roles: ["tasker"], contact: "", notes: "" }],
      accounts: [{ name: "", owner: "", platform: "", work_type: "1099", status: "", owner_share_percent: 50, tax_percent: 15, currency: "USD", taskers: [""], referrer: "", referrer_percent: 0, opened: DAY, activated: DAY, first_project: DAY, follow_up: DAY, has_work: false, notes: "" }],
      projects: [{ name: "", account: "", status: "active", notes: "" }],
      tasks: [{ title: "", project: "", account: "", tasker: "", rate_type: "fixed", rate: 0, hours: 0, revenue: 0, status: "assigned", due: DAY, notes: "" }],
      ledger: [{ account: "", kind: "income", amount: 0, person: "", date: DAY, note: "" }],
    },
    null,
    2,
  );
}

/** The form with its rules, to hand to an AI together with the raw notes. */
export function booksRequest(): string {
  return `Turn my notes below into one JSON object in this form. Answer with only the JSON:

${booksForm()}

Rules:
- Leave out every list and field you have no information for. Do not guess names, amounts or dates.
- Everything refers to the rest by name: an account's "owner" is a client's name, a project's "account" is an account's name, a task's "project" is a project's name.
- An account without a "name" is called "Platform · Owner".
- "roles" is one or more of: client, tasker, referrer.
- "status" of an account is one of: ${Object.values(ACCOUNT_STATUSES).map((s) => s.label).join(", ")}; or a few words of my own.
- "status" of a project is: active, paused or done. Of a task: assigned, in progress, submitted, approved or paid.
- "work_type" is 1099, W2 or either. "rate_type" is fixed or hourly.
- "kind" in the ledger is one of: income, expense, tasker pay, owner payout, tax, referrer pay.
- "category" of a platform is one of: ${Object.values(PLATFORM_CATEGORIES).join(", ")}. "ratings" are 1 to 5.
- Amounts are plain numbers such as 1250.50. Dates look like 2027-01-31.
- Never include passwords, PINs, keys, ID numbers or card numbers.

My notes:
`;
}

