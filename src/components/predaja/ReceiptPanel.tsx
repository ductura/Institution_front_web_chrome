/**
 * The submission receipt (WEB-27, S: E-11), the one home of this component:
 * the student's step 5 and the teacher's N-07 (WEB-35) render it unchanged,
 * so both see the same receipt in the same words (PRODUCT §5 rule 5).
 *
 * Pure: the read comes in, so each variant renders with
 * `renderToStaticMarkup`. "Predano" only with the signed receipt the client
 * checked against the contract (B-6); `ceka` (recorded, not signed yet)
 * never says it. Times are in Europe/Zagreb; below them one details block
 * repeats the receipt's instants in the same form (E-11). The browser does not check the Ed25519 signature (P-4) and the
 * panel says so. Not built here: /provjera, QR and PDF (wave 9).
 */

import { Details, Fingerprint, KeyValueList, StateTag, type KeyValueItem } from "@ductura/ui";

import type { SubmissionRead, SubmissionReceipt } from "../../client/submission";
import { messagesHr } from "../../lib/i18n/messages.hr";

import LoadAlert from "../shell/LoadAlert";
import { zagrebParts } from "../summary/zagreb-time";
import styles from "./ReceiptPanel.module.css";

const t = messagesHr.receipt;

/** What the panel shows; `none` is variant prazno: the server holds no signed receipt. */
export type ReceiptRead =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | { readonly kind: "none" }
  | { readonly kind: "ceka"; readonly revision: number; readonly requestedAt: string }
  | { readonly kind: "potvrdeno"; readonly receipt: SubmissionReceipt };

/**
 * The student's read of step 5 from student.submission.get and the work
 * state of student.assignment-work.get (null when it could not be read). A
 * receipt or a pending signature is shown as read; a submitted work without
 * a readable receipt is an error, never "predano" and never "prazno".
 */
export function studentReceiptRead(read: SubmissionRead, workState: string | null): ReceiptRead {
  if (read.kind === "potvrdeno") return { kind: "potvrdeno", receipt: read.receipt };
  if (read.kind === "ceka") return { kind: "ceka", revision: read.revision, requestedAt: read.requestedAt };
  if (read.kind === "none" && workState !== "submitted") return { kind: "none" };
  // Unknown, refused or contradicted by the work state: the page cannot say which.
  return workState === null || workState === "submitted" ? { kind: "error" } : { kind: "none" };
}

function zagreb(iso: string): string {
  const parts = zagrebParts(iso);
  return parts === null ? iso : `${parts.date} ${messagesHr.summary.at} ${parts.time}`;
}

/**
 * E-11: one block under the rows with the receipt's instants. Owner decision
 * 27. 11. 2026.: people see times as "19. listopada 2026. u 14:05" (Zagreb),
 * never raw ISO or UTC; the exact instant stays in `dateTime`.
 */
function UtcDetails({ rows }: { rows: readonly (readonly [string, string])[] }) {
  return (
    <Details summary={t.utc}>
      <KeyValueList items={rows.map(([label, iso]) => ({ id: label, label, value: <time dateTime={iso}>{zagreb(iso)}</time> }))} />
    </Details>
  );
}

export type ReceiptPanelProps = {
  readonly read: ReceiptRead;
  /** The same page again: "Pokušaj ponovno" and "Provjeri stanje predaje" read anew. */
  readonly retryHref: string;
  /** The process summary of this work (PD-1), as the reader reaches it. */
  readonly summaryHref?: string;
  /** Where a work without a receipt goes on (variant prazno); omitted for a reader who cannot submit. */
  readonly submitHref?: string;
  /** S-08: the server's confirmation code, the first row of a signed receipt; null or absent: no row (K3, unread). */
  readonly code?: string | null;
};

export function ReceiptPanel({ read, retryHref, summaryHref, submitHref, code = null }: ReceiptPanelProps) {
  if (read.kind === "loading") return <p role="status">{t.loading}</p>;
  if (read.kind === "error") {
    return (
      <LoadAlert className="receipt" retry={{ label: t.retry, href: retryHref }}>{t.error}</LoadAlert>
    );
  }
  if (read.kind === "none") {
    return (
      <div className="receipt">
        <p role="status">{t.empty}</p>
        {submitHref !== undefined && <p><a className={styles.link} href={submitHref}>{t.toSubmit}</a></p>}
      </div>
    );
  }
  if (read.kind === "ceka") {
    return (
      <div className="receipt">
        <h2>{t.pendingTitle}</h2>
        <p><StateTag state="pending" /></p>
        <p role="status">{t.waiting.replace("{when}", zagreb(read.requestedAt))}</p>
        <KeyValueList items={[
          { id: "signed", label: t.signingStarted, value: t.notYetRecorded },
          { id: "revision", label: t.revision, value: String(read.revision) },
        ]} />
        <UtcDetails rows={[[t.submittedAt, read.requestedAt]]} />
        <p><a className={styles.link} href={retryHref}>{t.check}</a></p>
      </div>
    );
  }
  const p = read.receipt.payload;
  const gaps = p.evidenceRecord === "with_gaps";
  const items: KeyValueItem[] = [
    ...(code === null ? [] : [{ id: "code", label: t.code, value: code }]),
    { id: "requested", label: t.submittedAt, value: zagreb(p.requestedAt) },
    { id: "due", label: t.dueAt, value: zagreb(p.dueAt) },
    { id: "signed", label: t.signingStarted, value: zagreb(p.signedAt) },
    { id: "version", label: t.assignmentVersion, value: String(p.assignmentVersion) },
    { id: "revision", label: t.revision, value: String(p.revision) },
    { id: "record", label: t.record, value: t.records[p.evidenceRecord] },
    {
      id: "fingerprint", label: t.fingerprint,
      // Design alignment 27. 11. 2026. (A5): no digest for people; the copy button, the note and the notices stay.
      value: <><Fingerprint value={p.artifactSha256} showDigest={false} /><span className="receipt__note">{t.fingerprintNote}</span></>,
    },
  ];
  return (
    <div className="receipt">
      <p className="receipt__state">
        <StateTag state="submitted" />
        {p.afterDeadline && <StateTag state="late" />}
        {gaps && <StateTag state="gap" />}
      </p>
      {p.afterDeadline && <p role="note">{t.late}</p>}
      <KeyValueList items={items} />
      <UtcDetails rows={[[t.submittedAt, p.requestedAt], [t.dueAt, p.dueAt], [t.signingStarted, p.signedAt]]} />
      {summaryHref !== undefined && <p><a className={styles.link} href={summaryHref}>{t.summary}</a></p>}
      <p>{t.signatureNote}</p>
    </div>
  );
}
