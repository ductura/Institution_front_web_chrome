"use client";

import { LinkArrow, StepDetails, StepMono, StepQr, ToastRegion, useToasts } from "@ductura/ui";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { watchSessionEnd, type SessionWatch } from "../../../../../../../src/client/session-end";
import { browserMarkStore, currentSession } from "../../../../../../../src/client/session-marks";
import type { UnconfirmedReceipt } from "../../../../../../../src/client/unconfirmed-receipt";
import type { ReceiptRead } from "../../../../../../../src/components/predaja/ReceiptPanel";
import { createApi, goToSignIn } from "../../../../../../../src/client/api";
import { downloadBlob } from "../../../../../../../src/components/editor/EarlierDraft";
import { qrPath } from "../../../account/qr";
import { verifyHref } from "../../../public/verify/model";
import { LoadAlert } from "../../../states/States";
import ReceiptLogCheck from "../../evidence/ReceiptLogCheck";
import PortfolioExport from "../../portfolio/PortfolioExport";
import type { PortfolioPort } from "../../portfolio/model";
import { browserPortfolioPort } from "../../portfolio/port";
import { ICONS } from "../../look/Look";
import look from "../../look/look.module.css";
import { cx, FlowDuo, FlowLoading, FlowNote, FlowPart, FlowStep, useFlowWork } from "../steps/Flow";
import flow from "../steps/flow.module.css";
import StepLink from "../steps/StepLink";
import type { LengthNotice } from "../../../../../../../src/components/editor/submission-rehearsal/word-range";
import { LengthNote } from "../length/LengthNote";
import { isFingerprint, receiptPath, receiptView, unconfirmedView, type Row } from "./model";
import { useReceiptWords, type ReceiptWords } from "../receipt-words";
import { receiptPdf, type PdfOutcome } from "./pdf";
import styles from "./Receipt.module.css";

export type ReceiptScreenProps = {
  readonly read: ReceiptRead;
  readonly retryHref: string;
  /** A repeated read of the receipt; without it the page is opened again at `retryHref`. */
  readonly onRetry?: () => void;
  /** Where a work without a receipt goes on (the workspace). */
  readonly workHref: string;
  readonly homeHref: string;
  /** The public check /provjera under the base (WEB-2111); without it the section says the check is not available. */
  readonly checkHref?: string;
  /** The process summary (PD-1) of the submitted work, a section with the id `sb-sum-h`; without it the page says it is unavailable. */
  readonly summary?: ReactNode;
  /** NF-3 PR-11: the lines of "Što je predano" (given.ts); without them the block is not shown. */
  readonly given?: readonly string[];
  /** OS-2: the gaps of the submitted record with their times (given.ts); without them only the receipt's own sentence stands. */
  readonly gapLines?: readonly string[];
  /** NF-3 PR-12: the receipt's PDF (student.receipt-pdf.get); the real read by default. */
  readonly loadPdf?: (assignmentId: string) => Promise<PdfOutcome>;
  /** The kind of work, the tag beside the title, when the server names it. */
  readonly kind?: string;
  /** S-08: the server's confirmation code of a signed receipt; null or absent shows no row (K3, unread). */
  readonly code?: string | null;
  /** The work's deadline (the later of the task's and an extension), for the "Rok" row of a receipt that waits for signing. */
  readonly dueAt?: string | null;
  /** R-203: the receipt of a submission that waits only because its record could not be confirmed. */
  readonly unconfirmed?: UnconfirmedReceipt | null;
  /** The list of submitted versions for "Izvoz za portfelj"; made only when the section is opened. */
  readonly portfolioPort?: () => PortfolioPort;
  /** The latest submission event is a withdrawal: the withdrawal notice below says so, so "no receipt, not submitted" must not be added to it. */
  readonly withdrawn?: boolean;
  /** IDE-F3-WEB-PREDAJA-BLOK: the server's word range warnings of the submission just made; none on a later visit. */
  readonly length?: readonly LengthNotice[];
};

const main = cx(look.btn, look.main);

/** The receipt as a document: what it stands for, its facts large and small, and what is under them. */
function Receipt({ t, rows, children }: { t: ReceiptWords["receipt"]; rows: readonly Row[]; children?: ReactNode }) {
  const { course, title } = useFlowWork();
  return (
    <div className={cx(flow.sheet, styles.receipt)}>
      <p className={flow.fineprint}>{t.panelTitle}</p>
      {title !== "" && <h2>{title}</h2>}
      {course !== "" && <p>{course}</p>}
      <dl>
        {rows.map(({ id, label, value }) => (
          <div key={id} data-field={id}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      {children}
    </div>
  );
}

function Utc({ t, rows }: { t: ReceiptWords["receipt"]; rows: readonly Row[] }) {
  return (
    <StepDetails summary={t.utc}>
      <StepMono>{rows.map((r, i) => <span key={r.id}>{i > 0 && <br />}{`${r.label} ${r.value}`}</span>)}</StepMono>
    </StepDetails>
  );
}

const realPdf = (assignmentId: string) => receiptPdf(createApi(), assignmentId);

/**
 * NF-3 PR-12 (E-11a): "Sačuvaj potvrdu", one section with the one record the student saves in the
 * pilot, the PDF with the QR code (answer 1: no package for the registrar, no portable record).
 */
function SaveReceipt({ t, assignmentId, loadPdf }: { t: ReceiptWords["receipt"]; assignmentId: string; loadPdf: (assignmentId: string) => Promise<PdfOutcome> }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // A new submission remounts this section, even for the same assignment and text.
  const session = useRef<SessionWatch | null>(null);
  const pending = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    const leave = () => {
      pending.current = null;
      setBusy(false);
    };
    const watcher = watchSessionEnd(currentSession(browserMarkStore()), leave);
    session.current = watcher;
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", leave);
    return () => {
      pending.current = null;
      session.current = null;
      watcher.close();
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", leave);
    };
  }, []);
  const allowed = () => session.current?.ended() === false && !document.hidden;
  const run = async () => {
    if (pending.current !== null || !allowed()) return;
    const request = Symbol();
    pending.current = request;
    setBusy(true);
    setFailed(false);
    const outcome = await loadPdf(assignmentId);
    if (pending.current !== request || !allowed()) return;
    pending.current = null;
    setBusy(false);
    if (outcome.kind === "signedOut") return goToSignIn(window.location.pathname);
    if (outcome.kind === "failed") return setFailed(true);
    try { downloadBlob(outcome.blob, outcome.filename); } catch { setFailed(true); }
  };
  return (
    <section className={flow.block} id="sb-save">
      <h2>{t.saveTitle}</h2>
      <p>{t.saveLead}</p>
      <p>{t.saveCheck}</p>
      {failed && <p role="alert">{t.downloadFailed}</p>}
      <StepLink className={main} href="#potvrda" aria-disabled={busy || undefined} onClick={() => { if (!busy) void run(); }}>{busy ? t.pdfLoading : t.pdf}</StepLink>
    </section>
  );
}

/** S-08 K1, K2: the SHA-256 string is not shown; the note and the button that copies it stay. */
function CopyFingerprint({ t, value, show }: { t: ReceiptWords["receipt"]; value: string; show: (text: string) => void }) {
  if (!isFingerprint(value)) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); show(t.copiedToast); } catch { show(t.copyFailed); }
  };
  return (
    <section className={flow.block}>
      <h2>{t.fingerprintTitle}</h2>
      <p>{t.fingerprintNote}</p>
      <button type="button" className={look.btn} onClick={() => { void copy(); }}>{t.copy}</button>
    </section>
  );
}

/** The title of the page already says it in words. */
function Stamp({ t, at, late }: { t: ReceiptWords["receipt"]; at: string; late: boolean }) {
  return <div className={look.stamp} aria-hidden="true">{t.stamp}<small>{at}{late ? `, ${t.stampLate}` : ""}</small></div>;
}

/** "Izvoz za portfelj" on this page; after sign-in the student comes back to this receipt (`here`). */
function Portfolio({ title, make, here }: { title: string; make: () => PortfolioPort; here: string }) {
  const [port] = useState(make);
  return <FlowPart id="sb-portfolio" title={title}><PortfolioExport port={port} here={here} /></FlowPart>;
}

/** E-11 in every variant of the prototype; "Predano" only with the signed receipt (B-6). */
export default function ReceiptScreen({
  read, retryHref, onRetry, workHref, homeHref, checkHref, summary, kind, given, gapLines = [], code = null, dueAt = null, loadPdf = realPdf, portfolioPort = browserPortfolioPort, withdrawn = false, length = [], unconfirmed = null,
}: ReceiptScreenProps) {
  const [open, setOpen] = useState(false);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  // NF-3 PR-11, PR-18 (R-67): the opened summary is brought into view and its title takes the focus.
  useEffect(() => {
    if (!open) return;
    const heading = document.getElementById("sb-sum-h");
    if (heading === null) return;
    heading.setAttribute("tabindex", "-1");
    heading.scrollIntoView?.({ block: "center" });
    heading.focus();
  }, [open]);
  const { toasts, show, dismiss } = useToasts();
  const words = useReceiptWords();
  if (words === null) return null;
  const t = words.receipt;
  const view = receiptView(read, code, dueAt, words);
  const home = <a className={look.link} href={homeHref}>{t.home}</a>;
  if (view.kind === "loading") return <FlowLoading title={t.panelTitle} message={t.loading} current={5} />;
  if (view.kind === "error") {
    return (
      <FlowStep title={t.panelTitle} current={5}><FlowNote>
        {/* S-08 K5: the frame in the error colour, "Pokušaj ponovno" an underlined link under it. */}
        <LoadAlert body={t.error} retry={onRetry ? { label: t.retry, onRetry } : { label: t.retry, href: retryHref }} />
      </FlowNote></FlowStep>
    );
  }
  if (view.kind === "none") {
    return (
      <FlowStep title={t.panelTitle}><FlowNote>
        {!withdrawn && <p>{t.empty}</p>}
        <StepLink className={main} href={workHref}>{t.toWork}<LinkArrow /></StepLink>
      </FlowNote></FlowStep>
    );
  }
  if (view.kind === "ceka" && unconfirmed !== null) {
    const signed = unconfirmedView(unconfirmed, words);
    return (
      <FlowStep title={signed.title} tag={kind} current={5}>
        <FlowDuo paper={(
          <Receipt t={t} rows={signed.rows}>
            <p>{t.unconfirmed}</p>
            <div className={styles.foot}><p>{t.unconfirmedCheck}</p><Stamp t={t} at={signed.at} late={signed.afterDeadline} /></div>
          </Receipt>
        )}>
          <CopyFingerprint t={t} value={signed.fingerprint} show={show} />
          <div className={flow.block}>
            <Utc t={t} rows={signed.utc} />
            <div className={look.under}><StepLink className={look.link} href={workHref}>{t.toWork}</StepLink>{home}</div>
          </div>
        </FlowDuo>
        <ToastRegion toasts={toasts} onDismiss={dismiss} label={t.toastLabel} closeLabel={t.toastClose} />
      </FlowStep>
    );
  }
  if (view.kind === "ceka") {
    return (
      <FlowStep title={view.title} tag={kind} current={5}>
        <FlowDuo paper={<Receipt t={t} rows={view.rows} />}>
          <p role="status">{view.lead}</p>
          {/* With `onRetry` the link reads again: following it to this same address would read nothing. */}
          <StepLink className={main} href={retryHref} onClick={onRetry}>{t.check}</StepLink>
          <div className={look.under}><StepLink className={look.link} href={workHref}>{t.toWork}</StepLink>{home}</div>
        </FlowDuo>
      </FlowStep>
    );
  }
  const submissionId = read.kind === "potvrdeno" ? read.receipt.payload.submissionId : "";
  const assignmentId = read.kind === "potvrdeno" ? read.receipt.payload.assignmentId : "";
  const here = read.kind === "potvrdeno" ? receiptPath(read.receipt.payload.assignmentId) : "/";
  const copyable = isFingerprint(view.fingerprint);
  // The printed receipt has to lead to the check too, so the link is absolute.
  const qr = checkHref === undefined || !copyable || submissionId === ""
    ? undefined
    : qrPath(new URL(verifyHref(checkHref, submissionId, view.fingerprint), window.location.origin).href);
  const paper = (
    <Receipt t={t} rows={view.rows}>
      {given !== undefined && (
        <section id="sb-given">
          <h3>{t.givenTitle}</h3>
          <ul>{given.map((line) => <li key={line}>{line}</li>)}</ul>
        </section>
      )}
      {view.gaps && <p>{t.gaps}</p>}
      {gapLines.length > 0 && (
        <section id="sb-gaps">
          <h3>{t.gapsTitle}</h3>
          <ul>{gapLines.map((line, i) => <li key={i}>{line}</li>)}</ul>
        </section>
      )}
      <div className={styles.foot}>
        <StepQr code={qr} label={qr === undefined ? undefined : t.qrRealLabel}>{qr === undefined ? t.qrNote : t.qrRealNote}</StepQr>
        <Stamp t={t} at={view.at} late={view.afterDeadline} />
      </div>
    </Receipt>
  );
  return (
    <>
      <FlowStep title={view.title} tag={kind} current={5}>
        <FlowDuo paper={paper}>
          {length.map((notice) => <LengthNote key={notice.kind} notice={notice} />)}
          <SaveReceipt t={t} key={submissionId} assignmentId={assignmentId} loadPdf={loadPdf} />
          <section className={flow.block}>
            <h2>{t.verifyTitle}</h2>
            <p>{t.verifyLead}</p>
            <p>{t.verifyScope}</p>
            {checkHref === undefined
              ? <p role="note">{t.verifyUnavailable}</p>
              : <StepLink className={look.btn} href={verifyHref(checkHref, submissionId, view.fingerprint)}>{t.verifyOpen}{ICONS.arrow}</StepLink>}
          </section>
          <CopyFingerprint t={t} value={view.fingerprint} show={show} />
          <div className={flow.block}>
            <Utc t={t} rows={view.utc} />
            <div className={look.under}>
              <button type="button" className={look.link} aria-expanded={open} aria-controls="sb-sum-h" onClick={() => setOpen(!open)}>
                {open ? t.closeSummary : t.openSummary}
              </button>
              <StepLink className={look.link} href="#potvrda" aria-expanded={portfolioOpen} aria-controls="sb-portfolio" onClick={() => setPortfolioOpen(!portfolioOpen)}>
                {portfolioOpen ? t.portfolioClose : t.portfolioOpen}
              </StepLink>
              {home}
            </div>
            <p className={open ? "meta" : "visually-hidden"} role="status">{open ? t.summaryOpened : ""}</p>
          </div>
        </FlowDuo>
        <ToastRegion toasts={toasts} onDismiss={dismiss} label={t.toastLabel} closeLabel={t.toastClose} />
      </FlowStep>
      {portfolioOpen && <Portfolio title={t.portfolioOpen} make={portfolioPort} here={here} />}
      {open && (summary ?? (
        <FlowPart id="sb-sum-h" title={t.summaryOpenedTitle} tag={kind}>
          <p role="status">{t.summaryUnavailable}</p>
        </FlowPart>
      ))}
      {read.kind === "potvrdeno" && <div className={cx(flow.twin, flow.checks)}><ReceiptLogCheck receipt={read.receipt} /></div>}
    </>
  );
}
