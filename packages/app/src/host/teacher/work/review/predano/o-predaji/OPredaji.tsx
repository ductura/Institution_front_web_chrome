"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Dialog } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { readTeacherConfirmationCode } from "@/client/confirmation-code";
import { readTeacherWorkReceiptPdf, type ReceiptPdfRead, type SubmissionsCall } from "@/client/teacher-submissions";
import { readTeacherWorkReceipt } from "@/client/teacher-work";
import { downloadBlob } from "@/components/editor/EarlierDraft";

import { receiptView, zonedTime, type ReceiptInput } from "../../../../n07/model";
import { loadVersions, type N11Port, type N11Version } from "../../../../n11/model";
import { oPredajiMessages as text } from "./messages.hr";
import { revisionHref, timeline, versionRows, type VersionRow } from "./model";
import styles from "./o-predaji.module.css";

export type OPredajiProps = {
  readonly documentId: string;
  /** Reading mode of the work ("Cijeli rad", "Čitaj"). */
  readonly workHref: string;
  /** Comparison mode ("Usporedi", "Usporedba"). */
  readonly compareHref: string;
  /** Replay as its own mode; the existing replay page is not touched. */
  readonly replayHref: string;
  /** Mentor view, when the shell has one. */
  readonly mentorHref?: string;
  /** The submitted versions come from the N-11 port. */
  readonly port: N11Port;
  /** Public check links are made from a path; the shell knows the base. */
  readonly verifyHref: (path: string) => string;
  /** "Prilozi i izjava": the shell passes AiDeclarationSection and MentorAttachments here. */
  readonly attachments?: ReactNode;
  /** Optional text export of the work ("Tekst rada" and "Preuzmi rad"); hidden when absent. */
  readonly exportText?: () => Promise<ReceiptPdfRead>;
  readonly current?: () => boolean;
  /** Test seam for the receipt PDF; the real read by default. */
  readonly loadPdf?: (documentId: string) => Promise<ReceiptPdfRead>;
};

const realPdf = (documentId: string): Promise<ReceiptPdfRead> => readTeacherWorkReceiptPdf(createApi() as unknown as SubmissionsCall, documentId);
const always = (): boolean => true;

/** The rail card of the package: status, date and the timeline of submitted versions. */
export function PredajaCard({ rows, when, late, hrefFor }: { rows: readonly VersionRow[]; when: string | null; late: boolean; hrefFor: (r: VersionRow) => string }) {
  return (
    <aside className={styles.card} aria-label={text.railTitle}>
      <h2>{text.railTitle}</h2>
      <p><b>{late ? text.railLate : text.railStatus}</b>{when !== null && <span className={styles.fine}> {when}</span>}</p>
      <ol className={styles.timeline} aria-label={text.railTimeline}>
        {timeline(rows).map((r) => <li key={r.revision}><a className={styles.link} href={hrefFor(r)}>{text.versionAt(r.revision, r.when)}</a></li>)}
      </ol>
    </aside>
  );
}

export default function OPredaji({ documentId, workHref, compareHref, replayHref, mentorHref, port, verifyHref, attachments, exportText, current = always, loadPdf = realPdf }: OPredajiProps) {
  const [attempt, setAttempt] = useState(0);
  const [input, setInput] = useState<ReceiptInput>(null);
  const [code, setCode] = useState<string | null>(null);
  const [versions, setVersions] = useState<readonly N11Version[]>([]);
  const [downloads, setDownloads] = useState(false);
  const [views, setViews] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ readonly text: string; readonly error: boolean } | null>(null);
  const here = `${workHref}/predaja`;

  useEffect(() => {
    let active = true;
    void readTeacherWorkReceipt(documentId, () => active && current()).then((read) => {
      if (!active || !current()) return;
      if (read.kind === "signedOut") goToSignIn(here);
      setInput(read);
    });
    return () => { active = false; };
  }, [documentId, here, attempt, current]);

  const signed = input?.kind === "ready" && input.submission.kind === "potvrdeno" ? input : null;
  const assignmentId = signed?.assignmentId;
  const studentId = signed?.studentId;
  useEffect(() => {
    setCode(null);
    if (assignmentId === undefined || studentId === undefined) return;
    let active = true;
    void readTeacherConfirmationCode(createApi(), assignmentId, studentId).then((read) => {
      if (active && current()) setCode(read.kind === "ok" ? read.code : null);
    });
    return () => { active = false; };
  }, [assignmentId, studentId, current]);

  useEffect(() => {
    let active = true;
    void loadVersions(port, documentId).then((read) => { if (active && read.kind === "ready") setVersions(read.versions); });
    return () => { active = false; };
  }, [port, documentId, attempt]);

  const view = receiptView(input, code);
  const rows = versionRows(versions);
  const retry = (): void => { setInput(null); setAttempt((n) => n + 1); };
  const say = (message: string, error = false): void => setNote({ text: message, error });

  const save = async (read: () => Promise<ReceiptPdfRead>, ok: string, missing: string, failed: string): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const outcome = await read();
    setBusy(false);
    if (!current()) return;
    if (outcome.kind === "session-expired") return goToSignIn(here);
    if (outcome.kind === "notFound") return say(missing, true);
    if (outcome.kind === "failed") return say(failed, true);
    try { downloadBlob(outcome.blob, outcome.filename); say(ok); } catch { say(failed, true); }
  };
  const savePdf = (): Promise<void> => save(() => loadPdf(documentId), text.pdfSaved, text.pdfNotFound, text.pdfFailed);
  const copy = (hex: string): void => {
    void navigator.clipboard.writeText(hex).then(() => say(text.copied), () => say(text.copyFailed, true));
  };

  return (
    <article className={styles.sheet} aria-label={text.region}>
      <div className={styles.eyebrow}><em aria-hidden="true" />{text.eyebrow}</div>
      <h1 className={styles.title}>{text.title}</h1>
      {view.kind === "loading" && <p role="status" className={styles.fine}>{text.loading}</p>}
      {view.kind === "error" && <div role="alert"><p>{text.error}</p><button type="button" className={styles.btn} onClick={retry}>{text.retry}</button></div>}
      {view.kind === "notFound" && <p>{text.notFound}</p>}
      {view.kind === "notSubmitted" && <p>{view.body}</p>}
      {view.kind === "pending" && (
        <>
          <h2>{view.title}</h2>
          <p role="status">{view.body}</p>
          <dl className={styles.details}>{view.rows.map((r) => <div key={r.id}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>
          <button type="button" className={styles.btn} onClick={retry}>{text.check}</button>
        </>
      )}
      {view.kind === "submitted" && (
        <>
          <h2>{view.title}</h2>
          {signed?.studentName != null && <p className={styles.fine}>{text.studentLabel}: {signed.studentName}</p>}
          <dl className={styles.details}>{view.rows.map((r) => <div key={r.id}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>
          <details>
            <summary>{text.utc}</summary>
            <p className={styles.mono}>{view.utc.map((r) => <span key={r.id}>{r.label} {r.value}<br /></span>)}</p>
          </details>
          <h3>{text.fingerprintTitle}</h3>
          <p className={styles.mono}>{view.groups}</p>
          <p className={styles.fine}>{text.fingerprintNote}</p>
          <p className={styles.fine}>{text.record}: {view.record}</p>
          <div className={styles.row}>
            <button type="button" className={styles.btn} onClick={() => copy(view.fingerprint)}>{text.codeCopy}</button>
            <button type="button" className={styles.btn} disabled={busy} onClick={() => void savePdf()}>{busy ? text.pdfLoading : text.download}</button>
            {exportText !== undefined && <button type="button" className={styles.btn} disabled={busy} onClick={() => void save(exportText, text.workSaved, text.workNotFound, text.workFailed)}>{text.downloadWork}</button>}
            <button type="button" className={styles.btn} onClick={() => setDownloads(true)}>{text.downloadsOpen}</button>
          </div>
          <p className={styles.fine}>{text.verifyNote}</p>
          {view.verifyPath !== null && <a className={styles.link} href={verifyHref(view.verifyPath)}>{text.verifyLink}</a>}
        </>
      )}
      {note !== null && <p role={note.error ? "alert" : "status"} className={styles.fine}>{note.text}</p>}

      {attachments !== undefined && <section className={styles.section}><h2>{text.attachments}</h2>{attachments}</section>}

      <section className={styles.section}>
        <h2>{text.versions}</h2>
        {rows.length === 0 ? <p className={styles.fine}>{text.noVersions}</p> : (
          <ul className={styles.records}>
            {rows.map((r) => (
              <li key={r.revision}>
                <span>{text.versionAt(r.revision, r.when)}{r.latest ? `, ${text.current.toLowerCase()}` : ""}</span>
                {r.latest
                  ? <a className={styles.link} href={workHref}>{text.read}</a>
                  : <a className={styles.link} href={revisionHref(compareHref, r.revision)}>{text.compare}</a>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={styles.row}>
        <button type="button" className={styles.btn} onClick={() => setViews(true)}>{text.viewsOpen}</button>
        {mentorHref !== undefined && <a className={styles.link} href={mentorHref}>{text.viewMentor}</a>}
        <a className={styles.link} href={replayHref}>{text.viewReplay}</a>
      </div>
      {rows.length > 0 && view.kind === "submitted" && signed?.submission.kind === "potvrdeno" && (
        <div className={styles.railWrap}>
          <PredajaCard rows={rows} when={zonedTime(signed.submission.receipt.payload.requestedAt)} late={signed.submission.receipt.payload.afterDeadline}
            hrefFor={(r) => (r.latest ? workHref : revisionHref(compareHref, r.revision))} />
        </div>
      )}

      <Dialog open={downloads} title={text.downloadsTitle} onClose={() => setDownloads(false)} actions={<button type="button" className={styles.btn} onClick={() => setDownloads(false)}>{text.close}</button>}>
        <div className={styles.list}>
          {exportText !== undefined && <button type="button" disabled={busy} onClick={() => void save(exportText, text.workSaved, text.workNotFound, text.workFailed)}><span>{text.downloadsText}</span><small>{text.downloadsTextNote}</small></button>}
          {view.kind === "submitted" && <button type="button" disabled={busy} onClick={() => void savePdf()}><span>{text.downloadsProof}</span><small>{text.downloadsProofNote}</small></button>}
          <button type="button" onClick={() => window.print()}><span>{text.downloadsPrint}</span><small>{text.downloadsPrintNote}</small></button>
        </div>
      </Dialog>
      <Dialog open={views} title={text.viewsTitle} onClose={() => setViews(false)} actions={<button type="button" className={styles.btn} onClick={() => setViews(false)}>{text.close}</button>}>
        <nav className={styles.list} aria-label={text.views}>
          <a href={workHref}>{text.viewFull}</a>
          <a href={compareHref}>{text.viewCompare}</a>
          <a href={here} aria-current="page">{text.viewReceipt}</a>
          {mentorHref !== undefined && <a href={mentorHref}>{text.viewMentor}</a>}
          <a href={replayHref}>{text.viewReplay}</a>
        </nav>
        <p className={styles.fine}>{text.replayNote}</p>
      </Dialog>
    </article>
  );
}
