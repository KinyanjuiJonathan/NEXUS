import { describe, expect, it } from "vitest";
import { RELEASE_CHECKS, checksFor, decideUpdate, problemReport, readyToPublish, schemaOf } from "./releaseControl";

const latest = (version: string, notes = "") => ({ version, notes });
const base = { preview: false, schema: 6, status: null };

describe("what each copy does about the latest release", () => {
  it("installs a newer full release", () => {
    expect(decideUpdate({ ...base, current: "1.1.47", latest: latest("v1.1.51") })).toEqual({ kind: "update", to: "v1.1.51" });
  });

  it("does nothing when up to date, or with nothing published", () => {
    expect(decideUpdate({ ...base, current: "1.1.51", latest: latest("v1.1.51") })).toEqual({ kind: "none" });
    expect(decideUpdate({ ...base, current: "1.1.51", latest: null })).toEqual({ kind: "none" });
  });

  it("goes back when its own version was withdrawn", () => {
    const status = { found: true, withdrawn: true, prerelease: true };
    expect(decideUpdate({ ...base, current: "1.1.52", latest: latest("v1.1.47"), status })).toEqual({ kind: "rollback", to: "v1.1.47" });
  });

  it("stays on a test build that was not withdrawn (the admin trying one)", () => {
    const status = { found: true, withdrawn: false, prerelease: true };
    expect(decideUpdate({ ...base, current: "1.1.52", latest: latest("v1.1.47"), status })).toEqual({ kind: "none" });
    expect(decideUpdate({ ...base, current: "1.1.52", latest: latest("v1.1.47") })).toEqual({ kind: "none" });
  });

  it("never goes back to a version that cannot open its data", () => {
    const status = { found: true, withdrawn: true, prerelease: true };
    const older = decideUpdate({ ...base, schema: 7, current: "1.2.0", latest: latest("v1.1.47"), status });
    expect(older.kind).toBe("blocked");
    const unknown = decideUpdate({ ...base, current: "1.1.60", latest: latest("v1.1.55"), status });
    expect(unknown.kind).toBe("blocked");
  });

  it("NEXUS Preview never updates or rolls itself back", () => {
    expect(decideUpdate({ ...base, preview: true, current: "1.1.47", latest: latest("v1.1.51") })).toEqual({ kind: "none" });
  });
});

describe("data formats", () => {
  it("reads the marker, or knows the releases before markers", () => {
    expect(schemaOf("v1.1.51", "notes\n<!-- nexus-schema: 6 -->")).toBe(6);
    expect(schemaOf("v1.2.0", "<!-- nexus-schema: 7 -->")).toBe(7);
    expect(schemaOf("v1.1.47", "")).toBe(6);
    expect(schemaOf("v1.1.29", "")).toBeNull();
    expect(schemaOf("v1.1.51", "")).toBeNull();
    expect(schemaOf("nightly", "")).toBeNull();
  });
});

describe("the checklist of a test build", () => {
  const checks = checksFor("v1.1.51");

  it("has checks for this version, with unique ids", () => {
    expect(checks.length).toBeGreaterThan(0);
    for (const list of Object.values(RELEASE_CHECKS)) expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
    expect(checksFor("9.9.9")).toEqual([]);
  });

  it("is ready to publish only when every check works", () => {
    const all = Object.fromEntries(checks.map((c) => [c.id, { mark: "works" as const }]));
    expect(readyToPublish(checks, all)).toBe(true);
    expect(readyToPublish(checks, { ...all, [checks[0].id]: undefined })).toBe(false);
    expect(readyToPublish(checks, { ...all, [checks[1].id]: { mark: "problem" } })).toBe(false);
  });

  it("writes a report of the problems, with what did work", () => {
    expect(problemReport(checks, {})).toBeNull();
    const r = problemReport(checks, { [checks[0].id]: { mark: "works" }, [checks[1].id]: { mark: "problem", note: "Run all stopped at Python" } });
    expect(r?.title).toBe(`Problem with ${checks[1].title.toLowerCase()}`);
    expect(r?.body).toContain(`**${checks[1].title}**: Run all stopped at Python`);
    expect(r?.body).toContain(`Working: ${checks[0].title}.`);
  });
});
