"use client";

// WEB-2109 (PARITET Predaja E-10 / PD-3): step 4 in the host. Same server calls as
// src/components/student/Submission.tsx (evidence.open.post; the submission now on submission.submit-third.post), with the
// transport of "Provjeri stanje predaje" (readSubmittedWork), the extended deadline (C-15), the states
// of the prototype, aria-disabled instead of disabled, and a backdrop click that closes PD-3 (R-30).
// PIL-K-IZJAVA-VRATA: the declaration is read from the server (student.declaration-second.get), never from this
// browser; a failed read keeps sending closed, and the server's 409 declaration_required is a warning.
import { Button, Dialog, StepActions, StepCheck, StepKv, StepLoading, StepNav, StepPanel, StepSpinner } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { RevisionReview } from "../revision-review/RevisionReview";
import { goToSignIn } from "../../../../../../../src/client/api";
import { LoadAlert } from "../../../states/States";
import RequestPanel, { type RequestPort } from "../../courses/extension-request/RequestPanel";
import { submitText as t } from "./messages.hr";
import outcome from "./Outcome.module.css";
import { clockOf, dayOf } from "../steps/time";
import { atOf, fill, isErrorLine, thousands } from "./model";
import OutcomePanel, { OUTCOME_ID } from "./OutcomePanel";
import type { PageMarkRead } from "./retry-halt";
import { dialogLateLine, type Timing } from "./timing";
import { RetryWaitText } from "./retry-wait";
import DeclarationDialog from "../declaration/DeclarationDialog";
import { conversationsRow, type AttachedCountRead } from "../declaration/attached-count";
import { useFocusAfterDialog, useOpener } from "../declaration/dialog-model";
import { serverGate, type GateRead } from "../summary/declaration-gate";
import type { SubmitStage } from "./model";
import { LengthLine } from "../length/LengthNote";
import type { RequirementsRead } from "../length/use-requirements";
import { LATE_WHY_ID, useSubmit, WHY_ID } from "./use-submit";

/** A click on the backdrop (outside the dialog's box) closes it (R-30), unless a submission is on its way. */
function useBackdropClose(root: React.RefObject<HTMLDivElement | null>, active: boolean, onClose: () => void) {
  useEffect(() => {
    const dialog = root.current?.querySelector("dialog");
    if (!active || !dialog) return;
    const click = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) onClose();
    };
    dialog.addEventListener("click", click);
    return () => dialog.removeEventListener("click", click);
  });
}

export type SubmitStepProps = {
  readonly assignmentId: string;
  readonly title: string;
  readonly stage: SubmitStage;
  readonly dueAt: string | null;
  /** Where the deadline stands, with the teacher's exception (PR-17); from `stage` alone when not given. */
  readonly timing?: Timing;
  /** The kind of work, the panel's tag when the deadline gives none (E-10); none when the server does not name it. */
  readonly kind?: string;
  /** The declaration's gate; the server's by default, a recorded one in tests. */
  readonly declarationGate?: GateRead;
  /** F4-PRE-R02: the conversations that go with the declaration; the server's by default. */
  readonly attachedConversations?: AttachedCountRead;
  /** WEB-429-PREDAJA: the session this page is read under (profile.me.get); the server's by default. */
  readonly sessionMark?: PageMarkRead;
  /** IDE-F3-WEB-PREDAJA-BLOK: the assignment's word range; the server's by default, a recorded one in tests. */
  readonly readRequirements?: RequirementsRead;
  /** NF-S-PRODULJ-WEB: the calls behind "Zatraži kasnu predaju"; the server's by default, a recorded one in tests. */
  readonly requestPort?: RequestPort;
};

/** PD-3 (PR-7): the dialog's sentence from what is true of this submission: the declaration only when confirmed. */
export function dialogSentence(title: string, withDeclaration: boolean, conversations: number, words: number): string {
  const attached = conversations === 0 ? "" : conversations === 1 ? t.dialogConversationOne : fill(t.dialogConversations, { n: conversations });
  return `${fill(t.dialogText, { title })}${withDeclaration ? t.dialogWithDeclaration : ""}${attached}${fill(t.dialogWords, { n: thousands(words) })}`;
}

export default function SubmitStep(props: SubmitStepProps) {
  return <Step key={props.assignmentId} {...props} />;
}

function Step(props: SubmitStepProps) {
  const { assignmentId, title, stage, declarationGate = serverGate } = props;
  const {
    href, idPath, here, work, ready, load, gate, readGate, confirmed, attached, dialog, sending, sendingLatest, checking, newer,
    latestButton, next, lateOk, setLateOk, timing, retry, submit, pick, recheck, check, saved, late, closed, canSend, canConfirm,
    lateHold, declarationWhy, describedBy, words, closeDialog, dueText, lines, offline, panelTag, goBack, late_line, openDialog,
    requirements, length,
  } = useSubmit(props);
  const root = useRef<HTMLDivElement>(null);
  // NF-3 PR-5 (PD-10): the declaration as a dialog, without leaving this step.
  const [declaring, setDeclaring] = useState(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const declareLabel = useOpener(gate);
  const mainSubmit = useRef<HTMLButtonElement>(null);
  useFocusAfterDialog(declaring, declareLabel, mainSubmit);
  useBackdropClose(root, dialog, closeDialog);

  return (
    <div ref={root} style={{ display: "contents" }}>
      <div><StepNav current={4} /></div>
      {work.kind === "loading" && <StepPanel title={t.panelTitle} busy><StepLoading message={t.loading} /></StepPanel>}
      {work.kind === "unavailable" && (
        <StepPanel title={t.panelTitle}>
          {/* S-08 D3: the frame in the error colour; "Učitaj ponovno" stays a button under it, so no extra link. */}
          <LoadAlert body={t.loadError} />
          <StepActions><Button tone="secondary" onClick={() => void load()}>{t.retry}</Button></StepActions>
        </StepPanel>
      )}
      {/* A failure the student cannot repeat from here is a panel of its own (PR-8, PR-9, PR-17). */}
      {next !== null && !next.retry && (
        <OutcomePanel line={next} workHref={href(idPath)} declarationHref={href(`${idPath}/predaja/izjava`)} onBack={goBack}
          onReload={() => void load()} onRetry={() => void load()} onCheck={() => void check()} checking={checking}
          recheck={recheck.state} saved={saved} />
      )}
      {(work.kind === "empty" || ready !== null) && (next === null || next.retry) && (
        <StepPanel title={t.title} tag={panelTag} busy={sending}>
          {ready && !offline && <RevisionReview assignmentId={assignmentId} key={ready.documentId + ":" + ready.revision} work={ready} />}
          {work.kind === "empty" && <p className="note" role="status">{t.empty}</p>}
          {ready !== null && offline && (
            <>
              <StepKv label={t.due}>{dueText}</StepKv>
              <p className="note" role="status" id={WHY_ID}>{t.offline}</p>
            </>
          )}
          {ready !== null && !offline && late_line !== null && (
            <>
              <p className="note" id="sb-late" role={closed ? "note" : undefined}>{late_line}</p>
              {closed && <p className="meta">{t.late.forbiddenMeta}</p>}
              {/* NF-S-PRODULJ-WEB: the student asks for a late submission; an approval makes the exception the step then reads. */}
              {closed && <RequestPanel assignmentId={assignmentId} kind="late_exception" dueAt={props.dueAt} port={props.requestPort} />}
              {timing.kind === "exception" && <StepKv label={t.late.exceptionDue}>{atOf(timing.until)}</StepKv>}
              {!closed && <p className="note">{t.timeNote}</p>}
            </>
          )}
          {ready !== null && !offline && timing.kind === "extended" && (
            <>
              <p className="note">{fill(t.extendedNote, { until: dayOf(timing.until) ?? timing.until, time: clockOf(timing.until) ?? "" })}</p>
              <p className="note">{t.noLonger}</p>
            </>
          )}
          {ready !== null && !offline && late_line === null && timing.kind !== "extended" && (
            <>
              <StepKv label={t.due}>{dueText}</StepKv>
              <StepKv label={t.words}>{thousands(words)}</StepKv>
              {gate.kind === "not_required" && <StepKv label={t.declarationRow}>{declarationWhy}</StepKv>}
              {conversationsRow(attached) !== null && <StepKv label={t.conversationsRow}>{conversationsRow(attached)}</StepKv>}
              {/* S-08 D13: the deadline could not be read; a role=alert frame, not a note. */}
              {stage.kind === "unavailable" && <LoadAlert body={t.stageUnavailable} />}
              <p className="note">{t.timeNote}</p>
            </>
          )}
          {ready !== null && !offline && <LengthLine words={words} requirements={requirements} workHref={href(idPath)} />}
          {next !== null && next.retry && lines.map((line, i) => (
            <p key={line} className={next !== null && isErrorLine(next) ? `note ${outcome.error}` : "note"} id={i === 0 ? OUTCOME_ID : undefined} tabIndex={i === 0 ? -1 : undefined} role={i === lines.length - 1 ? "alert" : undefined}>{line}</p>
          ))}
          {!offline && !confirmed && ready !== null && next?.offer !== "declaration" && (
            <p className="note" id={WHY_ID}>{declarationWhy}{" "}
              {declareLabel !== null && <Button tone="ghost" size="small" onClick={() => setDeclaring(true)}>{declareLabel}</Button>}
            </p>
          )}
          {!offline && gate.kind === "unavailable" && ready !== null && <StepActions><Button tone="secondary" onClick={readGate}>{t.declarationRetry}</Button></StepActions>}
          {next?.retry && next.offer === "declaration" && <Button tone="ghost" onClick={() => setDeclaring(true)}>{declareLabel ?? t.openDeclaration}</Button>}
          {sending && <p className="note" role="status" id={WHY_ID}><StepSpinner /> {retry.seconds === null ? t.inProgress : <RetryWaitText seconds={retry.seconds} />}</p>}
          <StepActions>
            <Button ref={mainSubmit} aria-disabled={!canSend || undefined} aria-describedby={describedBy}
              onClick={openDialog}>{sending ? t.inProgress : t.submit}</Button>
            <Button tone="secondary" onClick={goBack}>{t.back}</Button>
          </StepActions>
        </StepPanel>
      )}
      <DeclarationDialog assignmentId={assignmentId} open={declaring} declarationGate={declarationGate} onSignIn={() => goToSignIn(href(here))}
        onClose={() => { setDeclaring(false); readGate(); }} />
      {newer === null ? (
        // PD-3 (PR-7): the focus on "Predaj rad"; for a late submission on its confirmation, the dialog's first control.
        <Dialog open={dialog} title={t.dialogTitle} onClose={closeDialog} dismissible={!sending} initialFocus={late ? undefined : submitButton}
          actions={(
            <>
              <Button ref={submitButton} busy={sending} aria-disabled={(lateHold && !sending) || !canConfirm || undefined}
                aria-describedby={lateHold && !sending ? LATE_WHY_ID : undefined}
                onClick={() => { if (!lateHold && canConfirm) void submit(); }}>{sending ? t.inProgress : t.submit}</Button>
              <Button tone="secondary" busy={sending} onClick={closeDialog}>{t.cancel}</Button>
            </>
          )}>
          {/* F4-PRE-R02: the conversations go with a confirmed declaration only; unknown counts as none named. */}
          <p className="note">{dialogSentence(title, gate.kind === "confirmed", gate.kind === "confirmed" && attached !== null && attached !== "loading" ? attached.attached : 0, words)}</p>
          {length !== null && <p className="note" data-word-range={length.kind}><b>{length.title}.</b> {length.text}</p>}
          <p className="note">{t.noLonger}</p>
          {late && (
            <>
              <p className="note">{dialogLateLine(timing)}</p>
              <StepCheck id="sb-late-ok" checked={lateOk} onChange={setLateOk} disabled={sending}>{t.lateConfirm}</StepCheck>
              {lateHold && <p className="meta" id={LATE_WHY_ID}>{t.lateConfirmWhy}</p>}
            </>
          )}
          {sending && <p className="note" role="status"><StepSpinner /> {retry.seconds === null ? t.inProgress : <RetryWaitText seconds={retry.seconds} />}</p>}
        </Dialog>
      ) : (
        // INT-16: a warning, not a stop. The first choice is the default and takes the focus.
        <Dialog open={dialog} title={t.newer.title} onClose={closeDialog} dismissible={!sending}
          error={newer.notSent && !sending ? fill(t.newer.notSent, { n: newer.confirmed.revision }) : undefined}
          actions={(
            <>
              <Button ref={latestButton} busy={sending} onClick={() => pick("latest")}>{t.newer.latest}</Button>
              <Button tone="secondary" busy={sending} onClick={() => pick("confirmed")}>{fill(t.newer.confirmed, { n: newer.confirmed.revision })}</Button>
              <Button tone="secondary" busy={sending} onClick={closeDialog}>{t.cancel}</Button>
            </>
          )}>
          <p className="note">{t.newer.text}</p>
          {late && <p className="note">{dialogLateLine(timing)}</p>}
          {sending && <p className="note" role="status"><StepSpinner /> {retry.seconds !== null ? <RetryWaitText seconds={retry.seconds} /> : sendingLatest ? t.newer.sendingLatest : t.inProgress}</p>}
        </Dialog>
      )}
    </div>
  );
}
