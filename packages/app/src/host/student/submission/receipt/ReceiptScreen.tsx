"use client";

import {
  Button, LinkArrow, StepActions, StepDetails, StepLoading, StepMono, StepNav, StepQr, StepSection, StepSub, ToastRegion, useToasts,
} from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import layout from "./Receipt.module.css";
import type { ReceiptRead } from "../../../../../../../src/components/predaja/ReceiptPanel";
import { createApi, goToSignIn } from "../../../../../../../src/client/api";
import { downloadBlob } from "../../../../../../../src/components/editor/EarlierDraft";
import { verifyHref } from "../../../public/verify/model";
import { LoadAlert } from "../../../states/States";
import ReceiptLogCheck from "../../evidence/ReceiptLogCheck";
import PortfolioExport from "../../portfolio/PortfolioExport";
import type { PortfolioPort } from "../../portfolio/model";
import { browserPortfolioPort } from "../../portfolio/port";
import StepLink from "../steps/StepLink";
import type { LengthNotice } from "../../../../../../../src/components/editor/submission-rehearsal/word-range";
import { LengthNote } from "../length/LengthNote";
import { isFingerprint, receiptPath, receiptView, type Row } from "./model";
import { receiptText as t } from "./messages.hr";
import { receiptPdf, type PdfOutcome } from "./pdf";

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
  /** The process summary (PD-1) of the submitted work, a panel with the id `sb-sum-h`; without it the panel says it is unavailable. */
  readonly summary?: ReactNode;
  /** NF-3 PR-11: the lines of "Što je predano" (given.ts); without them the block is not shown. */
  readonly given?: readonly string[];
  /** NF-3 PR-12: the receipt's PDF (student.receipt-pdf.get); the real read by default. */
  readonly loadPdf?: (assignmentId: string) => Promise<PdfOutcome>;
  /** The kind of work, the tag beside the title, when the server names it. */
  readonly kind?: string;
  /** S-08: the server's confirmation code of a signed receipt; null or absent shows no row (K3, unread). */
  readonly code?: string | null;
  /** The work's deadline (the later of the task's and an extension), for the "Rok" row of a receipt that waits for signing. */
  readonly dueAt?: string | null;
  /** The list of submitted versions for "Izvoz za portfelj"; made only when the section is opened. */
  readonly portfolioPort?: () => PortfolioPort;
  /** The latest submission event is a withdrawal: the withdrawal notice below says so, so "no receipt, not submitted" must not be added to it. */
  readonly withdrawn?: boolean;
  /** IDE-F3-WEB-PREDAJA-BLOK: the server's word range warnings of the submission just made; none on a later visit. */
  readonly length?: readonly LengthNotice[];
};

function ReceiptSection({ id = "sb-h", title, tag, busy, level = 1, children }: {
  id?: string; title: string; tag?: ReactNode; busy?: boolean; level?: 1 | 2; children: ReactNode;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <section className={layout.section} aria-labelledby={id} aria-busy={busy || undefined}>
      <header><Heading id={id}>{title}</Heading>{tag && <span>{tag}</span>}</header>
      {children}
    </section>
  );
}

const kvs = (rows: readonly Row[]) => (
  <dl className={layout.facts}>
    {rows.map(({ id, label, value }) => (
      <div key={id} data-field={id}><dt>{label}</dt><dd>{value}</dd></div>
    ))}
  </dl>
);

function Utc({ rows }: { rows: readonly Row[] }) {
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
function SaveReceipt({ assignmentId, loadPdf }: { assignmentId: string; loadPdf: (assignmentId: string) => Promise<PdfOutcome> }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async () => {
    setBusy(true);
    setFailed(false);
    const outcome = await loadPdf(assignmentId);
    setBusy(false);
    if (outcome.kind === "signedOut") return goToSignIn(window.location.pathname);
    if (outcome.kind === "failed") return setFailed(true);
    try { downloadBlob(outcome.blob, outcome.filename); } catch { setFailed(true); }
  };
  return (
    <section className={layout.save} id="sb-save">
      <h2>{t.saveTitle}</h2>
      <p className="note">{t.saveLead}</p>
      {failed && <p className="note" role="alert">{t.downloadFailed}</p>}
      <StepLink href="#potvrda" aria-disabled={busy || undefined} onClick={() => { if (!busy) void run(); }}>{busy ? t.pdfLoading : t.pdf}</StepLink>
    </section>
  );
}

/** "Izvoz za portfelj" on this page; after sign-in the student comes back to this receipt (`here`). */
function Portfolio({ make, here }: { make: () => PortfolioPort; here: string }) {
  const [port] = useState(make);
  return <ReceiptSection id="sb-portfolio" level={2} title={t.portfolioOpen}><PortfolioExport port={port} here={here} /></ReceiptSection>;
}

/** E-11 in every variant of the prototype; "Predano" only with the signed receipt (B-6). */
export default function ReceiptScreen({
  read, retryHref, onRetry, workHref, homeHref, checkHref, summary, kind, given, code = null, dueAt = null, loadPdf = realPdf, portfolioPort = browserPortfolioPort, withdrawn = false, length = [],
}: ReceiptScreenProps) {
  const [open, setOpen] = useState(false);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  // NF-3 PR-11, PR-18 (R-67): the opened summary is brought into view and its title takes the focus.
  useEffect(() => {
    if (!open) return;
    const heading = document.getElementById("sb-sum-h");
    if (heading === null) return;
    heading.setAttribute("tabindex", "-1");
    heading.scrollIntoView?.({ block: "start" });
    heading.focus();
  }, [open]);
  const { toasts, show, dismiss } = useToasts();
  const view = receiptView(read, code, dueAt);
  const home = <StepActions><LinkButton href={homeHref}>{t.home}</LinkButton></StepActions>;
  if (view.kind === "loading") return <ReceiptSection title={t.panelTitle} busy><StepLoading message={t.loading} /></ReceiptSection>;
  if (view.kind === "error") {
    return (
      <ReceiptSection title={t.panelTitle}>
        {/* S-08 K5: the frame in the error colour, "Pokušaj ponovno" an underlined link under it. */}
        <LoadAlert body={t.error} retry={onRetry ? { label: t.retry, onRetry } : { label: t.retry, href: retryHref }} />
      </ReceiptSection>
    );
  }
  if (view.kind === "none") {
    return (
      <ReceiptSection title={t.panelTitle}>
        {!withdrawn && <p className="note">{t.empty}</p>}
        <StepLink href={workHref}>{t.toWork}<LinkArrow /></StepLink>
      </ReceiptSection>
    );
  }
  if (view.kind === "ceka") {
    return (
      <>
        <div><StepNav current={5} /></div>
        <ReceiptSection title={view.title} tag={kind}>
          <p className="note" role="status">{view.lead}</p>
          {kvs(view.rows)}
          {/* With `onRetry` the link reads again: following it to this same address would read nothing. */}
          <StepLink href={retryHref} onClick={onRetry}>{t.check}</StepLink>
          <StepLink href={workHref}>{t.toWork}<LinkArrow /></StepLink>
          {home}
        </ReceiptSection>
      </>
    );
  }
  const submissionId = read.kind === "potvrdeno" ? read.receipt.payload.submissionId : "";
  const assignmentId = read.kind === "potvrdeno" ? read.receipt.payload.assignmentId : "";
  const here = read.kind === "potvrdeno" ? receiptPath(read.receipt.payload.assignmentId) : "/";
  const copy = async () => {
    try { await navigator.clipboard.writeText(view.fingerprint); show(t.copiedToast); } catch { show(t.copyFailed); }
  };
  const copyable = isFingerprint(view.fingerprint);
  return (
    <>
      <div><StepNav current={5} /></div>
      <ReceiptSection title={view.title} tag={kind}>
        {length.map((notice) => <LengthNote key={notice.kind} notice={notice} />)}
        {kvs(view.rows)}
        <Utc rows={view.utc} />
        <SaveReceipt assignmentId={assignmentId} loadPdf={loadPdf} />
        {/* S-08 K1, K2: the SHA-256 string is not shown; the note and the button that copies it stay. */}
        {copyable && (
          <>
            <StepSub>{t.fingerprintTitle}</StepSub>
            <p className="meta">{t.fingerprintNote}</p>
            <StepActions><Button tone="secondary" onClick={() => { void copy(); }}>{t.copy}</Button></StepActions>
          </>
        )}
        {given !== undefined && (
          <StepSection id="sb-given" label={t.givenTitle} heading>
            <ul className="facts">{given.map((line) => <li key={line}>{line}</li>)}</ul>
          </StepSection>
        )}
        {view.gaps && <p className="note">{t.gaps}</p>}
        <StepLink href="#potvrda" aria-expanded={open} aria-controls="sb-sum-h" onClick={() => setOpen(!open)}>
          {open ? t.closeSummary : t.openSummary}
        </StepLink>
        <p className={open ? "meta" : "visually-hidden"} role="status">{open ? t.summaryOpened : ""}</p>
        <p className="note">{t.verifyLead}</p>
        {checkHref === undefined
          ? <p className="note" role="note">{t.verifyUnavailable}</p>
          : <StepLink href={verifyHref(checkHref, submissionId, view.fingerprint)}>{t.verifyTitle}<LinkArrow /></StepLink>}
        <StepQr>{t.qrNote}</StepQr>
        {read.kind === "potvrdeno" && <ReceiptLogCheck receipt={read.receipt} />}
        <StepLink href="#potvrda" aria-expanded={portfolioOpen} aria-controls="sb-portfolio" onClick={() => setPortfolioOpen(!portfolioOpen)}>
          {portfolioOpen ? t.portfolioClose : t.portfolioOpen}
        </StepLink>
        {home}
        <ToastRegion toasts={toasts} onDismiss={dismiss} label={t.toastLabel} closeLabel={t.toastClose} />
      </ReceiptSection>
      {portfolioOpen && <Portfolio make={portfolioPort} here={here} />}
      {open && <div className={layout.summary}>{summary ?? (
        <ReceiptSection id="sb-sum-h" level={2} title={t.summaryOpenedTitle} tag={kind}>
          <p className="note" role="status">{t.summaryUnavailable}</p>
        </ReceiptSection>
      )}</div>}
    </>
  );
}

/** "Na početnu": a secondary button that is a link (the prototype's `data-go="pocetna"`). */
function LinkButton({ href, children }: { href: string; children: ReactNode }) {
  return <a className="btn secondary" href={href}>{children}</a>;
}
