import { describe, expect, it } from "vitest";

import type { ArchiveWork } from "../../../../../../src/client/student-archive";
import { canRequest, dayText, exportViewOf, groupArchive, keptSubmission } from "./archive-model";

const C1 = "c0000000-0000-4000-8000-000000000001";
const C2 = "c0000000-0000-4000-8000-000000000002";
const A = "a0000000-0000-4000-8000-000000000001";
const E1 = "e0000000-0000-4000-8000-000000000001";
const E2 = "e0000000-0000-4000-8000-000000000002";
const sub = (submittedAt: string, withdrawn = false) => ({ submittedAt, afterDeadline: false, withdrawn });
const w = (workId: string, academicYear: string, courseId: string, courseName: string, submissions = [sub("2026-01-10T09:00:00.000Z")]): ArchiveWork =>
  ({ workId, assignmentId: A, assignmentTitle: `Rad ${workId}`, courseId, courseName, academicYear, submissions, deletesOn: "2027-03-15" });
const row = (exportId: string, state: "requested" | "approved" | "ready" | "downloaded" | "expired") =>
  ({ exportId, state, requestedAt: "2026-12-19T10:00:00.000Z", expiresAt: state === "ready" ? "2026-12-20T10:00:00.000Z" : null });

describe("groupArchive", () => {
  it("groups by academic year, then course, in the server's order", () => {
    const years = groupArchive([w("1", "2026/2027", C1, "B"), w("2", "2026/2027", C2, "C"), w("3", "2026/2027", C1, "B"), w("4", "2025/2026", C2, "C")]);
    expect(years.map((y) => [y.year, y.courses.map((c) => [c.courseName, c.works.map((x) => x.workId)])])).toEqual([
      ["2026/2027", [["B", ["1", "3"]], ["C", ["2"]]]],
      ["2025/2026", [["C", ["4"]]]],
    ]);
  });
  it("is empty for no works", () => expect(groupArchive([])).toEqual([]));
});

describe("keptSubmission", () => {
  it("is the latest submission that was not withdrawn, or none", () => {
    expect(keptSubmission(w("1", "2026/2027", C1, "B", [sub("2026-01-01T00:00:00.000Z"), sub("2026-02-01T00:00:00.000Z", true)]))?.submittedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(keptSubmission(w("1", "2026/2027", C1, "B", [sub("2026-01-01T00:00:00.000Z", true)]))).toBeNull();
    expect(keptSubmission(w("1", "2026/2027", C1, "B", []))).toBeNull();
  });
});

describe("dayText", () => {
  it("writes the server's day in the Croatian way and refuses what is not a day", () => {
    expect(dayText("2027-03-05")).toBe("5. 3. 2027.");
    expect(["2027-02-30", "2027-3-5", ""].map(dayText)).toEqual([null, null, null]);
  });
});

describe("exportViewOf", () => {
  it("reads the newest export of the caller; the link only for the export this page asked for", () => {
    expect(exportViewOf([], null)).toEqual({ kind: "none" });
    expect(exportViewOf([row(E1, "requested")], null)).toEqual({ kind: "preparing" });
    expect(exportViewOf([row(E1, "approved")], null)).toEqual({ kind: "preparing" });
    expect(exportViewOf([row(E1, "ready")], { exportId: E1, token: "t" })).toEqual({ kind: "ready", expiresAt: "2026-12-20T10:00:00.000Z", token: "t" });
    expect(exportViewOf([row(E1, "ready")], { exportId: E2, token: "t" })).toMatchObject({ kind: "ready", token: null });
    expect(exportViewOf([row(E1, "downloaded"), row(E2, "ready")], null)).toEqual({ kind: "downloaded" });
    expect(exportViewOf([row(E1, "expired")], null)).toEqual({ kind: "expired" });
  });
  it("offers a new request only when no export is open", () => {
    expect([{ kind: "none" }, { kind: "downloaded" }, { kind: "expired" }].map((v) => canRequest(v as never))).toEqual([true, true, true]);
    expect([{ kind: "preparing" }, { kind: "ready", expiresAt: null, token: null }].map((v) => canRequest(v as never))).toEqual([false, false]);
  });
});
