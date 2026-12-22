import { describe, expect, it } from "vitest";

import { approvedLine, draftFrom, instantOf, pendingLine } from "./model";

const NOW = Date.parse("2026-12-10T10:00:00.000Z");
const DUE = "2026-12-15T22:59:00.000Z";
const base = { kind: "extension", due: "2026-12-30T12:00", reason: "Bolest.", reasonId: "justified", dueAt: DUE, now: NOW } as const;

describe("instantOf", () => {
  it("reads a local date and time and nothing else", () => {
    expect(instantOf("2026-12-30T12:00")).toMatch(/^2026-12-30T\d{2}:00:00\.000Z$/);
    expect(instantOf("30.12.2026")).toBeNull();
    expect(instantOf("2026-13-40T99:99")).toBeNull();
  });
});

describe("draftFrom", () => {
  it("makes the draft with a trimmed reason", () => {
    const made = draftFrom({ ...base, reason: "  Bolest. " });
    expect(made).toMatchObject({ draft: { kind: "extension", reason: "Bolest.", reasonId: "justified" } });
  });
  it("an extension names a reason from the closed list (N-13)", () => {
    expect(draftFrom({ ...base, reasonId: "" })).toEqual({ problem: "needReasonId" });
    expect(draftFrom({ ...base, reasonId: "illness" })).toEqual({ problem: "needReasonId" });
    expect(draftFrom({ ...base, reasonId: "technical" })).toMatchObject({ draft: { reasonId: "technical" } });
  });
  it("names the first problem", () => {
    expect(draftFrom({ ...base, due: "" })).toEqual({ problem: "needDue" });
    expect(draftFrom({ ...base, due: "2026-12-12T12:00" })).toEqual({ problem: "dueNotLater" });
    expect(draftFrom({ ...base, reason: "   " })).toEqual({ problem: "needReason" });
    expect(draftFrom({ ...base, reason: "x".repeat(501) })).toEqual({ problem: "reasonTooLong" });
    expect(draftFrom({ ...base, reason: "a\u0001b" })).toEqual({ problem: "reasonBad" });
  });
  it("asks only for the future for a late submission, whatever the passed deadline", () => {
    const late = { ...base, kind: "late_exception", dueAt: "2026-12-01T22:59:00.000Z" } as const;
    expect(draftFrom({ ...late, due: "2026-12-05T12:00" })).toEqual({ problem: "dueNotFuture" });
    expect(draftFrom(late)).toMatchObject({ draft: { kind: "late_exception" } });
    expect(draftFrom({ ...late, reasonId: "" })).not.toHaveProperty("problem");
    expect(draftFrom(late)).not.toHaveProperty("draft.reasonId");
  });
});

describe("the lines", () => {
  it("say the proposed deadline in Zagreb time", () => {
    expect(pendingLine({ kind: "extension", proposedAt: "2026-12-27T22:59:00.000Z" })).toContain("27. prosinca 2026.");
    expect(approvedLine({ kind: "late_exception", proposedAt: "2026-12-27T22:59:00.000Z" })).toContain("27. prosinca 2026.");
  });
});
