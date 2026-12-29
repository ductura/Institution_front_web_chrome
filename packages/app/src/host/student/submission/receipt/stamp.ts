// PREDAJA-OZNAKA-LOGIKA (ductura/.github docs/analize/2026-12-18/undertext-analiza-1812.md §3.4, nalog Ductus#2074
// c.7837808666): one short readable stamp of a signed submission for the receipt and the teacher's view of the work:
// when, the server's confirmation code, the tool rule of the assignment version that was submitted, whether a
// declaration went with it, and the receipt's method version. Logic only; how it looks is Design Studio's.
//
// Every part comes from data the page already has (the signed receipt v2 and the server's reads); a part that is
// unknown, unread or does not belong to the submitted version is left out, never guessed. No percentages, no
// judgement (Ustav v1.6, PRODUCT §5).
import type { SubmissionReceipt } from "../../../../../../../src/client/submission";
import type { GateState } from "../summary/declaration-gate";
import { stampText as t } from "./messages.hr";
import { when } from "./model";

export type StampPartId = "submitted" | "code" | "tools" | "declaration" | "method";
export type StampPart = { readonly id: StampPartId; readonly text: string };

export type StampInput = {
  /** The signed receipt: "Predano" is never said without one (B-6). */
  readonly receipt: SubmissionReceipt;
  /** The server's confirmation code of this receipt; null while unread or when there is none. */
  readonly code: string | null;
  /** The notice as the server gives it now; its tool rule counts only for the version the receipt names. */
  readonly notice: { readonly assignmentId: string; readonly versionNo: number; readonly aiPolicy: string } | null;
  readonly declaration: GateState;
};

type Policy = keyof typeof t.tools;
const isPolicy = (value: string): value is Policy => Object.hasOwn(t.tools, value);

/** The server issues the code; only a short plain token is shown, so nothing else slips into the stamp. */
const CODE = /^[0-9A-Za-z][0-9A-Za-z-]{2,31}$/u;
const METHOD = /^ductus-submission-receipt-v([1-9][0-9]{0,2})$/u;

function declarationPart(gate: GateState): string | null {
  // A submitted work went with a confirmed declaration or none was asked for; any other read says nothing here.
  if (gate.kind === "confirmed") return t.declarationGiven;
  if (gate.kind === "not_required") return t.declarationNotAsked;
  return null;
}

/** The parts of the stamp, in this order: submitted, code, tools, declaration, method; unknown parts are left out. */
export function receiptStamp(input: StampInput, at: (iso: string) => string = when): readonly StampPart[] {
  const p = input.receipt.payload;
  const parts: StampPart[] = [
    { id: "submitted", text: (p.afterDeadline ? t.submittedLate : t.submitted).replace("{when}", at(p.requestedAt)) },
  ];
  const code = input.code?.trim() ?? "";
  if (CODE.test(code)) parts.push({ id: "code", text: t.code.replace("{code}", code) });
  const notice = input.notice;
  // The rule of another version (published after the submission, or before it) is not the rule this work was under.
  if (notice !== null && !!p.assignmentId && notice.assignmentId === p.assignmentId &&
      Number.isSafeInteger(p.assignmentVersion) && p.assignmentVersion > 0 &&
      notice.versionNo === p.assignmentVersion && isPolicy(notice.aiPolicy)) {
    parts.push({ id: "tools", text: t.tools[notice.aiPolicy] });
  }
  const declaration = declarationPart(input.declaration);
  if (declaration !== null) parts.push({ id: "declaration", text: declaration });
  const method = METHOD.exec(p.receiptSchema);
  if (method) parts.push({ id: "method", text: t.method.replace("{n}", method[1]!) });
  return parts;
}

/** The stamp as one line, for a place that shows it as text. */
export function stampLine(parts: readonly StampPart[]): string {
  return parts.map((part) => part.text).join(t.separator);
}
