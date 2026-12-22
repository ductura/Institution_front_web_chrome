import { describe, expect, it } from "vitest";

import type { ArchiveWork } from "../../../../../../src/client/student-archive";
import type { DeletionRequest } from "../../../../../../src/client/work-deletion";
import { deletionView, reasonLength } from "./model";

const NOW = new Date("2026-12-21T12:00:00.000Z");
const work = (workId: string, submitted = false): ArchiveWork => ({
  workId, assignmentId: `z-${workId}`, assignmentTitle: `Esej ${workId}`, courseId: "k", courseName: "Ogledni kolegij", academicYear: "2026/2027",
  submissions: submitted ? [{ submittedAt: "2026-12-01T09:00:00.000Z", afterDeadline: false, withdrawn: true }] : [], deletesOn: null,
});
const trashed = (documentId: string, purgeAfter: string) => ({ documentId, trashedAt: "2026-12-01T12:00:00.000Z", purgeAfter });
const request = (documentId: string, state: DeletionRequest["state"], createdAt: string): DeletionRequest => ({
  requestId: `${documentId}-${createdAt}`, documentId, reason: "Ogledni razlog", state, createdAt, decidedAt: state === "pending" ? null : createdAt,
});

describe("deletionView", () => {
  it("puts each work in one section; a withdrawn submission still counts as submitted", () => {
    const view = deletionView([work("a"), work("b"), work("c", true)], [trashed("b", "2026-12-31T12:00:00.000Z")], [], NOW);
    expect(view.drafts.map((d) => d.documentId)).toEqual(["a"]);
    expect(view.trash.map((d) => [d.documentId, d.restorable])).toEqual([["b", true]]);
    expect(view.submitted.map((d) => [d.documentId, d.request, d.canAsk])).toEqual([["c", null, true]]);
  });

  it("offers no restore from the deadline on, and never lists a submitted work in the trash", () => {
    const view = deletionView([work("a"), work("c", true)], [trashed("a", NOW.toISOString()), trashed("c", "2026-12-31T12:00:00.000Z")], [], NOW);
    expect(view.trash.map((d) => [d.documentId, d.restorable])).toEqual([["a", false]]);
    expect(view.submitted.map((d) => d.documentId)).toEqual(["c"]);
  });

  it("shows the newest request; only a rejected one leaves room for another", () => {
    const old = request("c", "rejected", "2026-12-02T09:00:00.000Z");
    const ask = (state: DeletionRequest["state"]) => deletionView([work("c", true)], [], [old, request("c", state, "2026-12-03T09:00:00.000Z")], NOW).submitted[0];
    expect(ask("pending")).toMatchObject({ canAsk: false, request: { state: "pending" } });
    expect(ask("approved")).toMatchObject({ canAsk: false, request: { state: "approved" } });
    expect(ask("rejected")).toMatchObject({ canAsk: true, request: { createdAt: "2026-12-03T09:00:00.000Z" } });
  });

  it("keeps a trashed draft and a request the archive has no name for", () => {
    const view = deletionView([], [trashed("x", "2026-12-31T12:00:00.000Z")], [request("y", "pending", "2026-12-02T09:00:00.000Z")], NOW);
    expect(view.trash[0]).toMatchObject({ documentId: "x", work: null });
    expect(view.submitted[0]).toMatchObject({ documentId: "y", work: null });
  });

  it("counts the reason in code points", () => expect(reasonLength("a😀č")).toBe(3));
});
