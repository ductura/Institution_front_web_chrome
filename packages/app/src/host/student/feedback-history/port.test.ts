import { describe, expect, it, vi } from "vitest";

import type { HistoryRead } from "../submission/history/contract";
import type { ReturnItem } from "./contract";
import { readFeedback, type FeedbackDeps } from "./port";

const A = "a0000000-0000-4000-8000-000000000001";
const submitted: HistoryRead = { kind: "ready", history: { withdrawalAllowed: true, dueAt: "2027-01-31T22:59:00.000Z", events: [{ kind: "submission", id: "e1", attempt: 1, submissionId: "s1", revision: 1, at: "2027-01-10T10:00:00.000Z", afterDeadline: false }] } };
const back: ReturnItem = { id: "r1", documentId: "rad-iz-povrata", comment: "Dopuni.", dueAt: null, at: "2027-01-12T10:00:00.000Z" };

function deps(over: Partial<FeedbackDeps> = {}): FeedbackDeps {
  return {
    history: vi.fn(async () => submitted),
    returns: vi.fn(async () => ({ kind: "ready" as const, returns: [] })),
    document: vi.fn(async () => ({ kind: "ready" as const, documentId: "rad-iz-potvrde" })),
    published: vi.fn(async () => ({ kind: "ready" as const, publishedAt: "2027-01-20T10:00:00.000Z", corrected: false, rubricVersion: 1, selections: [], criteria: [], written: undefined, feedback: "Dobro." })),
    ...over,
  };
}

describe("the reads behind Povratne informacije", () => {
  it("takes the document from a return, else from the receipt, and reads its published assessment", async () => {
    const withReturn = deps({ returns: async () => ({ kind: "ready", returns: [back] }) });
    const r = await readFeedback(withReturn, A);
    expect(withReturn.document).not.toHaveBeenCalled();
    expect(withReturn.published).toHaveBeenCalledWith("rad-iz-povrata");
    expect(r.kind === "ready" && r.history.versions[0]?.feedback.map((f) => f.kind)).toEqual(["return", "assessment"]);
    const plain = deps();
    await readFeedback(plain, A);
    expect(plain.published).toHaveBeenCalledWith("rad-iz-potvrde");
  });

  it("reads no document and no assessment for a work never submitted and never returned", async () => {
    const d = deps({ history: async () => ({ kind: "ready", history: { withdrawalAllowed: true, dueAt: "2027-01-31T22:59:00.000Z", events: [] } }) });
    expect(await readFeedback(d, A)).toEqual({ kind: "ready", history: { versions: [], beforeFirst: [] } });
    expect(d.document).not.toHaveBeenCalled();
    expect(d.published).not.toHaveBeenCalled();
  });

  it("is signed out when any read is, and unavailable when any read fails", async () => {
    expect(await readFeedback(deps({ history: async () => ({ kind: "session-expired" }) }), A)).toEqual({ kind: "signedOut" });
    expect(await readFeedback(deps({ returns: async () => ({ kind: "signedOut" }) }), A)).toEqual({ kind: "signedOut" });
    expect(await readFeedback(deps({ document: async () => ({ kind: "signedOut" }) }), A)).toEqual({ kind: "signedOut" });
    expect(await readFeedback(deps({ published: async () => ({ kind: "signedOut" }) }), A)).toEqual({ kind: "signedOut" });
    expect(await readFeedback(deps({ history: async () => ({ kind: "nepoznato" }) }), A)).toEqual({ kind: "unavailable" });
    expect(await readFeedback(deps({ document: async () => ({ kind: "unavailable" }) }), A)).toEqual({ kind: "unavailable" });
    expect(await readFeedback(deps({ published: async () => ({ kind: "unavailable" }) }), A)).toEqual({ kind: "unavailable" });
    expect(await readFeedback(deps({ returns: async () => { throw new Error("x"); } }), A)).toEqual({ kind: "unavailable" });
  });

  it("says that the explanations are with the criteria when a publication has only those", async () => {
    const published = async () => ({
      kind: "ready" as const, publishedAt: "2026-12-10T10:00:00.000Z", corrected: false, rubricVersion: 1,
      selections: [], feedback: null, criteria: [], written: [{ criterionId: "tema", explanation: "Ogledno obrazloženje.", notApplicable: false }],
    });
    const r = await readFeedback(deps({ published }), A);
    expect(r.kind === "ready" && [...r.history.beforeFirst, ...r.history.versions.flatMap((v) => v.feedback)]).toEqual([
      { kind: "assessment", at: "2026-12-10T10:00:00.000Z", feedback: null, corrected: false, byCriterion: true },
    ]);
  });

  it("shows no assessment before a publication", async () => {
    const r = await readFeedback(deps({ published: async () => ({ kind: "empty" }) }), A);
    expect(r.kind === "ready" && r.history.versions[0]?.feedback).toEqual([]);
  });
});
