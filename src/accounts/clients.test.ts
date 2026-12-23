import { describe, expect, it } from "vitest";
import { memoryRecords } from "./backend";
import { accountSummary } from "./finance";
import { PLATFORMS, PLATFORM_CATEGORIES, platformById } from "./platforms";
import { visibleTo } from "./rules";
import { createAccountsStore } from "./store";

async function setup() {
  let seq = 0;
  let t = 1000;
  const store = createAccountsStore(memoryRecords(new Map<string, string>() as never), () => (t += 10), () => `id${++seq}`);
  await store.getState().load();
  const s = () => store.getState();
  await s().setAdminPasscode("2468");
  return s;
}

describe("the platform catalogue", () => {
  it("has at least 200 platforms, each once, in a known category with a type", () => {
    expect(PLATFORMS.length).toBeGreaterThanOrEqual(200);
    expect(new Set(PLATFORMS.map((p) => p.id)).size).toBe(PLATFORMS.length);
    expect(new Set(PLATFORMS.map((p) => p.name.toLowerCase())).size).toBe(PLATFORMS.length);
    for (const p of PLATFORMS) {
      expect(p.category in PLATFORM_CATEGORIES).toBe(true);
      expect(["1099", "W2", "either", ""]).toContain(p.type);
      expect(p.note.length).toBeGreaterThan(10);
    }
    expect(PLATFORMS.some((p) => p.type === "W2")).toBe(true);
    expect(platformById("outlier")?.name).toBe("Outlier");
  });
});

describe("clients and their accounts", () => {
  it("opens one account per chosen platform, not activated, with 15% withholding, and never twice", async () => {
    const s = await setup();
    expect(await s().savePerson({ name: "Amina", owner: true, tasker: false, clientNo: "C-001" })).toBeNull();
    const amina = s().books.people[0];
    expect(await s().addPlatformAccounts(amina.id, ["outlier", "handshake-ai", "nope"])).toBe(2);
    expect(await s().addPlatformAccounts(amina.id, ["outlier", "prolific"])).toBe(1);
    const list = s().books.accounts;
    expect(list.map((a) => a.name)).toEqual(["Outlier · Amina", "Handshake AI · Amina", "Prolific · Amina"]);
    expect(list.every((a) => a.taxPct === 15 && a.status === "not_activated" && a.ownerId === amina.id && a.workType === "1099")).toBe(true);
    // client numbers are unique
    expect(await s().savePerson({ name: "Brian", owner: true, tasker: false, clientNo: "c-001" })).toMatch(/client number/);
  });

  it("works out the tax held and the referrer's share, and keeps both from taskers", async () => {
    const s = await setup();
    await s().savePerson({ name: "Amina", owner: true, tasker: false });
    await s().savePerson({ name: "Ref", owner: false, tasker: false, referrer: true });
    await s().savePerson({ name: "Tom", owner: false, tasker: true }, "1357");
    const [amina, ref, tom] = s().books.people;
    expect(await s().saveAccount({ name: "Outlier · Amina", ownerId: amina.id, taxPct: 15, ownerSharePct: 50, referrerId: tom.id, referrerPct: 10 })).toMatch(/marked as referrers/);
    expect(await s().saveAccount({ name: "Outlier · Amina", ownerId: amina.id, taxPct: 15, ownerSharePct: 50, referrerId: ref.id, referrerPct: 10, status: "working", hasWork: true })).toBeNull();
    const a = s().books.accounts[0];
    await s().setMember(a.id, tom.id, true);
    await s().addEntry({ accountId: a.id, kind: "income", amount: 100_000, personId: null, jobId: null, note: "week 1" });
    await s().addEntry({ accountId: a.id, kind: "expense", amount: 5_000, personId: null, jobId: null, note: "internet" });
    await s().addEntry({ accountId: a.id, kind: "tax", amount: 6_000, personId: null, jobId: null, note: "" });
    expect(await s().addEntry({ accountId: a.id, kind: "referrer_pay", amount: 1_000, personId: null, jobId: null, note: "" })).toMatch(/who was paid/);
    await s().addEntry({ accountId: a.id, kind: "referrer_pay", amount: 1_000, personId: ref.id, jobId: null, note: "" });
    const sum = accountSummary(s().books, s().books.accounts[0]);
    expect(sum.tax).toBe(15_000); // 15% of 1,000.00
    expect([sum.taxPaid, sum.taxDue]).toEqual([6_000, 9_000]); // 90.00 still held
    expect(sum.referrerShare).toBe(8_500); // 10% of (1,000 − 150)
    expect(sum.referrerDue).toBe(7_500);
    expect(sum.profit).toBe(100_000 - 15_000 - 5_000 - 8_500);
    expect(sum.ownerShare).toBe(35_750);
    // history notes
    expect(await s().addLog(a.id, " got first project ")).toBeNull();
    expect(s().books.accounts[0].log?.[0].text).toBe("got first project");
    // the tasker's view shows no referrer, owner, history or money
    const seen = visibleTo(s().books, { role: "tasker", personId: tom.id });
    expect(seen.accounts[0]).toMatchObject({ referrerId: null, referrerPct: 0, ownerId: null, taxPct: 0, log: [] });
    expect(seen.entries).toEqual([]);
    expect(seen.people.map((p) => p.name)).toEqual(["Tom"]);
    // a referrer on an account cannot be removed
    expect(await s().remove("person", ref.id)).toMatch(/referrer|ledger/);
  });
});
