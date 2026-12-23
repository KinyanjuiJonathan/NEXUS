import { describe, expect, it } from "vitest";
import { memoryRecords } from "./backend";
import { EVIDENCE } from "./evidence";
import { PLATFORMS, allPlatforms, myScore } from "./platforms";
import { visibleTo } from "./rules";
import { createAccountsStore } from "./store";

async function setup() {
  let seq = 0;
  const records = memoryRecords(new Map<string, string>() as never);
  const stored = new Map<string, string>();
  const files = {
    add: async (id: string, path: string) => {
      if (path.includes("missing")) throw new Error("That file could not be read.");
      stored.set(id, path);
      return { name: path.split("\\").pop()!, size: 10 };
    },
    remove: async (id: string) => void stored.delete(id),
  };
  const store = createAccountsStore(records, () => 1000, () => `id${++seq}`, files);
  const s = () => store.getState();
  await s().load();
  await s().setAdminPasscode("2468");
  await s().savePerson({ name: "Amina", owner: true, tasker: false });
  await s().savePerson({ name: "Tom", tasker: true }, "1357");
  return { s, stored, records, amina: s().books.people[0], tom: s().books.people[1] };
}

describe("documents", () => {
  it("are stored per client, listed, removed, and hidden from taskers", async () => {
    const { s, stored, records, amina, tom } = await setup();
    expect(await s().addDocuments("person", amina.id, ["C:\\a\\CV.pdf", "C:\\a\\missing.docx"], "cv")).toMatch(/missing\.docx/);
    expect(s().books.documents.map((d) => [d.name, d.category])).toEqual([["CV.pdf", "cv"]]);
    expect(await s().linkFolder("person", amina.id, "D:\\work\\shop\\", "code")).toBeNull();
    expect(await s().linkFolder("person", amina.id, "D:\\work\\shop\\", "code")).toMatch(/already linked/);
    expect(s().books.documents[1].name).toBe("shop");
    expect(await s().remove("person", amina.id)).toMatch(/has documents/);
    expect(visibleTo(s().books, { role: "tasker", personId: tom.id })).toMatchObject({ documents: [], platforms: [] });
    for (const d of [...s().books.documents]) expect(await s().removeDocument(d.id)).toBeNull();
    expect(stored.size).toBe(0);
    expect(await records.list("document")).toEqual([]);
    expect(await s().remove("person", amina.id)).toBeNull();
    s().signOut();
    expect(await s().addDocuments("person", tom.id, ["C:\\x.pdf"], "cv")).toMatch(/Only the manager/);
  });
});

describe("platforms of my own", () => {
  it("can be added, used, rated and removed", async () => {
    const { s, amina } = await setup();
    const own = { name: "Zebra Labs", category: "ai", type: "1099" as const, note: "" };
    expect(await s().saveOwnPlatform({ ...own, name: "outlier" })).toMatch(/already in the list/);
    expect(await s().saveOwnPlatform(own)).toBeNull();
    const id = s().books.platforms[0].id;
    expect(allPlatforms(s().books.platforms)).toHaveLength(PLATFORMS.length + 1);
    expect(await s().addPlatformAccounts(amina.id, [id, "sovrano"])).toBe(2);
    expect(await s().removeOwnPlatform(id)).toMatch(/An account is on/);
    expect(await s().ratePlatform(id, { payment: 5, tasks: 4 })).toBeNull();
    expect(await s().ratePlatform("outlier", { payment: 2 })).toBeNull();
    expect(await s().ratePlatform("outlier", { payment: 9 })).toMatch(/1 to 5/);
    expect(await s().saveOwnPlatform({ ...own, id, note: "changed" })).toBeNull();
    expect(myScore(s().books.platforms.find((p) => p.id === id))).toBe(4.5); // editing keeps the rating
    expect(await s().saveOwnPlatform({ ...own, id: "outlier", name: "Mine now" })).toMatch(/Only platforms you added/);
  });
});

describe("the evidence", () => {
  it("belongs to listed platforms and is in range", () => {
    const ids = new Set(PLATFORMS.map((p) => p.id));
    for (const [id, e] of Object.entries(EVIDENCE)) {
      expect(ids.has(id)).toBe(true);
      if (e.reviews) {
        expect(e.reviews.score).toBeGreaterThanOrEqual(1);
        expect(e.reviews.score).toBeLessThanOrEqual(5);
      }
    }
  });
});
