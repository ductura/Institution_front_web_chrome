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
import { useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";

import { RetentionNotice } from "../submit/RetentionNotice";
import { RevisionReview } from "../revision-review/RevisionReview";
import SourceCheck from "../existence/SourceCheck";
import { goToSignIn } from "../../../../../../../src/client/api";
import StudentStatement from "../../statement/StudentStatement";
import type { AttachedCountRead } from "../declaration/attached-count";
import { canProceed } from "../declaration/model";
import { declarationStepText as dt } from "../../submission/declaration/messages.hr";
import type { StepPorts } from "../declaration/step-ports";
import { useDeclarationConfirm } from "../declaration/use-declaration-confirm";
import { beforeSubmission, serverGate, type GateRead } from "../summary/declaration-gate";
import { submitText as st } from "../submit/messages.hr";
import { fill, isErrorLine, isRefused, type SubmitStage } from "../submit/model";
import outcome from "../submit/Outcome.module.css";
import OutcomePanel, { OUTCOME_ID } from "../submit/OutcomePanel";
import type { PageMarkRead } from "../submit/retry-halt";
import { RetryWaitText } from "../submit/retry-wait";
import { dialogSentence, type SubmitStepProps } from "../submit/SubmitStep";
import { TextChoice, UnkeptText, UnknownText } from "../submit/TextChoice";
import { LateRuleLines } from "../submit/LateRule";
import { useLateRule, type LateRuleRead } from "../submit/late-rule";
import { dialogLateLine, lateLine, type Timing } from "../submit/timing";
import { LATE_WHY_ID, useSubmit, WHY_ID } from "../submit/use-submit";
import type { RequirementsRead } from "../length/use-requirements";
import { rehearsalMessagesHr as rehearsal } from "../../../../../../../src/components/editor/submission-rehearsal/messages.hr";
import AssignmentRule from "./AssignmentRule";
import { checkGroups } from "./check-groups.hr";
import { editorSubmitText as t } from "./messages.hr";
import MissingNote, { NO_MISSING, unsentMissing, type MissingState } from "./MissingNote";
import { missingNoteText } from "./missing-note.hr";
import { checkRows, verdictOf, type CheckGo, type CheckRow, type EditorChecks } from "./model";
import { OglIcon, OglNote, oglStyles as og } from "../../../../../../../src/components/editor/ogl-dialog/parts";
import styles from "./SubmitDialog.module.css";
import type { ReadRules } from "../../../editor/format-check/format-rules-port";
import { useFormatRows } from "./use-format-rows";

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
  /** The assignment's word range; the server's by default, a recorded one in tests. */
  readonly readRequirements?: RequirementsRead;
  /** 5-M21: the assignment's rule after the deadline; the server's by default, a recorded one in tests. */
  readonly readLateRule?: LateRuleRead;
  /** The assignment's form rules; the server's by default, recorded ones in tests. */
  readonly readFormatRules?: ReadRules;
  /** OPORAVAK-SLANJA: puts the text of this device over the version named, and where the deadline stands after a choice. */
  readonly takeText?: SubmitStepProps["takeText"];
  readonly keepText?: SubmitStepProps["keepText"];
  /** Downloads the text of the open sheet as a file. */
  readonly exportText?: () => void;
  readonly refreshTiming?: SubmitStepProps["refreshTiming"];
};

export const EDITOR_CONFIRM_ID = "sb-editor-confirm";
const CONFIRM_WHY_ID = "sb-editor-confirm-why";
const CONFIRM_LINE_ID = "sb-editor-confirm-line";
const BLOCK_ID = "sb-editor-block";
const LOADING_ID = "sb-editor-loading";
const REVIEW_ID = "sb-editor-review";
const LOCK_ID = "sb-editor-lock";
const LENGTH_ID = "sb-editor-length";
const MISSING_ID = "sb-editor-missing";

export default function SubmitDialog({ open, ...props }: SubmitDialogProps) {
  // GR-107: kept over closing, so "Idi na mjesto u radu" does not lose what was typed.
  const [missing, setMissing] = useState<MissingState>(NO_MISSING);
  // Each opening reads the work, the gate and the declaration afresh, as step 4 and PD-10 do.
  if (!open) return null;
  if (props.timing === null) return <Loading onClose={props.onClose} />;
  return <Opened {...props} timing={props.timing} missing={missing} setMissing={setMissing} />;
}

// While the work is read, the focus starts on "Odustani" as before the sheet, not on the sheet's close X.
function Loading({ onClose }: { readonly onClose: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open sheet wide title={t.checkTitle} onClose={onClose} initialFocus={cancel}
      >
      <span className={og.scope} hidden />
      <div className={styles.stack}>
        <StepLoading message={st.loading} />
        <div className={og.foot}>
          <button ref={cancel} type="button" className={og.quiet} onClick={onClose}>{t.cancel}</button>
        </div>
      </div>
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

// ED-PARITET-STUDENT: the sample's `entry(act, ok ? 'Check' : ok === false ? 'CircleAlert' : 'Info', title, desc)` rows of
// `submit()` (ogledni-rad review.js) in one series, fulfilled ones included. A stop carries CircleAlert and says so in words,
// a warning Info. Where the row leads ("Idi na mjesto u radu" ...) stays in its name for assistive technology.
const ROW_ICON = { block: "CircleAlert", warn: "Info", ok: "Check", info: "Info" } as const;
const ROW_WORD = { block: null, warn: t.warns, ok: t.inOrder, info: null } as const;

function Row({ row, onGo, descriptionId }: { readonly descriptionId: string | undefined; readonly row: CheckRow; readonly onGo: (go: CheckGo) => void }) {
  const label = row.go.kind === "pos" ? t.goToPlace : row.go.kind === "reload" ? t.goReload : t.goToFacts;
  const word = ROW_WORD[row.severity];
  return (
    <button type="button" className={og.entry} data-severity={row.severity} data-go={row.go.kind}
      title={label} onClick={() => onGo(row.go)}>
      <OglIcon name={ROW_ICON[row.severity]} />
      <span id={descriptionId}>
        <b>{row.severity === "block" ? t.blocks : word !== null && <span className={styles.srOnly}>{word}</span>}{row.title}</b>
        <small className={styles.sub}>{row.detail}<span className={styles.srOnly}>{`, ${label}`}</span></small>
      </span>
      <OglIcon name="ChevronRight" size={15} />
    </button>
  );
}

function Opened({ assignmentId, title, stage, dueAt, timing, onClose, checks, onGoToPos, declarationGate = serverGate, ports, attachedConversations, sessionMark, readRequirements, readLateRule, readFormatRules, takeText, keepText, exportText, refreshTiming, missing, setMissing }:
  Omit<SubmitDialogProps, "open" | "timing"> & { readonly timing: Timing; readonly missing: MissingState; readonly setMissing: Dispatch<SetStateAction<MissingState>> }) {
  const s = useSubmit({ assignmentId, title, stage, dueAt, timing, declarationGate, attachedConversations, sessionMark, readRequirements, takeText, keepText, refreshTiming });
  const { submit } = s;
  const lateRule = useLateRule(assignmentId, readLateRule);
  const signIn = () => goToSignIn(s.href(s.here));
  const decl = useDeclarationConfirm(assignmentId, declarationGate, signIn, ports);
  const [step, setStep] = useState<Step>(0);
  const intro = useRef<HTMLParagraphElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);

  // A confirmation the server now holds is read into step 4's gate too, so "Predaj rad" opens.
  useEffect(() => { if (decl.confirm === "saved") s.readGate(); }, [decl.confirm]); // eslint-disable-line react-hooks/exhaustive-deps
  // The declaration belongs to one version: after another one was sent, it is read again.
  const revision = s.ready?.revision;
  const readFor = useRef(revision);
  useEffect(() => {
    if (revision === undefined) return;
    if (readFor.current !== undefined && readFor.current !== revision) decl.reload();
    readFor.current = revision;
  }, [revision]); // eslint-disable-line react-hooks/exhaustive-deps
  // PD-3 closed without sending (the newer version left unchosen): back on "Izjava".
  useEffect(() => {
    if (step === 2 && !s.dialog && !s.sending && s.next === null && s.newer === null) setStep(0);
  }, [step, s.dialog, s.sending, s.next, s.newer]);
  // On every step change the focus goes to the step's first words; on "Potvrda" to "Predaj rad" (PD-3),
  // or for a late submission to its confirmation, as step 4 does.
  useEffect(() => {
    if (!opened.current) { opened.current = true; return; }
    if (step === 2) {
      if (s.asked !== null) return;
      const lateBox = document.getElementById("sb-late-ok");
      (s.late && lateBox instanceof HTMLElement ? lateBox : submitButton.current)?.focus();
    } else intro.current?.focus();
  }, [step, s.asked === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const format = useFormatRows(assignmentId, s.work, readFormatRules);
  const { blocks, ...own } = checkRows({ online: !s.offline, work: s.work, timing: s.timing, stageUnavailable: stage.kind === "unavailable", editor: checks, length: s.length,
    words: s.work.kind === "ready" && s.requirements?.kind === "ready"
      ? { count: s.words, ranged: (s.requirements.wordRange?.min ?? s.requirements.wordRange?.max ?? null) !== null } : null });
  const warns = [...own.warns, ...format.warns];
  const rest = [...own.rest, ...format.rest];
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
    void s.openDialog().then((opens) => { if (opens) setStep(2); });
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
    // A blocking check or a loading read stops "Potvrdi predaju"; only sending (outer held) stops closing.
    const stop = blocks.length > 0 || loading;
    const verdict = verdictOf(blocks, warns, loading);
    // Keep the rehearsal's declaration blocker separate from the work's advisory rows.
    const declarationBlock = beforeSubmission(s.gate, null).items.find(item => item.blocks);
    const summary = declarationBlock?.text ?? (s.gate.kind === "loading" ? rehearsal.declarationChecking
      : !proceed ? null : verdict === "warnings" ? t.canWithWarnings : t.nothingBlocks);
    const go = (target: CheckGo) => {
      if (target.kind === "reload") void s.load();
      else if (target.kind === "pos" && onGoToPos) { onGoToPos(target.pos); close(); }
      else intro.current?.parentElement?.querySelector<HTMLElement>(`.${styles.infoBox}`)?.focus();
    };
    const ready = notRequired && decl.ready?.declared === null ? null : decl.ready;
    const why = s.offline ? st.offline : !s.confirmed ? s.declarationWhy : null;
    const blockedNow = stop || !proceed || s.opening;
    // Keep the reason attached even when a long revision review puts it off screen.
    const reason = blocks.length ? BLOCK_ID : loading || s.opening ? LOADING_ID : proceed ? undefined
      : s.canSend && ready ? CONFIRM_LINE_ID : s.describedBy;
    return (
      <Dialog open sheet wide title={st.submit} onClose={close} initialFocus={intro} dismissible={!held}
        >
        <span ref={anchor} className={og.scope} hidden />
        <div className={styles.stack} data-submit-stage="review">
        <div className={styles.infoBox} tabIndex={-1}>
          <b>{title}</b>
          <p>{fill(t.infoLine, { words: s.words, due: s.dueText })}</p>
          {!s.offline && <LateRuleLines rule={lateRule} past={lateLine(s.timing) !== null} />}
          {s.requirements !== null && s.requirements.kind !== "ready" && <p>{rehearsal.rangeUnavailable}</p>}
        </div>
        <p ref={intro} tabIndex={-1} className={styles.intro} aria-live="polite" aria-atomic="true">
          {verdict === "blocked" ? <b>{t.blocked}</b> : verdict === "loading" ? null : summary}
        </p>
        {loading && <div id={LOADING_ID}><StepLoading message={st.loading} /></div>}
        <section aria-label={t.checksLabel}>
          {([["block", blocks], ["warn", warns], ["other", rest]] as const).map(([kind, rows]) =>
            rows.length > 0 && (
              <div key={kind} role="group" aria-labelledby={`sb-checks-${kind}`}>
                <h3 id={`sb-checks-${kind}`} className={og.group}>{checkGroups[kind]}</h3>
                {rows.map((row, i) => <Row key={row.id} row={row} onGo={go}
                  descriptionId={kind === "block" && i === 0 ? BLOCK_ID : undefined} />)}
              </div>
            ))}
        </section>
        {s.work.kind === "ready" && <MissingNote assignmentId={assignmentId} online={!s.offline} state={missing} onState={setMissing} />}
        {s.work.kind === "unavailable" && <Button tone="secondary" size="small" onClick={() => void s.load()}>{st.retry}</Button>}
        {/* E12: advice on its own button; it gives the window nothing, so it never holds "Potvrdi predaju". */}
        {s.work.kind === "ready" && !s.offline && <SourceCheck assignmentId={assignmentId} key={"sources:" + s.work.documentId + ":" + s.work.revision} />}
        {s.work.kind === "ready" && !s.offline && <RetentionNotice assignmentId={assignmentId} documentId={s.work.documentId} />}
        {s.work.kind === "ready" && !s.offline && <RevisionReview assignmentId={assignmentId} key={s.work.documentId + ":" + s.work.revision} work={s.work} />}
        <h3 className={og.group}>{t.tools}</h3>
        <AssignmentRule assignmentId={assignmentId} />
        {decl.view === "loading" && <StepLoading message={dt.dialogLoading} />}
        {decl.view === "error" && (
          <>
            <p className="note" role="alert">{dt.error}</p>
            <Button tone="secondary" size="small" onClick={decl.reload}>{dt.retry}</Button>
          </>
        )}
        {ready !== null && (ready.declared === null ? <OglNote>{dt.emptyDeclared}</OglNote> : (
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
        <h3 className={og.group}>{t.authorship}</h3>
        {!notRequired && decl.again && <p className="note" role="status">{dt.staleNotice}</p>}
        {notRequired && <OglNote>{s.declarationWhy}</OglNote>}
        {ready !== null && (
          <>
            <label className={og.check} htmlFor={EDITOR_CONFIRM_ID}>
              <input type="checkbox" id={EDITOR_CONFIRM_ID} checked={decl.confirm === "saved"} disabled={ready.declared === null}
                aria-describedby={ready.declared === null ? CONFIRM_WHY_ID : undefined}
                onChange={(event) => void decl.send(event.target.checked)} />
              <span id={CONFIRM_LINE_ID}>{decl.again ? dt.confirmAgain : dt.confirm}</span>
            </label>
            {ready.declared === null && <OglNote id={CONFIRM_WHY_ID}>{dt.fillFirst}</OglNote>}
            {decl.line !== null && <p className="note" role={decl.line.role}>{decl.line.text}</p>}
          </>
        )}
        {why !== null && !s.canSend && <OglNote id={WHY_ID}>{why}</OglNote>}
        {!s.offline && s.gate.kind === "unavailable" && (
          <Button tone="secondary" size="small" onClick={() => { s.readGate(); decl.reload(); }}>{st.declarationRetry}</Button>
        )}
        {/* The open sheet and the server are read before the confirmation: said beside the button that waits for them. */}
        {s.opening && !loading && <p id={LOADING_ID} className="note" role="status"><StepSpinner /> {st.loading}</p>}
        {/* The sample's `footer(...)`: .foot with the quiet "Odustani" and the one gold .primary, at the end of the body. */}
        <div className={og.foot}>
          <button type="button" className={og.quiet} onClick={close}>{t.cancel}</button>
          <button type="button" className={`${og.primary} ${blockedNow ? styles.held : ""}`} aria-disabled={blockedNow || undefined}
            aria-busy={s.opening || undefined} aria-describedby={reason} onClick={() => { if (!stop) toConfirm(); }}>
            <OglIcon name="Send" />{t.confirmSubmit}
          </button>
        </div>
        </div>
      </Dialog>
    );
  }

  if (s.asked !== null) {
    return <TextChoice asked={s.asked} busy={s.sending} sendingMine={s.sendingLatest} onChoose={(choice) => void s.chooseText(choice)} onBack={back} onClose={close} />;
  }
  // "Potvrda": PD-3 (PR-7) as on step 4, with the newer version on this device (INT-16) and the outcome.
  if (s.newer !== null) {
    const newer = s.newer;
    return (
      <Dialog open sheet title={st.newer.title} onClose={close} initialFocus={intro} dismissible={!s.sending}
        error={newer.notSent && !s.sending ? fill(st.newer.notSent, { n: newer.confirmed.revision }) : undefined}
        >
        <span ref={anchor} className={og.scope} hidden />
        <div className={styles.stack} data-submit-stage="version">
          <p className="note">{st.newer.text}</p>
          {unsentMissing(missing) && <p className="note">{missingNoteText.unsent}</p>}
          {s.late && <><p className="note">{dialogLateLine(s.timing)}</p><LateRuleLines rule={lateRule} past className="note" /></>}
          {s.sending && <p className="note" role="status"><StepSpinner /> {s.retry.seconds !== null ? <RetryWaitText seconds={s.retry.seconds} /> : s.sendingLatest ? st.newer.sendingLatest : st.inProgress}</p>}
          <div className={og.foot}>
            <button type="button" className={`${og.quiet} ${s.sending ? styles.held : ""}`} aria-disabled={s.sending || undefined} aria-busy={s.sending || undefined} onClick={back}>{t.back}</button>
            <button type="button" className={`${og.soft} ${s.sending ? styles.held : ""}`} aria-disabled={s.sending || undefined} aria-busy={s.sending || undefined} onClick={() => s.pick("confirmed")}>{fill(st.newer.confirmed, { n: newer.confirmed.revision })}</button>
            <button type="button" ref={s.latestButton} className={`${og.primary} ${s.sending ? styles.held : ""}`} aria-disabled={s.sending || undefined} aria-busy={s.sending || undefined} onClick={() => s.pick("latest")}>{st.newer.latest}</button>
          </div>
        </div>
      </Dialog>
    );
  }
  if (s.next !== null && !s.next.retry) {
    return (
      <Dialog open sheet title={st.dialogTitle} onClose={close} initialFocus={intro} dismissible={!held}
        >
        <span ref={anchor} className={og.scope} hidden />
        <div className={styles.stack}>
          {/* STUD-6 (package `receipt()`): the same infoBox of the work above the outcome, and the way to the full receipt page. */}
          <div className={styles.infoBox}><b>{title}</b><p>{fill(t.infoLine, { words: s.words, due: s.dueText })}</p></div>
          <OutcomePanel line={s.next} workHref={s.href(s.idPath)} declarationHref={s.href(`${s.idPath}/predaja/izjava`)} onBack={close}
            onReload={() => void s.load()} onRetry={() => void s.load()} onCheck={() => void s.check()} checking={s.checking}
            recheck={s.recheck.state} saved={s.saved} />
          {!isRefused(s.next) && <p><a href={s.href(`${s.idPath}/predaja/potvrda`)}>{t.receiptPage}</a></p>}
          <div className={og.foot}>
            <button type="button" className={og.quiet} onClick={close}>{t.cancel}</button>
          </div>
        </div>
      </Dialog>
    );
  }
  const next = s.next;
  const attached = s.gate.kind === "confirmed" && s.attached !== null && s.attached !== "loading" ? s.attached.attached : 0;
  return (
    <Dialog open sheet title={st.dialogTitle} onClose={close} initialFocus={intro} dismissible={!s.sending}
      >
      <span ref={anchor} className={og.scope} hidden />
      <div className={styles.stack} data-submit-stage="confirm">
        {s.unknown && s.ready !== null && <UnknownText revision={s.ready.revision} />}
        {s.unkept && s.ready !== null && <UnkeptText revision={s.ready.revision} onExport={exportText} />}
        {/* F4-PRE-R02: the conversations go with a confirmed declaration only; unknown counts as none named. */}
        <p id={REVIEW_ID} className="note">{dialogSentence(title, s.gate.kind === "confirmed", attached, s.words)}</p>
        {s.length !== null && <p id={LENGTH_ID} className="note" data-word-range={s.length.kind}><b>{s.length.title}.</b> {s.length.text}</p>}
        {unsentMissing(missing) && <p id={MISSING_ID} className="note">{missingNoteText.unsent}</p>}
        <p id={LOCK_ID} className="note">{st.noLonger}</p>
        {s.late && (
          <>
            <p className="note">{dialogLateLine(s.timing)}</p>
            <LateRuleLines rule={lateRule} past className="note" />
            <StepCheck id="sb-late-ok" checked={s.lateOk} onChange={s.setLateOk} disabled={s.sending}>{st.lateConfirm}</StepCheck>
            {s.lateHold && <p className="meta" id={LATE_WHY_ID}>{st.lateConfirmWhy}</p>}
          </>
        )}
        {next !== null && next.retry && s.lines.map((line, i) => (
          <p key={line} className={isErrorLine(next) ? `note ${outcome.error}` : "note"} id={i === 0 ? OUTCOME_ID : undefined}
            tabIndex={i === 0 ? -1 : undefined} role={i === s.lines.length - 1 ? "alert" : undefined}>{line}</p>
        ))}
        {s.sending && <p className="note" role="status" id={WHY_ID}><StepSpinner /> {s.retry.seconds !== null ? <RetryWaitText seconds={s.retry.seconds} /> : s.sendingLatest ? st.newer.sendingLatest : st.inProgress}</p>}
        <div className={og.foot}>
          <button type="button" className={`${og.quiet} ${s.sending ? styles.held : ""}`} aria-disabled={s.sending || undefined} onClick={back}>{t.back}</button>
          {s.unknown && <button type="button" className={`${og.quiet} ${s.sending ? styles.held : ""}`} aria-disabled={s.sending || undefined} onClick={close}>{st.device.openWork}</button>}
          <button type="button" ref={submitButton} className={`${og.primary} ${s.sending || (s.lateHold && !s.sending) || !s.canConfirm ? styles.held : ""}`}
            aria-busy={s.sending || undefined} aria-disabled={s.sending || (s.lateHold && !s.sending) || !s.canConfirm || undefined}
            aria-describedby={s.sending ? WHY_ID : s.lateHold ? LATE_WHY_ID : `${REVIEW_ID}${s.length === null ? "" : ` ${LENGTH_ID}`}${unsentMissing(missing) ? ` ${MISSING_ID}` : ""} ${LOCK_ID}`}
            onClick={() => { if (!s.sending && !s.lateHold && s.canConfirm) void submit(); }}>{(s.unknown || s.unkept) && s.ready !== null ? (s.sending ? st.inProgress : fill(st.device.submitVersion, { n: s.ready.revision }))
              : <><OglIcon name="Send" />{s.sending ? st.inProgress : st.submit}</>}</button>
        </div>
      </div>
    </Dialog>
  );
}
