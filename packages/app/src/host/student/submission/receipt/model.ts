import { atOf, utcAtOf, zonedOf } from "../steps/time";
import type { UnconfirmedReceipt } from "../../../../../../../src/client/unconfirmed-receipt";
import type { ReceiptRead } from "../../../../../../../src/components/predaja/ReceiptPanel";
import type { ReceiptWords } from "../receipt-words";
import { receiptText } from "./messages.hr";

/** The Croatian words and times; the screen passes those of the interface language. */
type Words = Pick<ReceiptWords, "receipt" | "at" | "zoned" | "utcAt">;
const HR: Words = { receipt: receiptText, at: atOf, zoned: zonedOf, utcAt: utcAtOf };

/** "5. 11. 2026. u 21:14", Europe/Zagreb as the prototype writes it; the raw text when the instant cannot be read. */
export const when = atOf;

/** "5. 11. 2026. u 21:14 (UTC+1)": the prototype's zoned(). */
export const zoned = zonedOf;

/** The receipt page of a work, without the base: where a sign-in started on it comes back to. */
export function receiptPath(assignmentId: string): string {
  return `/student/radni-prostor/${encodeURIComponent(assignmentId)}/predaja/potvrda`;
}

export type Row = { readonly id: string; readonly label: string; readonly value: string };

export type ReceiptView =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | { readonly kind: "none" }
  | { readonly kind: "ceka"; readonly title: string; readonly lead: string; readonly rows: readonly Row[]; readonly utc: readonly Row[] }
  | {
    readonly kind: "potvrdeno"; readonly title: string; readonly at: string; readonly afterDeadline: boolean; readonly gaps: boolean;
    readonly rows: readonly Row[]; readonly utc: readonly Row[]; readonly fingerprint: string;
  };

/** S-08: the exact values of the receipt on the UTC clock in words; a value that is no instant is left out. */
function utcRows(utcAt: Words["utcAt"], rows: readonly (readonly [string, string, string])[]): readonly Row[] {
  return rows.flatMap(([id, label, iso]) => {
    const value = utcAt(iso);
    return value === null ? [] : [{ id, label, value }];
  });
}

/** What step 5 shows for one read: the same words for each variant of the prototype. */
export function receiptView(read: ReceiptRead, code: string | null = null, dueAt: string | null = null, words: Words = HR): ReceiptView {
  const { receipt: t, at: when, zoned, utcAt } = words;
  if (read.kind === "loading") return { kind: "loading" };
  if (read.kind === "error") return { kind: "error" };
  if (read.kind === "none") return { kind: "none" };
  if (read.kind === "ceka") {
    // The receipt is not signed yet, so its own deadline is unknown; the work's deadline stands in, as the prototype's "Rok".
    return {
      kind: "ceka", title: t.titlePending, lead: t.pending.replace("{when}", when(read.requestedAt)),
      rows: [
        { id: "requested", label: t.submittedAt, value: zoned(read.requestedAt) },
        ...(dueAt === null ? [] : [{ id: "due", label: t.dueAt, value: zoned(dueAt) }]),
        { id: "signed", label: t.signingStarted, value: t.notYetRecorded },
      ],
      utc: utcRows(utcAt, [["requestedAt", t.submittedAt, read.requestedAt], ...(dueAt === null ? [] : [["dueAt", t.dueAt, dueAt] as const])]),
    };
  }
  const p = read.receipt.payload;
  return {
    kind: "potvrdeno",
    title: (p.afterDeadline ? t.titleAfterDeadline : t.titleSubmitted).replace("{when}", when(p.requestedAt)),
    at: when(p.requestedAt), afterDeadline: p.afterDeadline, gaps: p.evidenceRecord === "with_gaps", fingerprint: p.artifactSha256,
    rows: [
      // S-08: "Kod potvrde" first, only the server's own code; "čeka potpis" (K3) has none.
      ...(code === null ? [] : [{ id: "code", label: t.code, value: code }]),
      { id: "requested", label: t.submittedAt, value: zoned(p.requestedAt) },
      { id: "due", label: t.dueAt, value: zoned(p.dueAt) },
      { id: "signed", label: t.signingStarted, value: zoned(p.signedAt) },
    ],
    utc: utcRows(utcAt, [["requestedAt", t.submittedAt, p.requestedAt], ["dueAt", t.dueAt, p.dueAt], ["signedAt", t.signingStarted, p.signedAt]]),
  };
}

/** R-203: the receipt that confirms the submission and its time, and says that the continuity of the record is not confirmed. */
export function unconfirmedView(p: UnconfirmedReceipt, words: Words = HR) {
  const { receipt: t, at, zoned, utcAt } = words;
  const times = [["requested", t.submittedAt, p.requestedAt], ["due", t.dueAt, p.dueAt], ["signed", t.signingStarted, p.signedAt]] as const;
  return {
    title: (p.afterDeadline ? t.titleAfterDeadline : t.titleSubmitted).replace("{when}", at(p.requestedAt)),
    at: at(p.requestedAt), afterDeadline: p.afterDeadline, fingerprint: p.artifactSha256,
    rows: times.map(([id, label, iso]) => ({ id, label, value: zoned(iso) })), utc: utcRows(utcAt, times),
  };
}

/**
 * Sixty-four hex characters; anything else is not a fingerprint. S-08 K1, K2: the string itself is not
 * shown any more, only copied; the button is offered only for a value that is one.
 */
export function isFingerprint(value: string): boolean {
  return /^[0-9a-f]{64}$/i.test(value);
}
