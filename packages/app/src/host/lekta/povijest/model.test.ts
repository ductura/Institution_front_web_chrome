import { describe, expect, it } from "vitest";

import type { RevisionSnapshot, VersionResult } from "../../../../../lekta/ductura/povijest.mjs";
import {
  MAX_VERSIONS, commentsProblemOf, compare, groupsOf, orderVersions, problemOf, readComments, runVersions, setAddressed,
  type CommentTask, type Door,
} from "./model";

// WEB-LEKTA-POVIJEST: invented data only.
const file = (name: string, size = 10, lastModified = 0) => new File([new Uint8Array(size)], name, { lastModified });
const fp = (title: string, author = "") => ({ titleNorm: title, authorNorm: author, headings: ["a", "b", "c"] });
function version(name: string, score: number | null, outcomes: Record<string, "pass" | "fail" | "unmeasurable">, over: { title?: string; author?: string; profileId?: string; rules?: string } = {}): VersionResult {
  const snapshot: RevisionSnapshot = {
    id: name, documentGroupId: "povijest", profileId: over.profileId ?? "p1", rulesFingerprint: over.rules ?? "r1", analysisContractVersion: "v1",
    findings: Object.entries(outcomes).map(([ruleId, outcome]) => ({ ruleId, scopeKey: null, outcome })),
  };
  return { fileName: name, generatedAt: "", score, fingerprint: fp(over.title ?? "naslov rada", over.author ?? "autor"), snapshot, checkTitles: { x: "Prored", y: "Margine", z: "Citati" } };
}

describe("problemOf", () => {
  it("asks for the files, refuses another type or size by name, and needs two to compare", () => {
    expect(problemOf([], "p")).toEqual({ kind: "noFile" });
    expect(problemOf([file("a.docx")], "p")).toEqual({ kind: "tooFew" });
    expect(problemOf([file("a.docx"), file("b.pdf")], "p")).toEqual({ kind: "notDocx", fileName: "b.pdf" });
    expect(problemOf([file("a.docx"), file("b.docx", 26 * 1024 * 1024)], "p")).toEqual({ kind: "tooBig", fileName: "b.docx" });
    expect(problemOf([file("a.docx"), file("b.docx")], "")).toEqual({ kind: "noProfile" });
    expect(problemOf(Array.from({ length: MAX_VERSIONS + 1 }, (_, i) => file(`v${i}.docx`)), "p")).toEqual({ kind: "tooMany" });
    expect(problemOf([file("a.docx"), file("B.DOCX")], "p")).toBeNull();
  });
  it("orders the versions oldest first, then by name", () => {
    expect(orderVersions([file("c.docx", 1, 30), file("b.docx", 1, 10), file("a.docx", 1, 10)]).map((f) => f.name)).toEqual(["a.docx", "b.docx", "c.docx"]);
  });
  it("checks the comments file the same way", () => {
    expect(commentsProblemOf(null)).toEqual({ kind: "noFile" });
    expect(commentsProblemOf(file("a.txt"))).toEqual({ kind: "notDocx", fileName: "a.txt" });
    expect(commentsProblemOf(file("a.docx"))).toBeNull();
  });
});

describe("compare", () => {
  const a = version("v1.docx", 60, { x: "fail", y: "fail", z: "pass" });
  const b = version("v2.docx", 80, { x: "pass", y: "fail", z: "fail" });
  it("splits the findings into resolved, stayed and new, and gives the score path", () => {
    const view = compare([a, b]);
    expect(view.pairs[0]).toMatchObject({ verdict: "same", linked: true });
    expect(view.pairs[0]!.delta).toMatchObject({ comparable: true, resolved: ["x@document"], persisting: ["y@document"], introduced: ["z@document"] });
    expect(view.progress).toMatchObject({ firstScore: 60, latestScore: 80, bestScore: 80, delta: 20, trend: "up", revisions: 2 });
    expect(groupsOf(view.pairs[0]!, [a, b]).map((g) => [g.key, g.rows])).toEqual([
      ["resolved", ["Prored"]], ["persisting", ["Margine"]], ["introduced", ["Citati"]], ["uncertain", []],
    ]);
  });
  it("does not call a finding resolved when it only disappeared or could not be measured", () => {
    const c = version("v2.docx", 80, { x: "unmeasurable", z: "pass" });
    const view = compare([a, c]);
    expect(view.pairs[0]!.delta).toMatchObject({ resolved: [], uncertain: ["x@document", "y@document"] });
  });
  it("shows no progress when the rules changed between the versions, and says why", () => {
    const view = compare([a, version("v2.docx", 90, { x: "pass" }, { rules: "r2" })]);
    expect(view.pairs[0]).toMatchObject({ linked: true, reason: "rules" });
    expect(view.pairs[0]!.delta?.comparable).toBe(false);
    expect(view.progress).toBeNull();
    expect(groupsOf(view.pairs[0]!, [a])).toEqual([]);
  });
  it("does not compare another work, and compares a weak match only once the student confirms it", () => {
    const other = version("v2.docx", 90, { x: "pass" }, { title: "sasvim drugi naslov", author: "drugi autor" });
    const different = compare([a, other]);
    expect(different.pairs[0]).toMatchObject({ linked: false, delta: null });
    expect(different.progress).toBeNull();
    const weakA = { ...a, fingerprint: { titleNorm: "", authorNorm: "autor", headings: ["a", "x", "y"] } };
    const weakB = { ...b, fingerprint: { titleNorm: "", authorNorm: "autor", headings: ["q", "w", "e", "r"] } };
    expect(compare([weakA, weakB]).pairs[0]).toMatchObject({ verdict: "weak", linked: false, delta: null });
    expect(compare([weakA, weakB], new Set([0])).pairs[0]).toMatchObject({ verdict: "weak", linked: true });
  });
  it("shows no score path when a version has no score", () => {
    expect(compare([a, version("v2.docx", null, { x: "pass" })]).progress).toBeNull();
  });
});

describe("runVersions", () => {
  const door = (analyze: Door["analyze"]): Door => ({ profiles: () => [], analyze, readComments: async () => null, cancel: () => true, cancelled: (e) => (e as Error)?.name === "Cancelled" });
  it("measures the files in order and names the file that fails", async () => {
    const seen: string[] = [];
    const ok = await runVersions([file("b.docx", 1, 2), file("a.docx", 1, 1)], "p", door(async (f) => { seen.push(f.name); return version(f.name, 50, {}); }));
    expect(seen).toEqual(["a.docx", "b.docx"]);
    expect(ok).toMatchObject({ status: "done" });
    const bad = await runVersions([file("a.docx", 1, 1), file("b.docx", 1, 2)], "p", door(async (f) => { if (f.name === "b.docx") throw new Error("broken"); return version(f.name, 1, {}); }));
    expect(bad).toEqual({ status: "failed", fileName: "b.docx" });
    const slow = await runVersions([file("a.docx")], "p", door(async () => { throw Object.assign(new Error("Analysis timeout"), { name: "TimeoutError" }); }));
    expect(slow).toEqual({ status: "tooLong", fileName: "a.docx" });
  });
  it("returns null for a run the page stopped, even when the stop makes the analysis throw", async () => {
    let wanted = true;
    const r = await runVersions([file("a.docx"), file("b.docx", 1, 1)], "p", door(async (f) => { wanted = false; return version(f.name, 1, {}); }), undefined, () => wanted);
    expect(r).toBeNull();
    expect(await runVersions([file("a.docx")], "p", door(async () => { throw Object.assign(new Error("x"), { name: "Cancelled" }); }))).toBeNull();
  });
});

describe("comments as tasks", () => {
  const task = (id: string, over: Partial<CommentTask> = {}): CommentTask => ({
    id, commentId: id, text: "Prored nije 1,5.", authorLabel: "Mentor", anchorKey: "p:1", linkedFindingIds: [], userStatus: "open", verification: "not-verified", unsupported: false, ...over,
  });
  const door = (read: Door["readComments"]): Door => ({ profiles: () => [], analyze: async () => version("x", 1, {}), readComments: read, cancel: () => true, cancelled: () => false });
  it("says none for a file without comments and failed for one that cannot be read, never an empty list", async () => {
    expect(await readComments(file("a.docx"), door(async () => null))).toEqual({ status: "none" });
    expect(await readComments(file("a.docx"), door(async () => []))).toEqual({ status: "none" });
    expect(await readComments(file("a.docx"), door(async () => { throw new Error("zip"); }))).toEqual({ status: "failed", fileName: "a.docx" });
    expect(await readComments(file("a.docx"), door(async () => [task("1")]))).toMatchObject({ status: "tasks" });
    expect(await readComments(file("a.docx"), door(async () => [task("1")]), () => false)).toBeNull();
  });
  it("marks a task addressed as the student's own note, never as a machine check, and leaves unsupported ones alone", () => {
    const tasks = [task("1"), task("2", { unsupported: true })];
    const marked = setAddressed(tasks, "1", true);
    expect(marked[0]).toMatchObject({ userStatus: "addressed", verification: "not-verified" });
    expect(setAddressed(marked, "1", false)[0]).toMatchObject({ userStatus: "open" });
    expect(setAddressed(tasks, "2", true)[1]).toMatchObject({ userStatus: "open" });
    expect(tasks[0]!.userStatus).toBe("open");
  });
});
