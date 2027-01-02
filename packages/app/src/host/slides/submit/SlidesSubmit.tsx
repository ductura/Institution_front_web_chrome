"use client";

// WEB-V13-PREDAJA: step 4 ("Predaja") of a slides work, mounted by host/student/submission/index.tsx
// (SubmitStepPage) when the assignment's kind is slides. It is the text submission's step with the
// document of a slides work: the same declaration gate (read from the server, PIL-K-IZJAVA-VRATA),
// the same route (submission.submit-fourth.post through submitWork), the same deadline stages,
// the same outcomes (a signed receipt is the only "predano"), and the same warning for a newer
// version on this device (INT-16). Only the check of the work differs: the slide count against
// the assignment's range (requirements.ts). Withdrawal and the history of submissions (step 5,
// AfterSubmission) do not depend on the kind of document and stay as they are.
import { Button, Dialog, StepSpinner, StepCheck } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { goToSignIn } from "../../../../../../src/client/api.ts";
import { openWork } from "../../../../../../src/client/evidence-ingest.ts";
import { useOnline } from "../../../../../../src/client/online-status.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import { readSubmissionState, submitWork, type SubmissionRead, type SubmitInput, type SubmitOutcome } from "../../../../../../src/client/submission.ts";
import { routerPath } from "../../../bases";
import { useHost } from "../../context";
import { oneAtATime, whileShown } from "../../student/submission/work-read";
import { Fact } from "../../student/look/Look";
import look from "../../student/look/look.module.css";
import { FlowFoot, FlowLoading, FlowNote, FlowStep } from "../../student/submission/steps/Flow";
import flow from "../../student/submission/steps/flow.module.css";
import { clockOf, dayOf } from "../../student/submission/steps/time";
import { deadlineNow } from "../../student/submission/submit/time-left";
import TimeLeft from "../../student/submission/submit/TimeLeft";
import { submitText as t } from "../../student/submission/submit/messages.hr";
import { stateForAttempt, submissionAttempt, submissionStateCall as local } from "../../student/submission/submit/attempt";
import { checkAnswer } from "../../student/submission/submit/check-answer";
import { atOf, fill, nextOf, thousands, type Answer, type Known, type Next, type SubmitStage } from "../../student/submission/submit/model";
import OutcomePanel, { OUTCOME_ID } from "../../student/submission/submit/OutcomePanel";
import LateRule from "../../student/submission/submit/LateRule";
import { dialogLateLine, isLate, lateLine, timingOf, timingTag, type Timing } from "../../student/submission/submit/timing";
import { useRecheck } from "../../student/submission/submit/use-recheck";
import { useSavedOnServer } from "../../student/submission/submit/use-saved-on-server";
import { submitConfirmed, waitForLatest, type Confirmed, type NewerChoice } from "../../student/submission/submit/newer-local";
import { deviceHasNewer, LATEST_EVERY_MS, LATEST_LIMIT_MS } from "../../student/submission/submit/local-hold";
import { takeChoice } from "../../student/submission/submit/newer-choice";
import { opensSending, serverGate, useDeclarationGate, declarationText, type GateRead } from "../../student/submission/summary/declaration-gate";
import { checkSlides, readSlidesWork, type SlideRange, type SlidesCheck, type SlidesWorkRead } from "./requirements";
import { slidesSubmitText as s } from "./messages.hr";
import { LoadAlert } from "../../states/States";
import styles from "./submit.module.css";

const WHY_ID = "slides-submission-why";
const LATE_WHY_ID = "slides-submission-late-why";

type Read = { readonly kind: "loading" } | SlidesWorkRead;

export type SlidesSubmitProps = {
  readonly assignmentId: string;
  readonly title: string;
  readonly stage: SubmitStage;
  readonly dueAt: string | null;
  readonly timing?: Timing;
  readonly declarationGate?: GateRead;
  /** The slide range of the assignment; `null` until the published contract carries one. */
  readonly slideRange?: SlideRange;
  /** The read of the work as the server confirmed it; the server's by default, a recorded one in tests. */
  readonly readWork?: (assignmentId: string) => Promise<SlidesWorkRead>;
};

const serverRead = (assignmentId: string): Promise<SlidesWorkRead> =>
  openWork(assignmentId).then(readSlidesWork).catch(() => ({ kind: "unavailable" as const }));

/** Why sending is closed for this check, in words; null when the check lets it through. */
export function checkLine(check: SlidesCheck): string | null {
  switch (check.kind) {
    case "ok": return null;
    case "empty": return s.empty;
    case "tooFew": return fill(s.tooFew, { min: check.min, count: check.count });
    case "tooMany": return fill(s.tooMany, { max: check.max, count: check.count });
    case "unreadableRange": return null; // the server checks on submission; the page only says so
  }
}

export default function SlidesSubmit(props: SlidesSubmitProps) {
  return <Step key={props.assignmentId} {...props} />;
}

function Step({ assignmentId, title, stage, dueAt, timing: given, declarationGate = serverGate, slideRange = null, readWork = serverRead }: SlidesSubmitProps) {
  const router = useRouter();
  const { base } = useHost();
  const online = useOnline();
  const href = (path: string) => appHref(base, path);
  const [work, setWork] = useState<Read>({ kind: "loading" });
  const [dialog, setDialog] = useState(false);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [newer, setNewer] = useState<{ readonly confirmed: Confirmed; readonly notSent: boolean } | null>(null);
  const choose = useRef<((choice: NewerChoice | null) => void) | null>(null);
  const latestButton = useRef<HTMLButtonElement>(null);
  const [next, setNext] = useState<Extract<Next, { go: null }> | null>(null);
  const [lateOk, setLateOk] = useState(false);
  const submitButton = useRef<HTMLButtonElement>(null);
  const timing = given ?? timingOf(stage, dueAt, null, Date.now());
  const idPath = `/student/radni-prostor/${encodeURIComponent(assignmentId)}`;
  const here = `${idPath}/predaja/slanje`;
  const attempt = useRef<SubmitInput | null>(null);
  const retryAttempt = useRef<SubmitInput | null>(null);
  const send = useRef(oneAtATime((target: SubmitInput) => {
    const input = submissionAttempt(target, retryAttempt.current);
    attempt.current = input;
    retryAttempt.current = null;
    return submitWork(input, { local });
  })).current;
  const ticket = useRef(0);
  const shown = useRef(false);

  const follow = useCallback((answer: Answer, known: Known = { requestedAt: null, alternative: false }) => {
    retryAttempt.current = answer.kind === "check" && answer.state.kind === "none" ? attempt.current : null;
    const step = nextOf(answer, { ...known, timing });
    if (step.go === null) {
      setNext(step);
      requestAnimationFrame(() => document.getElementById(OUTCOME_ID)?.focus());
    } else if (step.go === "receipt") router.push(routerPath(href(`${idPath}/predaja/potvrda`)));
    else if (step.go === "notice") router.push(routerPath(href(`/student/zadatak/${encodeURIComponent(assignmentId)}`)));
    else goToSignIn(href(here));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId, idPath, here, base, router, timing]);

  const load = useCallback(async () => {
    const mine = ++ticket.current;
    attempt.current = retryAttempt.current = null;
    setWork({ kind: "loading" });
    setNext(null);
    const read = await readWork(assignmentId);
    if (mine !== ticket.current) return;
    if (read.kind === "notFound") router.push(routerPath(href(`/student/zadatak/${encodeURIComponent(assignmentId)}`)));
    else if (read.kind === "signedOut") goToSignIn(href(here));
    else if (read.kind === "ready" && read.submitted) router.push(routerPath(href(`${idPath}/predaja/potvrda`)));
    else setWork(read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId, here, base, router]);

  const { gate, reload: readGate } = useDeclarationGate(assignmentId, declarationGate);
  const confirmed = opensSending(gate);
  useEffect(() => { if (gate.kind === "signedOut") goToSignIn(href(here)); }, [gate.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { shown.current = true; return () => { shown.current = false; }; }, []);
  useEffect(() => { void load(); return () => { ticket.current += 1; }; }, [load]);

  const ready = work.kind === "ready" ? work : null;
  const check = ready === null ? null : checkSlides(ready.document, slideRange);
  const checkText = check === null ? null : checkLine(check);
  const slides = ready === null ? 0 : ready.document.slides.length;

  const submit = async () => {
    if (ready === null || check === null || check.kind === "empty" || check.kind === "tooFew" || check.kind === "tooMany" || !online || sending) return;
    setSending(true);
    const generation = ticket.current;
    const result = await submitConfirmed({ documentId: ready.documentId, revision: ready.revision }, {
      hasNewer: deviceHasNewer,
      ask: (confirmedRevision, notSent) => {
        const kept = notSent ? null : takeChoice(assignmentId, confirmedRevision);
        return kept !== null ? Promise.resolve(kept) : new Promise<NewerChoice | null>((resolve) => {
          setSending(false);
          setNewer({ confirmed: confirmedRevision, notSent });
          choose.current = resolve;
          requestAnimationFrame(() => latestButton.current?.focus());
        });
      },
      // The slides saver of the workspace sends the newest version; this page waits, within a limit, for the server to confirm it.
      sendLatest: (target) => waitForLatest(target, {
        hasNewer: deviceHasNewer,
        readConfirmed: async () => {
          const read = await readWork(assignmentId);
          return read.kind === "ready" ? { documentId: read.documentId, revision: read.revision } : null;
        },
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        now: () => Date.now(), limitMs: LATEST_LIMIT_MS, everyMs: LATEST_EVERY_MS,
      }),
      submitRevision: (target) => {
        if (!shown.current || ticket.current !== generation) return Promise.resolve(null);
        setSending(true);
        return send({ assignmentId, documentId: target.documentId, revision: target.revision });
      },
    });
    if (ticket.current !== generation) return;
    choose.current = null;
    if (result.kind === "cancelled") {
      if (shown.current) { setNewer(null); setSending(false); setDialog(false); }
      return;
    }
    const outcome: SubmitOutcome | null = result.answer;
    if (outcome?.kind === "izjava") readGate();
    const state = outcome?.kind === "nedovrseno" ? await readAttempt() : null;
    if (ticket.current !== generation) return;
    const requestedAt = state?.kind === "ceka" ? state.requestedAt : null;
    whileShown(shown, (answer: SubmitOutcome) => {
      setSending(false); setNewer(null); setDialog(false); follow(answer, { requestedAt, alternative: false });
    })(outcome);
  };
  const pick = (choice: NewerChoice | null) => {
    const resolve = choose.current;
    if (resolve === null) return;
    choose.current = null;
    if (choice !== null) setSending(true);
    resolve(choice);
  };
  const readAttempt = async (): Promise<SubmissionRead> => {
    const sent = attempt.current;
    if (!sent) return { kind: "nepoznato" };
    const state = await readSubmissionState(local, assignmentId, sent.attemptId);
    return attempt.current === sent ? stateForAttempt(sent, state) : { kind: "nepoznato" };
  };
  const checked = async (state: SubmissionRead) => {
    const sent = attempt.current;
    if (!sent) return;
    const answer = await checkAnswer(assignmentId, state, undefined, sent.attemptId);
    if (shown.current && attempt.current === sent) follow(answer);
  };
  const recheck = useRecheck(next?.recheck === true, readAttempt, (state) => { void checked(state); });
  const checkState = async () => {
    if (next?.recheck === true) { recheck.readNow(); return; }
    if (checking) return;
    setChecking(true);
    await checked(await readAttempt());
    if (shown.current) setChecking(false);
  };
  const saved = useSavedOnServer(next?.offer === "retryWhenSaved" && ready !== null ? ready.documentId : null, deviceHasNewer);

  const late = isLate(timing);
  const closedByCheck = checkText !== null;
  const canSend = ready !== null && confirmed && online && !sending && !closedByCheck && (next === null || next.retry);
  const canConfirm = canSend || sending;
  const lateHold = late && !lateOk;
  const declarationWhy = declarationText(gate);
  const why = !online ? s.offline : checkText ?? (!confirmed ? declarationWhy : undefined);
  const closeDialog = () => {
    if (sending) return;
    if (choose.current !== null) pick(null);
    else setDialog(false);
  };
  const dueText = dueAt === null ? t.stageUnavailable : atOf(stage.kind === "extended" ? stage.until : stage.kind === "closed" ? stage.dueAt : dueAt);
  const lines = next === null ? [] : next.text;
  const offline = !online;
  const panelTag = offline ? t.offlineTag : timingTag(timing);
  const goBack = () => router.push(routerPath(href(`${idPath}/predaja/pregled`)));
  const late_line = lateLine(timing);
  const due = deadlineNow(timing, dueAt);
  const openDialog = () => { if (!canSend) return; setLateOk(false); setDialog(true); };

  return (
    <div className={flow.whole}>
      {work.kind === "loading" && <FlowLoading title={t.panelTitle} message={s.loading} current={4} />}
      {work.kind === "unavailable" && (
        <FlowStep title={t.panelTitle} current={4}><FlowNote>
          <LoadAlert body={s.loadError} />
          <FlowFoot><Button tone="secondary" onClick={() => void load()}>{t.retry}</Button></FlowFoot>
        </FlowNote></FlowStep>
      )}
      {work.kind === "notSlides" && (
        <FlowStep title={t.panelTitle} current={4}><FlowNote>
          <p role="alert">{s.notSlides}</p>
          <FlowFoot><Button tone="secondary" onClick={() => router.push(routerPath(href(idPath)))}>{s.openWorkspace}</Button></FlowFoot>
        </FlowNote></FlowStep>
      )}
      {next !== null && !next.retry && (
        <OutcomePanel page line={next} workHref={href(idPath)} declarationHref={href(`${idPath}/predaja/izjava`)} onBack={goBack}
          onReload={() => void load()} onRetry={() => void load()} onCheck={() => void checkState()} checking={checking}
          recheck={recheck.state} saved={saved} />
      )}
      {ready !== null && (next === null || next.retry) && (
        <FlowStep title={s.title} tag={panelTag} busy={sending} current={4}><FlowNote>
          {!offline && due !== null && <TimeLeft dueAt={due} />}
          {offline && (
            <>
              <dl className={look.facts}><Fact name={t.due}>{dueText}</Fact></dl>
              <p role="status" id={WHY_ID}>{s.offline}</p>
            </>
          )}
          {!offline && late_line !== null && (
            <>
              <p id="sb-late">{late_line}</p>
              {timing.kind === "exception" && <dl className={look.facts}><Fact name={t.late.exceptionDue}>{atOf(timing.until)}</Fact></dl>}
              <p>{s.noLonger}</p>
            </>
          )}
          {!offline && <LateRule assignmentId={assignmentId} past={late_line !== null} />}
          {!offline && timing.kind === "extended" && (
            <p>{fill(t.extendedNote, { until: dayOf(timing.until) ?? timing.until, time: clockOf(timing.until) ?? "" })}</p>
          )}
          {!offline && late_line === null && timing.kind !== "extended" && (
            <>
              <dl className={look.facts}>
                <Fact name={t.due}>{dueText}</Fact>
                <Fact name={s.slides}>{thousands(slides)}</Fact>
                {gate.kind === "not_required" && <Fact name={t.declarationRow}>{declarationWhy}</Fact>}
              </dl>
              {stage.kind === "unavailable" && <p role="note">{t.stageUnavailable}</p>}
              <p>{s.serverNote}</p>
            </>
          )}
          {checkText !== null && <p className={styles.rangeError} role="alert" id={WHY_ID}>{checkText}</p>}
          {check?.kind === "unreadableRange" && <p className={styles.rangeError} role="alert">{s.unreadableRange}</p>}
          {next !== null && next.retry && lines.map((line, i) => (
            <p key={line} id={i === 0 ? OUTCOME_ID : undefined} tabIndex={i === 0 ? -1 : undefined} role={i === lines.length - 1 ? "alert" : undefined}>{line}</p>
          ))}
          {!offline && !confirmed && next?.offer !== "declaration" && <p className={gate.kind === "unavailable" ? styles.rangeError : undefined} id={checkText === null ? WHY_ID : undefined}>{declarationWhy}</p>}
          {!offline && gate.kind === "unavailable" && <p><Button tone="secondary" onClick={readGate}>{t.declarationRetry}</Button></p>}
          {sending && <p role="status" id={WHY_ID}><StepSpinner /> {t.inProgress}</p>}
          <FlowFoot>
            <Button tone="secondary" onClick={goBack}>{t.back}</Button>
            <Button aria-disabled={!canSend || undefined} aria-describedby={why || sending ? WHY_ID : undefined} onClick={openDialog}>{sending ? t.inProgress : t.submit}</Button>
          </FlowFoot>
        </FlowNote></FlowStep>
      )}
      {newer === null ? (
        <Dialog open={dialog} title={s.title} onClose={closeDialog} dismissible={!sending} initialFocus={late ? undefined : submitButton}
          actions={(
            <>
              <Button ref={submitButton} busy={sending} aria-disabled={(lateHold && !sending) || !canConfirm || undefined}
                aria-describedby={lateHold && !sending ? LATE_WHY_ID : undefined}
                onClick={() => { if (!lateHold && canConfirm) void submit(); }}>{sending ? t.inProgress : t.submit}</Button>
              <Button tone="secondary" busy={sending} onClick={closeDialog}>{t.cancel}</Button>
            </>
          )}>
          <p className="note">{fill(s.dialogText, { title })}{gate.kind === "confirmed" ? t.dialogWithDeclaration : ""}{fill(s.dialogSlides, { n: thousands(slides) })}</p>
          <p className="note">{s.noLonger}</p>
          {late && (
            <>
              <p className="note">{dialogLateLine(timing)}</p>
              <StepCheck id="sb-late-ok" checked={lateOk} onChange={setLateOk} disabled={sending}>{t.lateConfirm}</StepCheck>
              {lateHold && <p className="meta" id={LATE_WHY_ID}>{t.lateConfirmWhy}</p>}
            </>
          )}
          {sending && <p className="note" role="status"><StepSpinner /> {t.inProgress}</p>}
        </Dialog>
      ) : (
        <Dialog open={dialog} title={t.newer.title} onClose={closeDialog} dismissible={!sending}
          error={newer.notSent && !sending ? fill(t.newer.notSent, { n: newer.confirmed.revision }) : undefined}
          actions={(
            <>
              <Button ref={latestButton} busy={sending} onClick={() => pick("latest")}>{t.newer.latest}</Button>
              <Button tone="secondary" busy={sending} onClick={() => pick("confirmed")}>{fill(t.newer.confirmed, { n: newer.confirmed.revision })}</Button>
              <Button tone="secondary" busy={sending} onClick={closeDialog}>{t.cancel}</Button>
            </>
          )}>
          <p className="note">{s.newerText}</p>
          {late && <p className="note">{dialogLateLine(timing)}</p>}
          {sending && <p className="note" role="status"><StepSpinner /> {t.inProgress}</p>}
        </Dialog>
      )}
    </div>
  );
}
