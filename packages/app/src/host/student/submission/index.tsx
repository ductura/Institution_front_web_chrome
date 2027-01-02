"use client";

// HOST-S2 (graditelj, 21. 11. 2026.): the five steps of the submission in the
// host (WEB-24..27), read only through src/client: the assignment is
// checked on every step with student.assignments.get and
// student.assignment-work.get. Signed out → AAI@EduHr sign-in, back to the
// step; a notice not yet acknowledged → the notice; anyone else's or an
// unknown assignment → not found. Every path a step opens gets the host's
// base. "Predano" only with the signed receipt (B-6): step 5 reads it from
// the server on every visit.
import { notFound, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import { assignmentIdOf, editorWorkRead } from "../../../../../../src/components/editor/EditorPage.read.ts";
import { withMentoredAssignments } from "../../../../../../src/components/student/mentored-assignments.ts";
import { readSubmittedWork } from "../../../../../../src/components/editor/mentor/work-state/submitted-work-read.ts";
import { readUnconfirmedReceipt, type UnconfirmedReceipt } from "../../../../../../src/client/unconfirmed-receipt.ts";
import { studentReceiptRead, type ReceiptRead } from "../../../../../../src/components/predaja/ReceiptPanel.tsx";
import { stageOf, type Stage } from "../../../../../../src/components/predaja/stage.ts";
import { browserTransport, createApi, goToSignIn } from "../../../../../../src/client/api.ts";

import { nextPath } from "../../../bases";
import { useHost } from "../../context";
import { SubmissionRules } from "../../shared/SubmissionRules";
import { useLocale } from "../../../i18n";
import { usePageTitle, workTitle } from "../../page-title";
import { StudentDenied } from "../read/denied";
import DeclarationStep from "./declaration/DeclarationStep";
import { createStepPorts, type StepPorts } from "./declaration/step-ports";
import { stepsText } from "./steps/messages.hr";
import { FlowFrame, type StepNumber } from "./steps/Flow";
import StepsShell, { StepsLoading } from "./steps/StepsShell";
import { atOf } from "./steps/time";
import ReceiptScreen from "./receipt/ReceiptScreen";
import SubmittedReceipt from "./receipt/SubmittedReceipt";
import { useReceiptWords } from "./receipt-words";
import BeforeSubmitStep from "./summary/BeforeSubmitStep";
import { VERIFY_PATH } from "../../public/verify/model";
import AfterSubmission from "./history/AfterSubmission";
import DeclarationCorrection from "./declaration/DeclarationCorrection";
import RevisionNotice from "./revision/RevisionNotice";
import SubmitStep from "./submit/SubmitStep";
import SheetSubmit from "./sheet/SheetSubmit";
import { pageKindOf } from "../../editor/sheet/kind-port";
import SlidesSubmit from "../../slides/submit/SlidesSubmit";
import { workKindOf } from "../../slides/editor/work-kind";
import { extendedDueOf, submitStageOf, workTypeOf } from "./submit/model";
import { workTypeLabel } from "../courses/model";
import type { Timing } from "./submit/timing";
import { timingForWork } from "./submit/timing-for";

const NONE = { params: undefined, query: undefined, body: undefined } as const;
const UNREACHED = { ok: false, status: 0 } as const;

type Step = "" | "izjava" | "pregled" | "slanje" | "potvrda";

/** What the checked assignment allows a step to show. */
type Checked =
  | { readonly kind: "ready"; readonly course: string; readonly title: string; readonly workState: string; readonly stage: Stage; readonly dueAt: string; readonly extendedDueAt: string | null; readonly slides: boolean; readonly sheet: boolean; readonly kindLabel?: string }
  | { readonly kind: "unavailable" };

type Shown<T> = { kind: "loading" } | { kind: "notFound" } | { kind: "denied" } | { kind: "ready"; value: T };

function stepPath(assignmentId: string, step: Step): string {
  const base = `/student/radni-prostor/${encodeURIComponent(assignmentId)}/predaja`;
  return step === "" ? base : `${base}/${step}`;
}

/**
 * The check every step makes, then `then` with what it allows. Sign-in, the
 * notice and not found are decided here, as on the copied pages.
 */
function useChecked<T>(raw: string, step: Step, then: (checked: Checked, assignmentId: string) => Promise<T | null>): Shown<T> & { reload: () => void } {
  const { base } = useHost();
  const router = useRouter();
  const [shown, setShown] = useState<Shown<T>>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  // WEB-NASLOVI-SVE: every step of the submission reads "<naziv rada> — Predaja".
  const [name, setName] = useState<string | null>(null);
  usePageTitle(workTitle(name, useLocale().app.host.titleSubmission));
  useEffect(() => {
    let live = true;
    setShown({ kind: "loading" });
    const assignmentId = assignmentIdOf(raw);
    if (assignmentId === null) {
      setShown({ kind: "notFound" });
      return;
    }
    void (async () => {
      const client = withMentoredAssignments(createApi());
      const [assignments, work] = await Promise.all([
        client("student.assignments.get", NONE).catch(() => UNREACHED),
        client("student.assignment-work.get", NONE).catch(() => UNREACHED),
      ]);
      if (!live) return;
      // S-08 X1, X2: a 403 and a 404 are not a read error; 401 goes to sign-in, as before.
      const read = editorWorkRead(assignmentId, assignments as never, work as never, { refusals: true });
      if (read.kind === "signedOut") return goToSignIn(appHref(base, stepPath(assignmentId, step)));
      if (read.kind === "denied") return setShown({ kind: "denied" });
      if (read.kind === "noticeFirst") return router.replace(nextPath(base, `/student/zadatak/${assignmentId}`));
      if (read.kind === "notFound") return setShown({ kind: "notFound" });
      setName(read.kind === "ready" ? read.title : null);
      const checked: Checked = read.kind === "ready"
        ? { kind: "ready", course: read.course, title: read.title, workState: read.workState, stage: stageOf(read.workState, read.dueAt, Date.now()), dueAt: read.dueAt, extendedDueAt: extendedDueOf(assignments.ok ? assignments.body : null, assignmentId), slides: workKindOf(assignments, assignmentId) === "slides", sheet: pageKindOf(assignments, assignmentId) === "spreadsheet", kindLabel: workTypeLabel(workTypeOf(assignments.ok ? assignments.body : null, assignmentId) ?? undefined) ?? undefined }
        : { kind: "unavailable" };
      const value = await then(checked, assignmentId);
      if (live && value !== null) setShown({ kind: "ready", value });
    })();
    return () => {
      live = false;
    };
  }, [raw, base, attempt]);
  return { ...shown, reload: () => setAttempt((n) => n + 1) };
}

type Loading = { readonly title: string; readonly message: string; readonly label: string; readonly workHref: string; readonly current?: StepNumber };

function Shown<T>({ shown, loading, children }: { shown: Shown<T>; loading: Loading; children: (value: T) => ReactNode }) {
  const { base } = useHost();
  if (shown.kind === "notFound") notFound();
  if (shown.kind === "denied") {
    // X1: the catalogue's own words, and the way back to the student's own space.
    // Design alignment 27. 11. 2026. (A3): inside the page frame, as the design draws it.
    return <div className="page"><StudentDenied base={base} /></div>;
  }
  if (shown.kind === "loading") return <StepsLoading {...loading} />;
  return <>{children(shown.value)}</>;
}

/** When the server says the request arrived, written as the prototype writes it; null when it does not say. */
async function requestedAtOf(assignmentId: string): Promise<string | null> {
  const read = await readSubmittedWork(assignmentId, { baseUrl: window.location.origin, fetchImpl: browserTransport }).catch(() => null);
  if (read === null) return null;
  if (read.kind === "potvrdeno") return atOf(read.receipt.payload.requestedAt);
  return read.kind === "ceka" ? atOf(read.requestedAt) : null;
}

/**
 * Where the deadline stands for steps 3 and 4 (NF-3 PR-17): late, extended, or late by the teacher's
 * exception for this student (student.deadline-history.get, read only when it can matter).
 */
async function timingFor(checked: Checked, id: string): Promise<Timing> {
  if (checked.kind !== "ready") return { kind: "unavailable" };
  return timingForWork(id, checked.workState, checked.dueAt, checked.extendedDueAt);
}

/** The deadline in force: the extension when it is later than the deadline. */
function laterOf(dueAt: string, extendedDueAt: string | null): string {
  return extendedDueAt !== null && Date.parse(extendedDueAt) > Date.parse(dueAt) ? extendedDueAt : dueAt;
}

/** The host's base on every path a step opens. */
function useHrefOf(): (path: string) => string {
  const { base } = useHost();
  return (path) => appHref(base, path);
}

/** The work's page under the host's base: where "Natrag na rad" leads. */
function useWorkHref(assignmentId: string): string {
  const hrefOf = useHrefOf();
  return hrefOf(`/student/radni-prostor/${encodeURIComponent(assignmentId)}`);
}

/** `/student/radni-prostor/<id>/predaja`: no screen of its own, only the step the submission stands at. */
export function SubmissionStartPage({ assignmentId }: { assignmentId: string }) {
  const router = useRouter();
  const { base } = useHost();
  const workHref = useWorkHref(assignmentId);
  const shown = useChecked<never>(assignmentId, "", async (checked, id) => {
    const step = checked.kind === "ready" && checked.workState === "submitted" ? "potvrda" : "izjava";
    router.replace(nextPath(base, stepPath(id, step)));
    return null;
  });
  return <Shown shown={shown} loading={{ title: stepsText.panelTitle, message: stepsText.loadingWork, label: stepsText.panelLabel, workHref }}>{() => null}</Shown>;
}

type Opened = { readonly checked: Checked; readonly id: string; readonly requestedAt: string | null };

/** The check of a step, with when the request arrived for a work already submitted. */
function opened(checked: Checked, id: string): Promise<Opened> {
  return checked.kind === "ready" && checked.workState === "submitted"
    ? requestedAtOf(id).then((requestedAt) => ({ checked, id, requestedAt }))
    : Promise.resolve({ checked, id, requestedAt: null });
}

/**
 * Step 2, "Izjava" (E-9, WEB-2107), on declaration-v1 (PIL-K-IZJAVA): one createDeclarationStepPorts
 * for both halves of the step, kept for as long as the page is open.
 */
export function DeclarationStepPage({ assignmentId, ports: given }: { assignmentId: string; ports?: StepPorts }) {
  const { base } = useHost();
  const hrefOf = useHrefOf();
  const workHref = useWorkHref(assignmentId);
  const shown = useChecked(assignmentId, "izjava", opened);
  const ports = useMemo(() => given ?? createStepPorts(), [given]);
  return (
    <Shown shown={shown} loading={{ title: stepsText.declarationTitle, message: stepsText.loadingRecorded, label: stepsText.declarationTitle, workHref, current: 2 }}>
      {({ checked, id: assignment, requestedAt }) => (
        <StepsShell step="declaration" work={checked} workHref={workHref} label={stepsText.declarationTitle}
          receiptHref={hrefOf(stepPath(assignment, "potvrda"))} requestedAt={requestedAt} onRetry={shown.reload}
          revision={<RevisionNotice workHref={workHref} assignmentId={assignment} onDeclaration resubmitHref={hrefOf(stepPath(assignment, "slanje"))} />}
          submittedExtra={<DeclarationCorrection assignmentId={assignment} receiptHref={hrefOf(stepPath(assignment, "potvrda"))} />}>
          {checked.kind === "ready"
            ? <DeclarationStep assignmentId={assignment} workState={checked.workState} ports={ports} hrefOf={hrefOf}
                onSignIn={() => goToSignIn(appHref(base, stepPath(assignment, "izjava")))} />
            : null}
        </StepsShell>
      )}
    </Shown>
  );
}

/** Step 3, "Prije predaje", with the summary and notes from the server; `declaredFor` is the `?izjava=` step 2 handed over. */
export function BeforeSubmitStepPage({ assignmentId, declaredFor }: { assignmentId: string; declaredFor?: string }) {
  const { base } = useHost();
  const hrefOf = useHrefOf();
  const workHref = useWorkHref(assignmentId);
  const shown = useChecked(assignmentId, "pregled", async (checked, id) => {
    const [open, timing] = await Promise.all([opened(checked, id), timingFor(checked, id)]);
    return { ...open, timing };
  });
  return (
    <Shown shown={shown} loading={{ title: stepsText.panelTitle, message: stepsText.loadingWork, label: stepsText.panelLabel, workHref, current: 3 }}>
      {({ checked, id, requestedAt, timing }) => (
        <StepsShell step="beforeSubmit" work={checked} workHref={workHref} label={stepsText.beforeSubmitTitle}
          receiptHref={hrefOf(stepPath(id, "potvrda"))} requestedAt={requestedAt} onRetry={shown.reload}
          revision={<RevisionNotice workHref={workHref} assignmentId={id} resubmitHref={hrefOf(stepPath(id, "slanje"))} />}>
          <BeforeSubmitStep assignmentId={id} declaredFor={declaredFor} hrefOf={hrefOf} workHref={workHref} timing={timing}
            stage={checked.kind === "ready" ? checked.stage : { kind: "unavailable" }} kind={checked.kind === "ready" ? checked.kindLabel : undefined}
            onSignIn={() => goToSignIn(appHref(base, stepPath(id, "pregled")))} />
        </StepsShell>
      )}
    </Shown>
  );
}

/** Step 4, "Predaja"; a submitted work goes on to step 5. */
export function SubmitStepPage({ assignmentId }: { assignmentId: string }) {
  const router = useRouter();
  const { base } = useHost();
  const hrefOf = useHrefOf();
  const workHref = useWorkHref(assignmentId);
  const shown = useChecked(assignmentId, "slanje", async (checked, id) => {
    if (checked.kind === "ready" && checked.stage.kind === "submitted") {
      router.replace(nextPath(base, stepPath(id, "potvrda")));
      return null;
    }
    return { checked, id, timing: await timingFor(checked, id) };
  });
  return (
    <Shown shown={shown} loading={{ title: stepsText.panelTitle, message: stepsText.loadingWork, label: stepsText.panelLabel, workHref, current: 4 }}>
      {({ checked, id, timing }) => (
        <StepsShell step="submit" work={checked} workHref={workHref} label={stepsText.panelLabel}
          receiptHref={hrefOf(stepPath(id, "potvrda"))} onRetry={shown.reload}
          revision={<RevisionNotice workHref={workHref} assignmentId={id} resubmitHref={null} />}>
          {checked.kind === "ready" && checked.sheet
            ? <SheetSubmit key={id} assignmentId={id} title={checked.title} dueAt={checked.dueAt}
                timing={timing} refreshTiming={() => timingFor(checked, id)} onReload={shown.reload} />
            : checked.kind === "ready" && checked.slides
            ? <SlidesSubmit assignmentId={id} title={checked.title} dueAt={checked.dueAt}
                stage={submitStageOf(checked.workState, checked.dueAt, checked.extendedDueAt, Date.now())} timing={timing} />
            : <SubmitStep assignmentId={id} title={checked.kind === "ready" ? checked.title : ""} dueAt={checked.kind === "ready" ? checked.dueAt : null}
                stage={checked.kind === "ready" ? submitStageOf(checked.workState, checked.dueAt, checked.extendedDueAt, Date.now()) : { kind: "unavailable" }}
                timing={timing} refreshTiming={() => timingFor(checked, id)} kind={checked.kind === "ready" ? checked.kindLabel : undefined} />}
        </StepsShell>
      )}
    </Shown>
  );
}

/** Step 5, "Potvrda": the receipt from the server on every visit, so a reload shows the same receipt. */
export function ReceiptStepPage({ assignmentId }: { assignmentId: string }) {
  const { base } = useHost();
  const hrefOf = useHrefOf();
  const workHref = useWorkHref(assignmentId);
  const [withdrawn, setWithdrawn] = useState(false);
  const [closedRules, setClosedRules] = useState<string | null>(null);
  const shown = useChecked<{ id: string; receipt: ReceiptRead; unconfirmed: UnconfirmedReceipt | null; course: string; title: string; deadline: string | null }>(assignmentId, "potvrda", async (checked, id) => {
    const submission = await readSubmittedWork(id, { baseUrl: window.location.origin, fetchImpl: browserTransport })
      .catch(() => ({ kind: "nepoznato" as const }));
    if (submission.kind === "session-expired") {
      goToSignIn(appHref(base, stepPath(id, "potvrda")));
      return null;
    }
    return {
      unconfirmed: submission.kind === "ceka" ? await readUnconfirmedReceipt(id, submission.revision) : null,
      id, receipt: studentReceiptRead(submission, checked.kind === "ready" ? checked.workState : null),
      course: checked.kind === "ready" ? checked.course : "", title: checked.kind === "ready" ? checked.title : "",
      deadline: checked.kind === "ready" ? laterOf(checked.dueAt, checked.extendedDueAt) : null,
    };
  });
  const receiptText = useReceiptWords()?.receipt;
  if (receiptText === undefined) return null;
  return (
    <Shown shown={shown} loading={{ title: receiptText.panelTitle, message: receiptText.loading, label: receiptText.label, workHref, current: 5 }}>
      {({ id, receipt, unconfirmed, course, title, deadline }) => (
        <FlowFrame workHref={workHref} course={course} title={title} label={receiptText.label}>
          {/* NF-3 PR-11: a signed receipt also reads what was submitted and the summary of the work. PR-12 (answer 1):
              in the pilot the student saves only the PDF with the QR code, so neither the package for the
              registrar nor the portable record is shown here. */}
          {receipt.kind === "potvrdeno"
            ? <SubmittedReceipt key={receipt.receipt.payload.submissionId} title={title} course={course} read={receipt} retryHref={hrefOf(stepPath(id, "potvrda"))} onRetry={shown.reload} workHref={workHref}
                homeHref={hrefOf("/")} checkHref={hrefOf(VERIFY_PATH)} onSignIn={() => goToSignIn(appHref(base, stepPath(id, "potvrda")))} />
            : <ReceiptScreen read={receipt} retryHref={hrefOf(stepPath(id, "potvrda"))} onRetry={shown.reload} workHref={workHref}
                homeHref={hrefOf("/")} checkHref={hrefOf(VERIFY_PATH)} dueAt={deadline} withdrawn={withdrawn} unconfirmed={unconfirmed} />}
          {receipt.kind === "potvrdeno" && !withdrawn && receipt.receipt.payload.submissionId !== closedRules && <SubmissionRules role="student" assignmentId={id}
            receipt={receipt.receipt} onSignedOut={() => goToSignIn(appHref(base, stepPath(id, "potvrda")))} />}
          {/* NF-3 PR-13, PR-15: the withdrawal with its reason and next step, and "Moje predaje". */}
          <AfterSubmission assignmentId={id} deadline={deadline} workHref={workHref} receiptHref={hrefOf(stepPath(id, "potvrda"))}
            here={appHref(base, stepPath(id, "potvrda"))} onWithdrawnChange={setWithdrawn}
            onConfirmedWithdrawal={submissionId => {
              if (receipt.kind === "potvrdeno") setClosedRules(submissionId ?? receipt.receipt.payload.submissionId);
            }} />
        </FlowFrame>
      )}
    </Shown>
  );
}
