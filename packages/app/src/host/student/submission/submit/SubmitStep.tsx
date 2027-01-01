"use client";

// WEB-2109 (PARITET Predaja E-10 / PD-3): step 4 in the host. Same server calls as
// src/components/student/Submission.tsx (evidence.open.post; the submission now on submission.submit-fourth.post), with the
// transport of "Provjeri stanje predaje" (readSubmittedWork), the extended deadline (C-15), the states
// of the prototype, aria-disabled instead of disabled, and a backdrop click that closes PD-3 (R-30).
// PIL-K-IZJAVA-VRATA: the declaration is read from the server (student.declaration-third.get), never from this
// browser; a failed read keeps sending closed, and the server's 409 declaration_required is a warning.
import { Button, Dialog, RowAction, StepCheck, StepSpinner } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { RetentionNotice } from "./RetentionNotice";
import { RevisionReview } from "../revision-review/RevisionReview";
import { goToSignIn } from "../../../../../../../src/client/api";
import { LoadAlert } from "../../../states/States";
import RequestPanel, { type RequestPort } from "../../courses/extension-request/RequestPanel";
import { submitText as t } from "./messages.hr";
import outcome from "./Outcome.module.css";
import { cx, FlowDuo, FlowFoot, FlowLoading, FlowNote, FlowStep } from "../steps/Flow";
import flow from "../steps/flow.module.css";
import { clockOf, dayOf } from "../steps/time";
import WorkSheet from "../steps/WorkSheet";
import { Fact } from "../../look/Look";
import look from "../../look/look.module.css";
import { atOf, fill, isErrorLine, thousands } from "./model";
import OutcomePanel, { OUTCOME_ID } from "./OutcomePanel";
import type { PageMarkRead } from "./retry-halt";
import LateRule from "./LateRule";
import { dialogLateLine, type Timing } from "./timing";
import { RetryWaitText } from "./retry-wait";
import DeclarationDialog from "../declaration/DeclarationDialog";
import { conversationsRow, type AttachedCountRead } from "../declaration/attached-count";
import { useFocusAfterDialog, useOpener } from "../declaration/dialog-model";
import { serverGate, type GateRead } from "../summary/declaration-gate";
import type { SubmitStage } from "./model";
import { LengthLine } from "../length/LengthNote";
import type { RequirementsRead } from "../length/use-requirements";
import { deadlineNow } from "./time-left";
import type { ConflictOutcome } from "../../../../../../../src/components/editor/conflict-resolution";
import type { SheetText } from "../../../../../../../src/components/editor/sheet-text";
import { TextChoice, UnknownText } from "./TextChoice";
import TimeLeft from "./TimeLeft";
import { LATE_WHY_ID, useSubmit, WHY_ID } from "./use-submit";

/** A click on the backdrop (outside the dialog's box) closes it (R-30), unless a submission is on its way. */
function useBackdropClose(root: React.RefObject<HTMLDivElement | null>, active: boolean, onClose: () => void) {
  const pressedInside = useRef(false);
  useEffect(() => {
    const dialog = root.current?.querySelector("dialog");
    if (!active || !dialog) return;
    const beside = (event: MouseEvent) => {
      if (event.target !== dialog) return false;
      const box = dialog.getBoundingClientRect();
      return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
    };
    // A text selection begun in the dialog and let go outside clicks the backdrop too; the press must begin there.
    const press = (event: MouseEvent) => { pressedInside.current = !beside(event); };
    const click = (event: MouseEvent) => { if (!pressedInside.current && beside(event)) onClose(); };
    dialog.addEventListener("pointerdown", press);
    dialog.addEventListener("click", click);
    return () => {
      dialog.removeEventListener("pointerdown", press);
      dialog.removeEventListener("click", click);
    };
  });
}

export type SubmitStepProps = {
  readonly assignmentId: string;
  readonly title: string;
  readonly stage: SubmitStage;
  readonly dueAt: string | null;
  /** Where the deadline stands, with the teacher's exception (PR-17); from `stage` alone when not given. */
  readonly timing?: Timing;
  /** The kind of work, the title's tag when the deadline gives none (E-10); none when the server does not name it. */
  readonly kind?: string;
  /** The declaration's gate; the server's by default, a recorded one in tests. */
  readonly declarationGate?: GateRead;
  /** F4-PRE-R02: the conversations that go with the declaration; the server's by default. */
  readonly attachedConversations?: AttachedCountRead;
  /** WEB-429-PREDAJA: the session this page is read under (profile.me.get); the server's by default. */
  readonly sessionMark?: PageMarkRead;
  /** IDE-F3-WEB-PREDAJA-BLOK: the assignment's word range; the server's by default, a recorded one in tests. */
  readonly readRequirements?: RequirementsRead;
  /** OPORAVAK-SLANJA: puts the text of this device over the version named; without it (this page) the choice opens the work. */
  readonly takeText?: (revision: number) => Promise<ConflictOutcome>;
  /** OPORAVAK-SLANJA: whether the device has every word of the open sheet, after one more save; without a sheet (this page) only the device is read. */
  readonly keepText?: () => Promise<SheetText>;
  /** Where the deadline stands once the student chose a text. */
  readonly refreshTiming?: () => Promise<Timing>;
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
    requirements, length, unknown, asked, chooseText, openWork,
  } = useSubmit(props);
  const due = deadlineNow(timing, props.dueAt);
  const root = useRef<HTMLDivElement>(null);
  // NF-3 PR-5 (PD-10): the declaration as a dialog, without leaving this step.
  const [declaring, setDeclaring] = useState(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const declareLabel = useOpener(gate);
  const mainSubmit = useRef<HTMLButtonElement>(null);
  useFocusAfterDialog(declaring, declareLabel, mainSubmit);
  useBackdropClose(root, dialog, closeDialog);

  return (
    <div ref={root} className={flow.whole}>
      {work.kind === "loading" && <FlowLoading title={t.panelTitle} message={t.loading} current={4} />}
      {work.kind === "unavailable" && (
        <FlowStep title={t.panelTitle} current={4}>
          <FlowNote><LoadAlert body={t.loadError} retry={{ label: t.retry, onRetry: () => void load() }} /></FlowNote>
        </FlowStep>
      )}
      {/* A failure the student cannot repeat from here is a page of its own (PR-8, PR-9, PR-17). */}
      {next !== null && !next.retry && (
        <OutcomePanel page line={next} workHref={href(idPath)} declarationHref={href(`${idPath}/predaja/izjava`)} onBack={goBack}
          onReload={() => void load()} onRetry={() => void load()} onCheck={() => void check()} checking={checking}
          recheck={recheck.state} saved={saved} />
      )}
      {(work.kind === "empty" || ready !== null) && (next === null || next.retry) && (
        <FlowStep title={t.title} tag={panelTag} busy={sending} current={4}>
          <FlowDuo work paper={<WorkSheet nodes={ready?.nodes} />}>
            {work.kind === "empty" && <p role="status">{t.empty}</p>}
            {ready !== null && !offline && <RetentionNotice assignmentId={assignmentId} documentId={ready.documentId} />}
            {ready !== null && !offline && due !== null && <TimeLeft dueAt={due} />}
            {ready !== null && offline && (
              <>
                <dl className={look.facts}><Fact name={t.due}>{dueText}</Fact></dl>
                <p role="status" id={WHY_ID}>{t.offline}</p>
              </>
            )}
            {ready !== null && !offline && late_line !== null && (
              <>
                <p id="sb-late" role={closed ? "note" : undefined}>{late_line}</p>
                {closed && <p className="meta">{t.late.forbiddenMeta}</p>}
                {/* NF-S-PRODULJ-WEB: the student asks for a late submission; an approval makes the exception the step then reads. */}
                {closed && <RequestPanel assignmentId={assignmentId} kind="late_exception" dueAt={props.dueAt} port={props.requestPort} sendTone="secondary" />}
                {timing.kind === "exception" && <dl className={look.facts}><Fact name={t.late.exceptionDue}>{atOf(timing.until)}</Fact></dl>}
              </>
            )}
            {ready !== null && !offline && timing.kind === "extended" && (
              <p>{fill(t.extendedNote, { until: dayOf(timing.until) ?? timing.until, time: clockOf(timing.until) ?? "" })}</p>
            )}
            {ready !== null && !offline && late_line === null && timing.kind !== "extended" && (
              <>
                <dl className={cx(look.facts, flow.facts)}>
                  <Fact name={t.due}>{dueText}</Fact>
                  <Fact name={t.words}>{thousands(words)}</Fact>
                  {gate.kind === "not_required" && <Fact name={t.declarationRow}>{declarationWhy}</Fact>}
                  {conversationsRow(attached) !== null && <Fact name={t.conversationsRow}>{conversationsRow(attached)}</Fact>}
                </dl>
                {/* S-08 D13: the deadline could not be read; a role=alert frame, not a note. */}
                {stage.kind === "unavailable" && <LoadAlert body={t.stageUnavailable} />}
              </>
            )}
            {ready !== null && !offline && !closed && <LateRule assignmentId={assignmentId} past={late_line !== null} />}
            {ready !== null && !offline && <LengthLine words={words} requirements={requirements} workHref={href(idPath)} />}
            {next !== null && next.retry && lines.map((line, i) => (
              <p key={line} className={isErrorLine(next) ? outcome.error : undefined} id={i === 0 ? OUTCOME_ID : undefined} tabIndex={i === 0 ? -1 : undefined} role={i === lines.length - 1 ? "alert" : undefined}>{line}</p>
            ))}
            {!offline && !confirmed && ready !== null && next?.offer !== "declaration" && (
              <p id={WHY_ID}>{declarationWhy}{" "}
                {declareLabel !== null && <Button tone="ghost" size="small" onClick={() => setDeclaring(true)}>{declareLabel}</Button>}
              </p>
            )}
            {!offline && gate.kind === "unavailable" && ready !== null && <RowAction onClick={readGate}>{t.declarationRetry}</RowAction>}
            {next?.retry && next.offer === "declaration" && <p><Button tone="ghost" onClick={() => setDeclaring(true)}>{declareLabel ?? t.openDeclaration}</Button></p>}
            {sending && <p role="status" id={WHY_ID}><StepSpinner /> {retry.seconds === null ? t.inProgress : <RetryWaitText seconds={retry.seconds} />}</p>}
            <FlowFoot>
              <Button tone="secondary" onClick={goBack}>{t.back}</Button>
              <Button ref={mainSubmit} aria-disabled={!canSend || undefined} aria-describedby={describedBy}
                onClick={() => void openDialog()}>{sending ? t.inProgress : t.submit}</Button>
            </FlowFoot>
            {/* What the click means, right under it: when the submission counts and that the text is then locked. */}
            {ready !== null && !offline && !closed && <p className={flow.fine}>{timing.kind === "extended" ? t.noLonger : t.timeNote}</p>}
          </FlowDuo>
        </FlowStep>
      )}
      {ready !== null && (next === null || next.retry) && !offline && (
        <div className={flow.revised}><RevisionReview assignmentId={assignmentId} key={ready.documentId + ":" + ready.revision} work={ready} /></div>
      )}
      <DeclarationDialog assignmentId={assignmentId} open={declaring} declarationGate={declarationGate} onSignIn={() => goToSignIn(href(here))}
        onClose={() => { setDeclaring(false); readGate(); }} />
      {asked !== null ? (
        <div data-editor-look="" style={{ display: "contents" }}>
          {dialog && <TextChoice asked={asked} busy={sending} sendingMine={sendingLatest} onChoose={(choice) => void chooseText(choice)} onBack={closeDialog} onClose={closeDialog} />}
        </div>
      ) : newer === null ? (
        // PD-3 (PR-7): the focus on "Predaj rad"; for a late submission on its confirmation, the dialog's first control.
        <Dialog open={dialog} title={t.dialogTitle} onClose={closeDialog} dismissible={!sending} initialFocus={late ? undefined : submitButton}
          actions={(
            <>
              <Button ref={submitButton} busy={sending} aria-disabled={(lateHold && !sending) || !canConfirm || undefined}
                aria-describedby={lateHold && !sending ? LATE_WHY_ID : undefined}
                onClick={() => { if (!lateHold && canConfirm) void submit(); }}>{sending ? t.inProgress : unknown && ready !== null ? fill(t.device.submitVersion, { n: ready.revision }) : t.submit}</Button>
              {unknown && <Button tone="secondary" busy={sending} onClick={openWork}>{t.device.openWork}</Button>}
              <Button tone="secondary" busy={sending} onClick={closeDialog}>{t.cancel}</Button>
            </>
          )}>
          {unknown && ready !== null && <UnknownText revision={ready.revision} />}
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
