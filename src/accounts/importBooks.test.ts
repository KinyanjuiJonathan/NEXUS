import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { memoryRecords } from "./backend";
import { accountSummary } from "./finance";
import { booksForm, booksRequest, readBooks } from "./importBooks";
import { createAccountsStore } from "./store";

const NOW = 1_800_000_000_000;
async function setup() {
  let seq = 0;
  const kv = new Map<string, string>() as never;
  const store = createAccountsStore(memoryRecords(kv), () => NOW, () => `id${++seq}`);
  const s = () => store.getState();
  await s().load();
  await s().setAdminPasscode("2468");
  const id = () => `n${++seq}`;
  const read = (x: unknown, update = false) => readBooks(typeof x === "string" ? x : JSON.stringify(x), s().books, { now: NOW, update, id });
  const add = async (x: unknown, update = false) => {
    const r = read(x, update);
    expect(r.error).toBeNull();
    expect(await s().importRecords(r.records)).toBeNull();
    await s().load(); // what is stored, not only what is on screen
    return r;
  };
  return { s, read, add };
}

const ALL = {
  platforms: [{ name: "Local Data Co", category: "AI training", work_type: "1099", ratings: { payment: 4 } }, { name: "Outlier", ratings: { payment: 5, tasks: 3 } }],
  clients: [{ name: "Amina", client_number: "C-001", email: "amina@example.com", phone: "0700 000 000", notes: "Prefers WhatsApp" }],
  people: [{ name: "Tom", roles: ["tasker"] }, { name: "Rita", roles: "referrer" }],
  accounts: [{ platform: "outlier", owner: "Amina", status: "Work in progress", owner_share_percent: "60%", tax_percent: 15, taskers: ["Tom"], referrer: "Rita", referrer_percent: 5, opened: "2026-11-02", has_work: true, history: ["Passed the assessment"] }],
  projects: [{ name: "Math reviews", account: "Outlier · Amina" }],
  tasks: [{ title: "Batch 1", project: "Math reviews", tasker: "Tom", rate_type: "hourly", rate: 8, hours: 10, revenue: "$1,250.50", status: "approved", due: "2026-12-20" }],
  ledger: [{ account: "Outlier · Amina", kind: "tasker pay", amount: 80, person: "Tom", date: "2026-12-22" }, { account: "Outlier · Amina", kind: "income", amount: "100", date: "2026-12-23" }],
};

describe("Accounts from JSON", () => {
  it("fills in everything, linked by name", async () => {
    const { s, add } = await setup();
    const r = await add(ALL);
    expect(r.lines.filter((l) => l.action === "skip")).toEqual([]);
    const b = s().books;
    expect(b.people.map((p) => [p.name, p.owner, p.tasker, !!p.referrer])).toEqual([["Amina", true, false, false], ["Tom", false, true, false], ["Rita", false, false, true]]);
    expect(b.people[0]).toMatchObject({ clientNo: "C-001", contact: "amina@example.com · 0700 000 000" });
    expect(b.people[0].file!.notes[0].text).toBe("Prefers WhatsApp");
    const a = b.accounts[0];
    expect(a).toMatchObject({ name: "Outlier · Amina", platformId: "outlier", ownerId: b.people[0].id, memberIds: [b.people[1].id], referrerId: b.people[2].id, ownerSharePct: 60, status: "in_progress", openedOn: "2026-11-02", hasWork: true, workType: "1099" });
    expect(b.jobs[0]).toMatchObject({ projectId: b.projects[0].id, rate: 800, hours: 10, revenue: 125_050, status: "approved", assigneeId: b.people[1].id });
    expect(b.entries.map((e) => [e.kind, e.amount, DateTime.fromMillis(e.at).toISODate()])).toEqual([["tasker_pay", 8000, "2026-12-22"], ["income", 10_000, "2026-12-23"]]);
    expect(b.platforms.find((p) => p.own)).toMatchObject({ own: { name: "Local Data Co", category: "ai", type: "1099" }, mine: { payment: 4 } });
    expect(b.platforms.find((p) => p.id === "outlier")?.mine).toEqual({ payment: 5, tasks: 3 });
    expect(accountSummary(b, a).revenue).toBe(135_050);
  });

  it("the same text again changes nothing; with “also change” it updates", async () => {
    const { s, read, add } = await setup();
    await add(ALL);
    const again = read(ALL);
    expect(again.records).toEqual([]);
    expect(new Set(again.lines.map((l) => l.action))).toEqual(new Set(["same"]));
    const id = s().books.accounts[0].id;
    await add({ accounts: [{ name: "outlier · amina", status: "Suspended", tax_percent: 20 }] }, true);
    expect(s().books.accounts).toHaveLength(1);
    expect(s().books.accounts[0]).toMatchObject({ id, status: "suspended", taxPct: 20, ownerSharePct: 60, name: "Outlier · Amina" });
  });

  it("adds people that others name, and says so", async () => {
    const { s, add } = await setup();
    const r = await add({ accounts: [{ name: "Shop", owner: "Brian", taskers: "Tom, Jane" }], tasks: [] });
    expect(s().books.people.map((p) => p.name)).toEqual(["Brian", "Tom", "Jane"]);
    expect(r.lines.filter((l) => l.kind === "person").every((l) => /another entry names them/.test(l.detail))).toBe(true);
    expect(s().books.accounts[0].taxPct).toBe(15);
  });

  it("leaves out what does not fit, with the reason, and keeps the rest", async () => {
    const { read } = await setup();
    const r = read({
      accounts: [{ name: "A", owner: "Amina", tax_percent: 150, opened: "03/04/2027", platform: "Nowhere" }],
      projects: [{ name: "P", account: "B" }],
      tasks: [{ title: "T", project: "Q" }],
      ledger: [{ account: "A", kind: "gift", amount: 5 }, { account: "A", kind: "tasker pay", amount: 5 }, { account: "A", kind: "income", amount: -5 }],
      documents: [{ name: "cv.pdf" }],
    });
    const why = r.lines.filter((l) => l.action === "skip").map((l) => l.why);
    expect(why).toHaveLength(5);
    expect(why.join(" ")).toMatch(/no account called “B”.*no project called “Q”/);
    const a = r.lines.find((l) => l.kind === "account")!;
    expect(a.action).toBe("add");
    expect(a.warnings.join(" ")).toMatch(/150.*2027-01-31.*Nowhere/s);
    expect(r.notes.join(" ")).toMatch(/Documents cannot/);
  });

  it("never keeps passwords, keys or ID numbers", async () => {
    const { s, add } = await setup();
    const r = await add({ clients: [{ name: "Amina", password: "hunter2", SSN: "000-00-0000", "PIN": "4321", api_key: "k-999" }], accounts: [{ name: "A", owner: "Amina", login: "amina", recovery_code: "zz-11" }] });
    expect(JSON.stringify(s().books)).not.toMatch(/hunter2|000-00|4321|k-999|zz-11/);
    expect(r.lines.find((l) => l.label === "Amina")!.warnings[0]).toMatch(/not kept in Accounts/);
    expect(s().books.people[0].pin).toBeNull();
  });

  it("the empty form adds nothing, an AI's answer may have words around it, and broken text is explained", async () => {
    const { s, read } = await setup();
    expect(read(booksForm()).lines).toEqual([]);
    expect(read("Here you go:\n```json\n{\"clients\":[\"Amina\"]}\n```").lines[0]).toMatchObject({ label: "Amina", action: "add", detail: "Client" });
    expect(read("{ \"clients\": [ ").error).toMatch(/not complete JSON/);
    expect(read("[1]").error).toMatch(/Start with the form/);
    expect(booksRequest()).toContain("Never include passwords");
    s().signOut();
    expect(await s().importRecords([])).toMatch(/Only the manager/);
  });
});
