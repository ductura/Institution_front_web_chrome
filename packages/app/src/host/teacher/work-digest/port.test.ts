// NTE-RS-1: the reads of the work digest. The shared readers are replaced; the port's own mapping is what is tested.
import { beforeEach, describe, expect, it, vi } from "vitest";

const live = vi.hoisted(() => ({ readTeacherLiveState: vi.fn() }));
const frame = vi.hoisted(() => ({ readFrame: vi.fn() }));
const assignment = vi.hoisted(() => ({ readAssignmentVersion: vi.fn() }));
vi.mock("../../../../../../src/client/live-reader", () => live);
vi.mock("../n06/read", () => frame);
vi.mock("../../../../../../src/client/teacher-assignment", () => assignment);

import { readDigestContext, readDigestDocument } from "./port";

const DOC = { schemaVersion: 1, nodes: [] };
const RECEIPT = { submittedAt: "2026-11-04T08:05:00.000Z", dueAt: "2026-11-05T22:59:00.000Z", afterDeadline: false, version: 3, record: "continuous" };
const READY_FRAME = { kind: "ready", facts: { studentName: null, assignmentId: "00000000-0000-4000-8000-0000000000a1", state: "predano", previousId: null, nextId: null, receipt: RECEIPT } };

beforeEach(() => { vi.resetAllMocks(); });

describe("readDigestDocument", () => {
  it("sends nothing once the session has ended", async () => {
    expect(await readDigestDocument("rad-a", () => false)).toEqual({ kind: "signedOut" });
    expect(live.readTeacherLiveState).not.toHaveBeenCalled();
  });
  it("gives the verified document of the shared live reader, asked without a held hash", async () => {
    live.readTeacherLiveState.mockResolvedValue({ kind: "state", hash: "a".repeat(64), document: DOC, submitted: false });
    expect(await readDigestDocument("rad-a", () => true)).toEqual({ kind: "ready", document: DOC });
    expect(live.readTeacherLiveState).toHaveBeenCalledWith("rad-a", null);
  });
  it("keeps 404, 401, empty and failure apart; an 'unchanged' answer to no hash is not a document", async () => {
    for (const kind of ["notFound", "signedOut", "empty", "unavailable"] as const) {
      live.readTeacherLiveState.mockResolvedValueOnce({ kind });
      expect(await readDigestDocument("rad-a", () => true)).toEqual({ kind });
    }
    live.readTeacherLiveState.mockResolvedValueOnce({ kind: "unchanged", submitted: false });
    expect(await readDigestDocument("rad-a", () => true)).toEqual({ kind: "unavailable" });
    live.readTeacherLiveState.mockRejectedValueOnce(new Error("pad"));
    expect(await readDigestDocument("rad-a", () => true)).toEqual({ kind: "unavailable" });
  });
});

describe("readDigestContext", () => {
  it("reads the receipt from the work and the range from its assignment", async () => {
    frame.readFrame.mockResolvedValue(READY_FRAME);
    assignment.readAssignmentVersion.mockResolvedValue({ kind: "ready", value: { wordMin: 1500, wordMax: null } });
    expect(await readDigestContext("rad-a", () => true)).toEqual({ range: { wordMin: 1500, wordMax: null }, receipt: RECEIPT });
    expect(frame.readFrame).toHaveBeenCalledWith("rad-a", undefined, false);
    expect(assignment.readAssignmentVersion).toHaveBeenCalledWith(READY_FRAME.facts.assignmentId);
  });
  it("someone else's work (404) leaves both unread and asks for no assignment", async () => {
    frame.readFrame.mockResolvedValue({ kind: "notFound" });
    expect(await readDigestContext("rad-tudi", () => true)).toEqual({ range: null, receipt: undefined });
    expect(assignment.readAssignmentVersion).not.toHaveBeenCalled();
  });
  it("an assignment that cannot be read keeps the receipt and leaves the range unread", async () => {
    frame.readFrame.mockResolvedValue(READY_FRAME);
    assignment.readAssignmentVersion.mockResolvedValue({ kind: "notTeacher" });
    expect(await readDigestContext("rad-a", () => true)).toEqual({ range: null, receipt: RECEIPT });
  });
  it("sends nothing once the session has ended, and never throws", async () => {
    expect(await readDigestContext("rad-a", () => false)).toEqual({ range: null, receipt: undefined });
    expect(frame.readFrame).not.toHaveBeenCalled();
    frame.readFrame.mockRejectedValue(new Error("pad"));
    expect(await readDigestContext("rad-a", () => true)).toEqual({ range: null, receipt: undefined });
  });
});
