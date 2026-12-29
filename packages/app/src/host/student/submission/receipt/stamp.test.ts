import { expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../../scripts/forbidden-terms/terms.ts";
import type { SubmissionReceipt } from "../../../../../../../src/client/submission";
import { stampText } from "./messages.hr";
import { receiptStamp, stampLine, type StampInput } from "./stamp";

/**
 * PREDAJA-OZNAKA-LOGIKA: the short stamp of a signed submission. Invented identifiers and times only; the receipt
 * is a v2 payload as `submission.submit-second.post` returns it, with the fields the stamp reads.
 */

const assignmentId = "00000000-0000-4000-8000-0000000000a1";
const receipt = (over: Partial<SubmissionReceipt["payload"]> = {}): SubmissionReceipt => ({
  payload: {
    assignmentId, receiptSchema: "ductus-submission-receipt-v2", submissionId: "5b1f0c7e-3d2a-4c8e-9a41-0f6e2d7b8c13",
    requestedAt: "2026-11-12T20:15:00.123456Z", dueAt: "2026-11-13T22:59:00.000000Z", signedAt: "2026-11-12T20:16:00.000000Z",
    afterDeadline: false, evidenceRecord: "continuous", revision: 3, assignmentVersion: 2, ...over,
  },
} as never);

const input = (over: Partial<StampInput> = {}): StampInput => ({
  receipt: receipt(), code: "K7Q2-M9XA", notice: { assignmentId, versionNo: 2, aiPolicy: "partially_allowed" },
  declaration: { kind: "confirmed", confirmedAt: "2026-11-12T20:10:00Z" }, ...over,
});

it("a full stamp: when, the server's code, the tool rule, the declaration and the receipt's version, in that order", () => {
  const parts = receiptStamp(input());
  expect(parts.map((p) => p.id)).toEqual(["submitted", "code", "tools", "declaration", "method"]);
  expect(stampLine(parts)).toBe("Predano 12. 11. 2026. u 21:15 · Kod K7Q2-M9XA · Alati: djelomično dopušteni · Izjava: da · Potvrda v2");
});

it("after the deadline the stamp says so, from the receipt's own flag", () => {
  expect(receiptStamp(input({ receipt: receipt({ afterDeadline: true }) }))[0]!.text).toBe("Predano 12. 11. 2026. u 21:15, nakon roka");
});

it("each tool rule has its own words; an unknown rule is left out, not guessed", () => {
  const tools = (aiPolicy: string) => receiptStamp(input({ notice: { assignmentId, versionNo: 2, aiPolicy } })).find((p) => p.id === "tools")?.text;
  expect(tools("prohibited")).toBe("Alati: nisu dopušteni");
  expect(tools("partially_allowed")).toBe("Alati: djelomično dopušteni");
  expect(tools("encouraged")).toBe("Alati: dopušteni");
  expect(tools("experimental")).toBeUndefined();
  expect(tools("toString")).toBeUndefined();
});

it("the tool rule of another assignment version, or an unread notice, is not shown as the rule of this work", () => {
  const ids = (notice: StampInput["notice"]) => receiptStamp(input({ notice })).map((p) => p.id);
  expect(ids({ assignmentId, versionNo: 3, aiPolicy: "encouraged" })).not.toContain("tools");
  expect(ids({ assignmentId, versionNo: 1, aiPolicy: "encouraged" })).not.toContain("tools");
  expect(ids({ assignmentId: "drugi", versionNo: 2, aiPolicy: "encouraged" })).not.toContain("tools");
  expect(ids(null)).not.toContain("tools");
});

it("the declaration says yes or not asked; a read that is loading or does not match says nothing", () => {
  const decl = (declaration: StampInput["declaration"]) => receiptStamp(input({ declaration })).find((p) => p.id === "declaration")?.text;
  expect(decl({ kind: "confirmed" })).toBe("Izjava: da");
  expect(decl({ kind: "not_required" })).toBe("Izjava: nije tražena");
  expect(decl({ kind: "loading" })).toBeUndefined();
  expect(decl({ kind: "unavailable" } as never)).toBeUndefined();
  expect(decl({ kind: "required" } as never)).toBeUndefined();
});

it("only the server's short code is shown; none, an empty one or anything else is left out", () => {
  const code = (value: string | null) => receiptStamp(input({ code: value })).find((p) => p.id === "code")?.text;
  expect(code(" K7Q2-M9XA ")).toBe("Kod K7Q2-M9XA");
  expect(code(null)).toBeUndefined();
  expect(code("")).toBeUndefined();
  expect(code("K7 <b>")).toBeUndefined();
  expect(code("x".repeat(40))).toBeUndefined();
});

it("the method version comes from the receipt's schema; an unknown schema gives no version", () => {
  const method = (receiptSchema: string) => receiptStamp(input({ receipt: receipt({ receiptSchema } as never) })).find((p) => p.id === "method")?.text;
  expect(method("ductus-submission-receipt-v2")).toBe("Potvrda v2");
  expect(method("ductus-submission-receipt-v12")).toBe("Potvrda v12");
  expect(method("ductus-evidence-receipt-v2")).toBeUndefined();
  expect(method("ductus-submission-receipt-v0")).toBeUndefined();
});

it("with nothing else known the stamp is still only the submission time", () => {
  const parts = receiptStamp(input({ code: null, notice: null, declaration: { kind: "loading" }, receipt: receipt({ receiptSchema: "x" } as never) }));
  expect(stampLine(parts)).toBe("Predano 12. 11. 2026. u 21:15");
});

it("no part is a percentage or a judgement, in any combination", () => {
  const texts = [
    ...Object.values(stampText.tools), stampText.submitted, stampText.submittedLate, stampText.code, stampText.declarationGiven,
    stampText.declarationNotAsked, stampText.method, stampLine(receiptStamp(input({ receipt: receipt({ afterDeadline: true }) }))),
  ];
  for (const text of texts) {
    expect(text).not.toMatch(/%|posto/u);
    expect(findForbiddenTerms(text, "hr")).toEqual([]);
  }
});

it("does not make two missing assignment versions a match", () => {
  const unknown = undefined as unknown as number;
  for (const versionNo of [unknown, 0, -1, 1.5]) {
    const parts = receiptStamp(input({
      receipt: receipt({ assignmentVersion: versionNo }),
      notice: { assignmentId, versionNo, aiPolicy: "encouraged" },
    }));
    expect(parts.some(part => part.id === "tools")).toBe(false);
  }
});
