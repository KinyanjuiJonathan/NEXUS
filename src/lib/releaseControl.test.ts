import { describe, expect, it } from "vitest";
import { RELEASE_CHECKS, checksFor, decideUpdate, problemReport, readyToPublish, schemaOf, DEFAULT_RELEASE_LIMIT, normalizeReleaseLimit, releaseGate } from "./releaseControl";
import { bundleChecks, bundleOf, fallbacks, upTo } from "./releaseControl";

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

describe("bundles", () => {
  const r = (tag: string, p: Partial<import("./platform").ReleaseRow> = {}) =>
    ({ tag, name: `NEXUS ${tag}`, notes: "", publishedAt: "", url: "", prerelease: true, withdrawn: false, approved: false, latest: false, schema: 6, previewUrl: "", previewSha256: "", ...p }) as import("./platform").ReleaseRow;
  it("collects the test builds after the latest full release, oldest first", () => {
    const b = bundleOf([r("v1.1.56", { approved: true }), r("v1.1.55", { prerelease: false, latest: true }), r("v1.1.54"), r("v1.1.57"), r("v1.1.58", { withdrawn: true })]);
    expect(b.latest?.tag).toBe("v1.1.55");
    expect(b.builds.map((x) => x.tag)).toEqual(["v1.1.56", "v1.1.57"]);
    expect(b.newest?.tag).toBe("v1.1.57");
    expect([b.approved, b.target?.tag, b.included.map((x) => x.tag)]).toEqual([1, "v1.1.56", ["v1.1.56"]]); // 1.1.57 keeps waiting
    expect(bundleOf([r("v1.1.56", { approved: true }), r("v1.1.57", { approved: true }), r("v1.1.55", { prerelease: false, latest: true })]).target?.tag).toBe("v1.1.57");
    expect(bundleOf([r("v1.1.55", { prerelease: false, latest: true })]).target).toBeNull();
  });
  it("goes back to the newest version that passed and was not withdrawn", () => {
    const rows = [r("v1.1.62"), r("v1.1.61", { prerelease: false, latest: true }), r("v1.1.60", { approved: true }), r("v1.1.59"), r("v1.1.58", { withdrawn: true }), r("v1.1.57", { prerelease: false })];
    expect(fallbacks(rows).map((x) => x.tag)).toEqual(["v1.1.60", "v1.1.57"]);
    expect(upTo(bundleOf(rows).builds, rows[0]).map((x) => x.tag)).toEqual(["v1.1.62"]);
  });
  it("the preview's checklist covers every version after the latest release, up to its own", () => {
    expect(bundleChecks("1.1.55", "v1.1.52").map((g) => g.version)).toEqual(["1.1.53", "1.1.54", "1.1.55"]);
    expect(bundleChecks("1.1.55", "v1.1.55").map((g) => g.version)).toEqual(["1.1.55"]);
  });
});

describe("the limit on how often updates go out", () => {
  const D = 86_400_000;
  const now = Date.parse("2026-12-30T09:00:00Z");
  const r = (tag: string, x: { built?: number; released?: number; pre?: boolean; withdrawn?: boolean } = {}) =>
    ({ tag, name: tag, notes: `Notes${x.released != null ? `\n<!-- nexus-released: ${now - x.released * D} -->` : ""}`, publishedAt: new Date(now - (x.built ?? 0) * D).toISOString(), url: "", prerelease: !!x.pre, withdrawn: !!x.withdrawn, approved: false, latest: false, schema: 6, previewUrl: "", previewSha256: "" });
  const limit = { enabled: true, max: 1, days: 7 };

  it("waits the whole period after the last release, counted from when it went out", () => {
    // built 9 days ago, released 2 days ago
    const g = releaseGate([r("v1.1.9", { built: 0, pre: true }), r("v1.1.8", { built: 9, released: 2 })], limit, now);
    expect(g).toMatchObject({ open: false, nextAt: now + 5 * D });
    expect(releaseGate([r("v1.1.8", { built: 9, released: 7 })], limit, now).open).toBe(true);
    // before 1.1.71 only the day it was built is known
    expect(releaseGate([r("v1.1.8", { built: 3 })], limit, now).nextAt).toBe(now + 4 * D);
  });
  it("allows as many as were set, and opens when the oldest that counts drops out", () => {
    const rows = [r("v1.1.9", { released: 1 }), r("v1.1.8", { released: 3 }), r("v1.1.7", { released: 5 })];
    expect(releaseGate(rows, { ...limit, max: 4 }, now).open).toBe(true);
    expect(releaseGate(rows, { ...limit, max: 3 }, now)).toMatchObject({ open: false, nextAt: now + 2 * D });
    expect(releaseGate(rows, { ...limit, max: 2 }, now).nextAt).toBe(now + 4 * D);
  });
  it("does not hold back the replacement of a withdrawn release, nor anything when it is off", () => {
    expect(releaseGate([r("v1.1.9", { released: 0, pre: true, withdrawn: true })], limit, now).open).toBe(true);
    expect(releaseGate([r("v1.1.9", { released: 0 })], { ...limit, enabled: false }, now).open).toBe(true);
    expect(normalizeReleaseLimit({ max: 0, days: 500 })).toEqual({ enabled: true, max: 1, days: 90 });
    expect(normalizeReleaseLimit(undefined)).toEqual(DEFAULT_RELEASE_LIMIT);
  });
});
