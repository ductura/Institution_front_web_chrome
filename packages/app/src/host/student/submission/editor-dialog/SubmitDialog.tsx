"use client";

// ED-PREDAJA: the prototype's submission dialog in the editor (docs/prototip/editor/app.js, `submit`):
// "Provjera", "Izjava", "Potvrda". Only how it is shown is the prototype's. What it does is step 4's
// own (useSubmit: readWork, the declaration gate, submitConfirmed over submitWork, the late rule) and
// the declaration dialog's (useDeclarationConfirm: the same step ports and confirmation), so the
// editor submits exactly as /rad/<id>/predaja/slanje does; those pages stay as the fallback.
// Kept from the app where the prototype differs: places in the text are warnings, never a stop
// (PRODUCT §5 rule 11); the declaration is confirmed on the server and sending stays closed until the
// gate opens it; "Potvrda" is PD-3's explicit confirmation, the receipt is the page /predaja/potvrda.
import { Button, Dialog, StepCheck, StepKv, StepLoading, StepSpinner } from "@ductura/ui";
import { useEffect, useRef, useState, type RefObject } from "react";

import { RevisionReview } from "../revision-review/RevisionReview";
import { goToSignIn } from "../../../../../../../src/client/api";
import StudentStatement from "../../statement/StudentStatement";
import type { AttachedCountRead } from "../declaration/attached-count";
import { canProceed } from "../declaration/model";
import { declarationStepText as dt } from "../../submission/declaration/messages.hr";
import type { StepPorts } from "../declaration/step-ports";
import { useDeclarationConfirm } from "../declaration/use-declaration-confirm";
import { serverGate, type GateRead } from "../summary/declaration-gate";
import { submitText as st } from "../submit/messages.hr";
import { fill, isErrorLine, type SubmitStage } from "../submit/model";
import outcome from "../submit/Outcome.module.css";
import OutcomePanel, { OUTCOME_ID } from "../submit/OutcomePanel";
import type { PageMarkRead } from "../submit/retry-halt";
import { RetryWaitText } from "../submit/retry-wait";
import { dialogSentence } from "../submit/SubmitStep";
import { dialogLateLine, type Timing } from "../submit/timing";
import { LATE_WHY_ID, useSubmit, WHY_ID } from "../submit/use-submit";
import { editorSubmitText as t } from "./messages.hr";
import { checkRows, verdictOf, type CheckGo, type CheckRow, type EditorChecks } from "./model";
import { Glyph } from "../../../editor/dialogs-b/Glyph";
import styles from "./SubmitDialog.module.css";

export type SubmitDialogProps = {
  readonly assignmentId: string;
  readonly title: string;
  readonly stage: SubmitStage;
  readonly dueAt: string | null;
  /** Where the deadline stands (timingForWork); null while it is read. */
  readonly timing: Timing | null;
  readonly open: boolean;
  readonly onClose: () => void;
  /** The editor's own checks (places, advice), read when the dialog opened; null without a text editor. */
  readonly checks: EditorChecks | null;
  /** Takes the editor's selection to a position in the text; the dialog closes after it. */
  readonly onGoToPos?: (pos: number) => void;
  readonly declarationGate?: GateRead;
  readonly ports?: StepPorts;
  readonly attachedConversations?: AttachedCountRead;
  readonly sessionMark?: PageMarkRead;
};

export const EDITOR_CONFIRM_ID = "sb-editor-confirm";
const CONFIRM_WHY_ID = "sb-editor-confirm-why";
const CONFIRM_LINE_ID = "sb-editor-confirm-line";

export default function SubmitDialog({ open, ...props }: SubmitDialogProps) {
  // Each opening reads the work, the gate and the declaration afresh, as step 4 and PD-10 do.
  if (!open) return null;
  if (props.timing === null) return <Loading onClose={props.onClose} />;
  return <Opened {...props} timing={props.timing} />;
}

// While the work is read, the focus starts on "Odustani" as before the sheet, not on the sheet's close X.
function Loading({ onClose }: { readonly onClose: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open sheet wide title={t.checkTitle} onClose={onClose} initialFocus={cancel}
      actions={<Button ref={cancel} tone="secondary" onClick={onClose}>{t.cancel}</Button>}>
      <StepLoading message={st.loading} />
    </Dialog>
  );
}

// While the work is being sent, the sheet's close X is held as Escape and the backdrop are (`dismissible`).
// @ductura/ui's Dialog has no prop for that yet, so the X of this dialog's own header is disabled here.
function useHeldClose(anchor: RefObject<HTMLElement | null>, held: boolean, step: Step) {
  useEffect(() => {
    const x = anchor.current?.closest("dialog")?.querySelector<HTMLButtonElement>(":scope > header button");
    if (!x) return;
    x.disabled = held;
    return () => { x.disabled = false; };
  }, [anchor, held, step]);
}

type Step = 0 | 2;

// ED-OGL-6: the sample's `.entry` rows of `submit()` (ogledni-rad review.js): a stop carries CircleAlert,
// a warning Info, as the sample marks `ok===false` and `ok===null`. The way to the place stays its own button.
// Lucide CircleAlert and Send as the sample's vendor/icons.js draws them, joined into one path each.
const CIRCLE_ALERT = "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 8v4M12 16h.01";
// Warnings take Lucide TriangleAlert from the same vendor set, so a stop and a warning differ by shape, not only colour.
const TRIANGLE_ALERT = "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01";
const SEND = "M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11zM21.854 2.147l-10.94 10.939";

function Row({ row, onGo }: { readonly row: CheckRow; readonly onGo: (go: CheckGo) => void }) {
  const label = row.go.kind === "pos" ? t.goToPlace : row.go.kind === "reload" ? t.goReload : t.goToFacts;
  const block = row.severity === "block";
  return (
    <div className={styles.entry} data-severity={row.severity}>
      <span className={`${styles.icon} ${block ? styles.block : styles.warn}`}><Glyph d={block ? CIRCLE_ALERT : TRIANGLE_ALERT} /></span>
      <span className={styles.text}>
        <b><span className={styles.srOnly}>{block ? t.blocks : t.warns}</span>{row.title}</b>
        <small>{row.detail}</small>
      </span>
      <button type="button" className={styles.go} onClick={() => onGo(row.go)}>{label}</button>
    </div>
  );
}

function Group({ title, rows, onGo }: { readonly title: string; readonly rows: readonly CheckRow[]; readonly onGo: (go: CheckGo) => void }) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={title}>
      <p className={styles.ptitle}>{title}</p>
      {rows.map((row) => <Row key={row.id} row={row} onGo={onGo} />)}
    </section>
  );
}

function Opened({ assignmentId, title, stage, dueAt, timing, onClose, checks, onGoToPos, declarationGate = serverGate, ports, attachedConversations, sessionMark }:
  Omit<SubmitDialogProps, "open" | "timing"> & { readonly timing: Timing }) {
  const s = useSubmit({ assignmentId, title, stage, dueAt, timing, declarationGate, attachedConversations, sessionMark });
  const { submit } = s;
  const signIn = () => goToSignIn(s.href(s.here));
  const decl = useDeclarationConfirm(assignmentId, declarationGate, signIn, ports);
  const [step, setStep] = useState<Step>(0);
  const intro = useRef<HTMLParagraphElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);

  // A confirmation the server now holds is read into step 4's gate too, so "Predaj rad" opens.
  useEffect(() => { if (decl.confirm === "saved") s.readGate(); }, [decl.confirm]); // eslint-disable-line react-hooks/exhaustive-deps
  // PD-3 closed without sending (the newer version left unchosen): back on "Izjava".
  useEffect(() => {
    if (step === 2 && !s.dialog && !s.sending && s.next === null && s.newer === null) setStep(0);
  }, [step, s.dialog, s.sending, s.next, s.newer]);
  // On every step change the focus goes to the step's first words; on "Potvrda" to "Predaj rad" (PD-3),
  // or for a late submission to its confirmation, as step 4 does.
  useEffect(() => {
    if (!opened.current) { opened.current = true; return; }
    if (step === 2) {
      const lateBox = document.getElementById("sb-late-ok");
      (s.late && lateBox instanceof HTMLElement ? lateBox : submitButton.current)?.focus();
    } else intro.current?.focus();
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const { blocks, warns } = checkRows({ online: !s.offline, work: s.work, timing: s.timing, stageUnavailable: stage.kind === "unavailable", editor: checks });
  const held = s.sending || (step === 0 && decl.confirm === "sending");
  // A hidden mark in each of the dialog's bodies finds that dialog's own header (the intro stands on "Izjava" only).
  const anchor = useRef<HTMLSpanElement>(null);
  useHeldClose(anchor, held, step);
  const close = () => {
    if (s.sending) return;
    s.closeDialog();
    onClose();
  };
  // An optional declaration can still have a form or draft. Keep the final submission
  // confirmation separate and wait for any voluntary confirmation already in flight.
  const notRequired = s.gate.kind === "not_required";
  const proceed = s.canSend && (notRequired ? decl.confirm !== "sending" : canProceed(decl.view, decl.confirm));
  const toConfirm = () => {
    if (!proceed) return;
    s.openDialog();
    setStep(2);
  };
  const back = () => {
    if (s.sending) return;
    s.closeDialog();
    setStep(0);
  };

  // STUD-6 (package `submit()`): one wide dialog. The info box, the checks, the declaration and its
  // confirmation stand together; "Potvrdi predaju" goes on to PD-3's explicit confirmation below, which sends.
  if (step === 0) {
    const loading = s.work.kind === "loading";
    const held = blocks.length > 0 || loading;
    const verdict = verdictOf(blocks, warns, loading);
    const go = (target: CheckGo) => {
      if (target.kind === "reload") void s.load();
      else if (target.kind === "pos" && onGoToPos) { onGoToPos(target.pos); close(); }
      else intro.current?.parentElement?.querySelector<HTMLElement>(`.${styles.infoBox}`)?.focus();
    };
    const ready = notRequired && decl.ready?.declared === null ? null : decl.ready;
    const why = s.offline ? st.offline : !s.confirmed ? s.declarationWhy : null;
    const blockedNow = held || !proceed;
    return (
      <Dialog open sheet wide title={st.submit} onClose={close} initialFocus={intro} dismissible={!held}
        actions={(
          <>
            <Button tone="secondary" onClick={close}>{t.cancel}</Button>
            <Button aria-disabled={blockedNow || undefined} aria-describedby={held ? undefined : proceed ? undefined : s.canSend ? CONFIRM_LINE_ID : s.describedBy} onClick={() => { if (!held) toConfirm(); }}><Glyph d={SEND} />{t.confirmSubmit}</Button>
          </>
        )}>
        <span ref={anchor} hidden />
        <div className={styles.infoBox} tabIndex={-1}>
          <b>{title}</b>
          <span>{fill(t.infoLine, { words: s.words, due: s.dueText })}</span>
        </div>
        <p ref={intro} tabIndex={-1} className={styles.intro}>
          {verdict === "blocked" ? <><b>{t.blocked}</b> {t.blockedRest}</> : verdict === "loading" ? null : verdict === "warnings" ? t.canWithWarnings : t.nothingBlocks}
        </p>
        {loading && <StepLoading message={st.loading} />}
        <Group title={t.blocksGroup} rows={blocks} onGo={go} />
        <Group title={t.warnsGroup} rows={warns} onGo={go} />
        {s.work.kind === "unavailable" && <Button tone="secondary" size="small" onClick={() => void s.load()}>{st.retry}</Button>}
        {s.work.kind === "ready" && !s.offline && <RevisionReview assignmentId={assignmentId} key={s.work.documentId + ":" + s.work.revision} work={s.work} />}
        <p className={styles.ptitle}>{t.tools}</p>
        {decl.view === "loading" && <StepLoading message={dt.dialogLoading} />}
        {decl.view === "error" && (
          <>
            <p className="note" role="alert">{dt.error}</p>
            <Button tone="secondary" size="small" onClick={decl.reload}>{dt.retry}</Button>
          </>
        )}
        {ready !== null && (ready.declared === null ? <p className={styles.muted}>{dt.emptyDeclared}</p> : (
          <div className={styles.q}>
            <StepKv label={dt.tools}>{ready.declared.tools}</StepKv>
            <StepKv label={dt.purpose}>{ready.declared.purpose}</StepKv>
            <StepKv label={dt.phase}>{ready.declared.phase}</StepKv>
            <StepKv label={dt.humanHelp}>{ready.declared.humanHelp.text}</StepKv>
          </div>
        ))}
        {decl.step?.kind === "read" && (
          <StudentStatement port={decl.ports.statement} assignmentId={assignmentId} read={decl.step.statement} onReload={decl.reload} onSignIn={signIn} />
        )}
        <p className={styles.ptitle}>{t.authorship}</p>
        {!notRequired && decl.again && <p className="note" role="status">{dt.staleNotice}</p>}
        {notRequired && <p className={styles.muted}>{s.declarationWhy}</p>}
        {ready !== null && (
          <>
            <label className={styles.check} htmlFor={EDITOR_CONFIRM_ID}>
              <input type="checkbox" id={EDITOR_CONFIRM_ID} checked={decl.confirm === "saved"} disabled={!decl.confirmable}
                aria-describedby={ready.declared === null ? CONFIRM_WHY_ID : undefined}
                onChange={(event) => void decl.send(event.target.checked)} />
              <span id={CONFIRM_LINE_ID}>{decl.again ? dt.confirmAgain : dt.confirm}</span>
            </label>
            {ready.declared === null && <p className={styles.muted} id={CONFIRM_WHY_ID}>{dt.fillFirst}</p>}
            {decl.line !== null && <p className="note" role={decl.line.role}>{decl.line.text}</p>}
          </>
        )}
        {why !== null && !s.canSend && <p className={styles.muted} id={WHY_ID}>{why}</p>}
        {!s.offline && s.gate.kind === "unavailable" && (
          <Button tone="secondary" size="small" onClick={() => { s.readGate(); decl.reload(); }}>{st.declarationRetry}</Button>
        )}
      </Dialog>
    );
  }

  // "Potvrda": PD-3 (PR-7) as on step 4, with the newer version on this device (INT-16) and the outcome.
  if (s.newer !== null) {
    const newer = s.newer;
    return (
      <Dialog open sheet title={st.newer.title} onClose={close} initialFocus={intro} dismissible={!s.sending}
        error={newer.notSent && !s.sending ? fill(st.newer.notSent, { n: newer.confirmed.revision }) : undefined}
        actions={(
          <>
            <Button tone="secondary" busy={s.sending} onClick={back}>{t.back}</Button>
            <Button tone="secondary" busy={s.sending} onClick={() => s.pick("confirmed")}>{fill(st.newer.confirmed, { n: newer.confirmed.revision })}</Button>
            <Button ref={s.latestButton} busy={s.sending} onClick={() => s.pick("latest")}>{st.newer.latest}</Button>
          </>
        )}>
        <span ref={anchor} hidden />
        <p className="note">{st.newer.text}</p>
        {s.late && <p className="note">{dialogLateLine(s.timing)}</p>}
        {s.sending && <p className="note" role="status"><StepSpinner /> {s.retry.seconds !== null ? <RetryWaitText seconds={s.retry.seconds} /> : s.sendingLatest ? st.newer.sendingLatest : st.inProgress}</p>}
      </Dialog>
    );
  }
  if (s.next !== null && !s.next.retry) {
    return (
      <Dialog open sheet title={st.dialogTitle} onClose={close} initialFocus={intro} dismissible={!held}
        actions={<Button tone="secondary" onClick={close}>{t.cancel}</Button>}>
        <span ref={anchor} hidden />
        {/* STUD-6 (package `receipt()`): the same infoBox of the work above the outcome, and the way to the full receipt page. */}
        <div className={styles.infoBox}><b>{title}</b><span>{fill(t.infoLine, { words: s.words, due: s.dueText })}</span></div>
        <OutcomePanel line={s.next} workHref={s.href(s.idPath)} declarationHref={s.href(`${s.idPath}/predaja/izjava`)} onBack={close}
          onReload={() => void s.load()} onRetry={() => void s.load()} onCheck={() => void s.check()} checking={s.checking}
          recheck={s.recheck.state} saved={s.saved} />
        <p><a href={s.href(`${s.idPath}/predaja/potvrda`)}>{t.receiptPage}</a></p>
      </Dialog>
    );
  }
  const next = s.next;
  const attached = s.gate.kind === "confirmed" && s.attached !== null && s.attached !== "loading" ? s.attached.attached : 0;
  return (
    <Dialog open sheet title={st.dialogTitle} onClose={close} initialFocus={intro} dismissible={!s.sending}
      actions={(
        <>
          <Button tone="secondary" aria-disabled={s.sending || undefined} onClick={back}>{t.back}</Button>
          <Button ref={submitButton} busy={s.sending} aria-disabled={(s.lateHold && !s.sending) || !s.canConfirm || undefined}
            aria-describedby={s.lateHold && !s.sending ? LATE_WHY_ID : undefined}
            onClick={() => { if (!s.lateHold && s.canConfirm) void submit(); }}>{s.sending ? st.inProgress : st.submit}</Button>
        </>
      )}>
      <span ref={anchor} hidden />
      {/* F4-PRE-R02: the conversations go with a confirmed declaration only; unknown counts as none named. */}
      <p className="note">{dialogSentence(title, s.gate.kind === "confirmed", attached, s.words)}</p>
      <p className="note">{st.noLonger}</p>
      {s.late && (
        <>
          <p className="note">{dialogLateLine(s.timing)}</p>
          <StepCheck id="sb-late-ok" checked={s.lateOk} onChange={s.setLateOk} disabled={s.sending}>{st.lateConfirm}</StepCheck>
          {s.lateHold && <p className="meta" id={LATE_WHY_ID}>{st.lateConfirmWhy}</p>}
        </>
      )}
      {next !== null && next.retry && s.lines.map((line, i) => (
        <p key={line} className={isErrorLine(next) ? `note ${outcome.error}` : "note"} id={i === 0 ? OUTCOME_ID : undefined}
          tabIndex={i === 0 ? -1 : undefined} role={i === s.lines.length - 1 ? "alert" : undefined}>{line}</p>
      ))}
      {s.sending && <p className="note" role="status" id={WHY_ID}><StepSpinner /> {s.retry.seconds === null ? st.inProgress : <RetryWaitText seconds={s.retry.seconds} />}</p>}
    </Dialog>
  );
}
