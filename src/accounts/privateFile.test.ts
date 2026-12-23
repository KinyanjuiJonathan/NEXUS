import { describe, expect, it } from "vitest";
import { memoryRecords } from "./backend";
import { overall } from "./privateFile";
import { visibleTo } from "./rules";
import { createAccountsStore } from "./store";

describe("the manager's private file", () => {
  it("is kept per person and project, checked, stored, and never reaches a tasker", async () => {
    let seq = 0;
    const records = memoryRecords(new Map<string, string>() as never);
    const make = () => createAccountsStore(records, () => 1000, () => `id${++seq}`);
    const store = make();
    const s = () => store.getState();
    await s().load();
    await s().setAdminPasscode("2468");
    await s().savePerson({ name: "Amina", owner: true, tasker: false });
    await s().savePerson({ name: "Tom", tasker: true }, "1357");
    const [amina, tom] = s().books.people;
    await s().saveAccount({ name: "Fiverr", ownerId: amina.id });
    await s().saveAccount({ name: "Upwork", ownerId: amina.id });
    const [acc, other] = s().books.accounts;
    await s().setMember(acc.id, tom.id, true);
    await s().saveProject({ name: "Site", accountId: acc.id });
    const project = s().books.projects[0];

    expect(overall(tom.file)).toBeNull();
    expect(await s().updateFile("person", tom.id, (f) => ({ ...f, ratings: { quality: 5, reliability: 4 }, reviews: [{ id: "r", at: 1, stars: 4, text: "SECRET-review" }] }))).toBeNull();
    expect(await s().updateFile("person", tom.id, (f) => ({ ...f, notes: [...f.notes, { id: "n", at: 1, text: "SECRET-note" }] }))).toBeNull();
    expect(await s().updateFile("project", project.id, (f) => ({ ...f, ratings: { pay: 3 }, notes: [{ id: "n", at: 1, text: "SECRET-project" }] }))).toBeNull();
    expect(overall(s().books.people[1].file)).toBe(4.5);

    // refused, and nothing changes
    expect(await s().updateFile("person", tom.id, (f) => ({ ...f, ratings: { quality: 6 } }))).toMatch(/1 to 5/);
    expect(await s().updateFile("person", tom.id, (f) => ({ ...f, reviews: [{ id: "x", at: 1, stars: 0, text: "hm" }] }))).toMatch(/stars/);
    expect(await s().updateFile("person", tom.id, (f) => ({ ...f, links: [{ id: "x", label: "x", url: "javascript:alert(1)" }] }))).toMatch(/https/);
    expect(overall(s().books.people[1].file)).toBe(4.5);

    // editing the person keeps the file, and a copied project starts without one
    await s().savePerson({ ...s().books.people[1], contact: "0700" });
    expect(s().books.people[1].file?.notes).toHaveLength(1);
    await s().copyProject(project.id, other.id);
    expect(s().books.projects[1].file).toBeUndefined();

    expect(JSON.stringify(visibleTo(s().books, { role: "tasker", personId: tom.id }))).not.toContain("SECRET");
    s().signOut();
    await s().signInTasker(tom.id, "1357");
    expect(await s().updateFile("person", tom.id, (f) => ({ ...f, ratings: {} }))).toMatch(/Only the manager/);

    const again = make();
    await again.getState().load();
    expect(again.getState().books.people.find((p) => p.name === "Tom")?.file?.reviews[0].text).toBe("SECRET-review");
  });
});
