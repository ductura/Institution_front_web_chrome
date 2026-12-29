"use client";

import { Button, Card, Details, LinkArrow, PageFrame, PageState } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { createApi, goToSignIn } from "@/client/api";
import { readTeacherConfirmationCode } from "@/client/confirmation-code";
import { readTeacherWorkReceiptPdf, type ReceiptPdfRead } from "@/client/teacher-submissions";
import { readTeacherWorkReceipt } from "@/client/teacher-work";
import { appHref } from "@/components/shell/nav";
import { useProcessSummary } from "@/components/teacher/SummaryCard";

import { downloadBlob } from "@/components/editor/EarlierDraft";

import { useHost } from "../../context";
import { SubmissionRules } from "../../shared/SubmissionRules";
import AiDeclarationSection from "../ai-declaration/AiDeclarationSection";
import { MentorAttachments } from "../../editor/attachments";
import { MentorDrawings } from "../../editor/drawings";
import { FallbackPanel, PreSubmitPanel } from "../pre-submit/PreSubmitPanel";
import { showFallback } from "../pre-submit/model";
import { RevisionSection } from "../revision";
import { PracticeNotice } from "../submissions/grade/GradeGate";
import { TeacherToastRegion, useTeacherToasts } from "../toast";
import { fallbackKey, isSubmittedRead, qrCells, receiptView, type ReceiptInput, type ReceiptView, type Row } from "./model";
import { n07Messages as text } from "./messages.hr";
import { readWorkPractice } from "./practice";
import { workFrameMessages as missing } from "../n06/messages.hr";
import { useTaskCrumb } from "../n06/task-context";
import stack from "../work/card-stack.module.css";
import { Kv, StateBlock, workPageStyles as styles } from "../../shared/work-page/WorkPage";

const rows = (list: readonly Row[]) => list.map(({ id, label, value }) => <Kv key={id} label={label}>{value}</Kv>);

/** The prototype's `qr()` sample: finder squares and the data cells, hidden from assistive technology. */
function QrSample({ hex }: { hex: string }) {
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <path d={`M${x} ${y}h7v7h-7z M${x + 1} ${y + 1}v5h5v-5z`} fillRule="evenodd" />
      <rect x={x + 2} y={y + 2} width={3} height={3} />
    </g>
  );
  return (
    <svg viewBox="0 0 21 21" aria-hidden="true" focusable="false" fill="currentColor" shapeRendering="crispEdges">
      {finder(0, 0)}{finder(14, 0)}{finder(0, 14)}
      <path d={qrCells(hex)} />
    </svg>
  );
}

/** The receipt as the student got it, in the variants the server's read gives (prototype `receiptPanel`, `workState`); the page frame holds the h1. */
export function ReceiptPanel({ view, onRetry, onCopy, verifyHref, intro }: {
  view: ReceiptView; onRetry: () => void; onCopy: (hex: string) => void; verifyHref: (path: string) => string; intro?: string;
}) {
  if (view.kind === "loading") return <PageState kind="loading" label={text.loading} />;
  if (view.kind === "error") return <PageState kind="error" text={text.error} retryLabel={text.retry} onRetry={onRetry} />;
  if (view.kind === "notFound") return <PageState kind="empty" text={text.notFound} />;
  if (view.kind === "notSubmitted") return <PageState kind="empty" text={view.body} />;
  if (view.kind === "withheld") {
    return (
      <Card level={2} title={view.title}>
        <div className={stack.stack}>
          {rows(view.rows)}
          <p className="note" role="status">{view.body} {text.withheldAttachments}</p>
        </div>
      </Card>
    );
  }
  if (view.kind === "pending") {
    return (
      <Card level={2} title={view.title}>
        <div className={stack.stack}>
          {intro && <p className="note">{intro}</p>}
          <p className="note" role="status">{view.body}</p>
          {rows(view.rows)}
          <div className={stack.acts}><Button tone="secondary" onClick={onRetry}>{text.check}</Button></div>
        </div>
      </Card>
    );
  }
  return (
    <Card level={2} title={view.title}>
      <div className={stack.stack}>
        {intro && <p className="note">{intro}</p>}
        {rows(view.rows)}
        <Details summary={text.utc}>
          <p className={styles.mono}>{view.utc.map(({ id, label, value }, i) => <span key={id}>{i > 0 && <br />}{label} {value}</span>)}</p>
        </Details>
        <h3 className="sub">{text.fingerprintTitle}</h3>
        <p className={styles.mono}>{view.groups}</p>
        <p className="meta">{text.fingerprintNote}</p>
        <div className={stack.acts}><Button tone="secondary" onClick={() => onCopy(view.fingerprint)}>{text.copy}</Button></div>
        <StateBlock title={text.record}><span>{view.record}</span><span className="meta">{text.recordKept}</span></StateBlock>
        <p className="note">{text.verifyNote}</p>
        {view.verifyPath !== null && <a href={verifyHref(view.verifyPath)}>{text.verifyLink}<LinkArrow /></a>}
        <div className={styles.qr}><QrSample hex={view.fingerprint} /><p className="meta">{text.qrNote}</p></div>
      </div>
    </Card>
  );
}
/** The real read of "Preuzmi PDF potvrde" (teacher.receipt-pdf.get); a prop so the page can be driven without a server. */
const realPdf = (documentId: string): Promise<ReceiptPdfRead> => readTeacherWorkReceiptPdf(createApi(), documentId);

/**
 * N-07 "Što je student predao" (WEB-2155): the frame, "Prije predaje", the receipt, the declaration and the
 * teacher's buttons. "Zatraži doradu" is the dd-h dialog of RevisionSection (NAS-38, F4-NAS-R07), the same as on N-06.
 * Reads only through src/client; the copy toast follows the browser's own answer.
 */
export default function N07ReceiptPage({ documentId, workHref, current, loadPdf = realPdf }: {
  documentId: string; workHref: string; current: () => boolean; loadPdf?: (documentId: string) => Promise<ReceiptPdfRead>;
}) {
  const { base } = useHost();
  const here = `${workHref}/predaja`;
  const [attempt, setAttempt] = useState(0);
  const [input, setInput] = useState<ReceiptInput>(null);
  const toasts = useTeacherToasts();
  const readEpoch = useRef(0);
  const pdfEpoch = useRef(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const retry = useCallback(() => {
    readEpoch.current++;
    pdfEpoch.current++;
    setInput(null);
    setPdfBusy(false);
    setAttempt(n => n + 1);
  }, []);
  useEffect(() => {
    if (document.hidden) return;
    let active = true;
    const epoch = readEpoch.current;
    const reading = () => active && readEpoch.current === epoch && current();
    void readTeacherWorkReceipt(documentId, reading).then((read) => {
      if (!reading()) return;
      if (read.kind === "signedOut") goToSignIn(here);
      setInput(read);
    });
    return () => { active = false; };
  }, [documentId, here, attempt, current]);

  // Back may restore the DOM without mounting the page again. A receipt may
  // have been superseded or the same work returned while we were away.
  useEffect(() => {
    let hidden = document.hidden;
    let cached = false;
    const suspend = () => {
      readEpoch.current++;
      pdfEpoch.current++;
      // The browser can freeze before React's next render; cache only the
      // loading shell, not the old signed receipt or its actions.
      flushSync(() => {
        setInput(null);
        setPdfBusy(false);
      });
    };
    const visibility = () => {
      const resumed = hidden && !document.hidden;
      hidden = document.hidden;
      if (hidden) suspend();
      if (resumed && !cached) retry();
    };
    const leaving = (event: PageTransitionEvent) => {
      cached = event.persisted;
      suspend();
    };
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      cached = false;
      hidden = document.hidden;
      suspend();
      if (!hidden) retry();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leaving);
    window.addEventListener("pageshow", restored);
    return () => {
      pdfEpoch.current++;
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leaving);
      window.removeEventListener("pageshow", restored);
    };
  }, [retry, documentId]);

  // P-D1: a practice assignment is never graded; the receipt says so calmly (no error, no grade action).
  const [practice, setPractice] = useState(false);
  useEffect(() => {
    let active = true;
    setPractice(false);
    void readWorkPractice(createApi(), documentId).then((next) => { if (active && current()) setPractice(next); });
    return () => { active = false; };
  }, [documentId, current]);

  const copy = (hex: string) => {
    void navigator.clipboard.writeText(hex)
      .then(() => toasts.show(text.copied), () => toasts.show(text.copyFailed, "error"));
  };
  const savePdf = async () => {
    if (pdfBusy || document.hidden) return;
    const epoch = ++pdfEpoch.current;
    setPdfBusy(true);
    const outcome = await loadPdf(documentId);
    if (epoch !== pdfEpoch.current) return;
    setPdfBusy(false);
    if (!current() || document.hidden) return;
    if (outcome.kind === "session-expired") return goToSignIn(here);
    if (outcome.kind === "notFound") return toasts.show(text.pdfNotFound, "error");
    if (outcome.kind === "failed") return toasts.show(text.pdfFailed, "error");
    try { downloadBlob(outcome.blob, outcome.filename); toasts.show(text.pdfSaved); } catch { toasts.show(text.pdfFailed, "error"); }
  };
  const submitted = isSubmittedRead(input);
  const submission = input?.kind === "ready" ? input.submission : null;
  const submittedRevision = submission?.kind === "potvrdeno" ? submission.receipt.payload.revision : submission === null || submission.kind === "none" ? undefined : submission.revision;
  const summary = useProcessSummary(documentId, current, submitted);
  // S-08: the server's code, asked only for a signed receipt; a failed read shows no row.
  const [code, setCode] = useState<string | null>(null);
  const signedFor = input?.kind === "ready" && input.submission.kind === "potvrdeno" ? input : null;
  const codeAssignment = signedFor?.assignmentId;
  const codeStudent = signedFor?.studentId;
  useEffect(() => {
    setCode(null);
    if (codeAssignment === undefined || codeStudent === undefined) return;
    let active = true;
    void readTeacherConfirmationCode(createApi(), codeAssignment, codeStudent).then((read) => {
      if (active && current()) setCode(read.kind === "ok" ? read.code : null);
    });
    return () => { active = false; };
  }, [codeAssignment, codeStudent, current]);
  const view = receiptView(input, code);
  // N-10 (WEB-2157): the process summary is its own page under the work.
  const summaryHref = `${workHref}/sazetak`;
  const name = input?.kind === "ready" ? input.studentName : null;
  // F4-NAS-R12: "Student, Seminarski rad „Naslov”" once read; until then, or when the work cannot be read, the name alone.
  const read = useTaskCrumb(documentId) ?? name ?? undefined;

  const withheld = view.kind === "withheld";
  // ARH-S8c: a name that is not shown is not missing, so the line names the work alone.
  const crumb = withheld ? read?.replace(`${missing.noName}, `, "") : read;
  const full = view.kind === "pending" || view.kind === "submitted" || withheld;
  return (
    <RevisionSection documentId={documentId} current={current}
      visibleSubmissionId={submission?.kind === "potvrdeno" ? submission.receipt.payload.submissionId : null}>
      {(rev) => (
    <PageFrame title={text.title} lede={crumb} back={{ href: workHref, label: text.backToWork }}>
      {full && rev.banner}
      {practice && <PracticeNotice />}
      {submitted && <PreSubmitPanel outcome={summary.outcome} summaryHref={summaryHref} onReload={() => void summary.load()} documentId={documentId} revision={submittedRevision} />}
      <ReceiptPanel view={view} onRetry={retry} onCopy={copy} verifyHref={(path) => appHref(base, path)} intro={full && !withheld ? text.intro : undefined} />
      {submitted && !withheld && submission?.kind === "potvrdeno" && codeAssignment &&
        <SubmissionRules role="teacher" documentId={documentId} current={current} assignmentId={codeAssignment}
          receipt={submission.receipt} onSignedOut={() => goToSignIn(here)} />}
      {submitted && showFallback(fallbackKey(view)) && <FallbackPanel fallback={{ kind: "unavailable" }} />}
      {input?.kind === "ready" && <AiDeclarationSection submissionId={documentId} />}
      {/* WEB-PRILOZI-ISTR: the research attachments of the work and the package fixed by the submission. */}
      {!withheld && input?.kind === "ready" && input.assignmentId !== undefined && input.studentId !== undefined &&
        <MentorAttachments assignmentId={input.assignmentId} studentId={input.studentId} onSignedOut={() => goToSignIn(here)} />}
      {/* WEB-PRILOG-CRTEZ-VERZIJE: the technical drawings of the work with their versions. */}
      {!withheld && input?.kind === "ready" && input.assignmentId !== undefined && input.studentId !== undefined &&
        <MentorDrawings assignmentId={input.assignmentId} studentId={input.studentId} onSignedOut={() => goToSignIn(here)} />}
      {full && (
        <Card level={2} title={text.actions}>
          <div className={stack.acts}>
            {view.kind === "submitted" && <Button tone="secondary" disabled={pdfBusy} onClick={() => void savePdf()}>{pdfBusy ? text.pdfLoading : text.pdf}</Button>}
            {rev.action}
            <a className="btn secondary" href={appHref(base, "/nastavnik/brz-put")}>{text.fastPath}<LinkArrow /></a>
          </div>
        </Card>
      )}
      <TeacherToastRegion toasts={toasts.toasts} onDismiss={toasts.dismiss} />
      {rev.dialog}
    </PageFrame>
      )}
    </RevisionSection>
  );
}
