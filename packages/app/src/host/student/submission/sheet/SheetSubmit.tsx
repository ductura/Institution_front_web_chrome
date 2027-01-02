"use client";

import { Button, Dialog, StepCheck, StepSpinner } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { goToSignIn } from "../../../../../../../src/client/api";
import { readOnline, useOnline } from "../../../../../../../src/client/online-status";
import { submitWork, type SubmitInput } from "../../../../../../../src/client/submission";
import { appHref } from "../../../../../../../src/components/shell/nav";
import { routerPath } from "../../../../bases";
import { useHost } from "../../../context";
import { LoadAlert } from "../../../states/States";
import { Fact } from "../../look/Look";
import look from "../../look/look.module.css";
import { FlowFoot, FlowLoading, FlowNote, FlowStep } from "../steps/Flow";
import flow from "../steps/flow.module.css";
import StepLink from "../steps/StepLink";
import { checkAnswer } from "../submit/check-answer";
import { atOf, fill, nextOf, thousands, type Answer, type Line } from "../submit/model";
import OutcomePanel, { OUTCOME_ID } from "../submit/OutcomePanel";
import { submitText as t } from "../submit/messages.hr";
import { useRetryHalt } from "../submit/retry-halt";
import { RetryWaitText, useRetryWait } from "../submit/retry-wait";
import { deadlineNow } from "../submit/time-left";
import TimeLeft from "../submit/TimeLeft";
import LateRule from "../submit/LateRule";
import { dialogLateLine, isLate, lateLine, timingTag, type Timing } from "../submit/timing";
import { useRecheck } from "../submit/use-recheck";
import { useSavedOnServer } from "../submit/use-saved-on-server";
import { declarationText, opensSending, serverGate, useDeclarationGate } from "../summary/declaration-gate";
import { stateForAttempt, submissionAttempt, submissionStateCall as local } from "../submit/attempt";
import { bounded, forTarget, hasHold, readTarget, stateOf, unchanged, withSettledSheet, type Hold, type SheetRead } from "./submit-model";
import { sheetSubmit as s } from "./submit.messages.hr";

type Props = {
  assignmentId: string; title: string; dueAt: string; timing: Timing; onReload: () => void; refreshTiming: () => Promise<Timing>;
};

export default function SheetSubmit({ assignmentId, title, dueAt, timing, refreshTiming, onReload }: Props) {
  const { base } = useHost();
  const router = useRouter();
  const online = useOnline();
  const work = appHref(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}`);
  const steps = work + "/predaja/";
  const go = (step: string) => router.push(routerPath(steps + step));
  const [read, setRead] = useState<SheetRead | null>(null);
  const target = read?.kind === "ready" ? read : null;
  const [error, setError] = useState<Hold | "changed" | "unverified" | null>(null);
  const [dialog, setDialog] = useState(false);
  const [lateOk, setLateOk] = useState(false);
  const [phase, setPhase] = useState<"review" | "sending" | null>(null);
  const working = phase !== null;
  const reviewing = phase === "review" && !dialog;
  const [next, setNext] = useState<(Line & { readonly focusHeading?: boolean }) | null>(null);
  const [checking, setChecking] = useState(false);
  const live = useRef(false);
  const ticket = useRef(0);
  const attempt = useRef<SubmitInput | null>(null);
  const retryAttempt = useRef<SubmitInput | null>(null);
  const busy = useRef(false);
  const halt = useRetryHalt();
  const retry = useRetryWait();
  const { gate, reload } = useDeclarationGate(assignmentId, serverGate);
  const late = isLate(timing);
  const due = deadlineNow(timing, dueAt);
  const signIn = steps + "slanje";

  useEffect(() => {
    let current = true;
    ticket.current += 1;
    attempt.current = retryAttempt.current = null;
    live.current = true;
    void readTarget(assignmentId).then((answer) => {
      if (!current) return;
      if (answer.kind === "submitted") router.replace(routerPath(steps + "potvrda"));
      else if (answer.kind === "signedOut") goToSignIn(signIn);
      else setRead(answer);
    });
    return () => { live.current = false; current = false; };
  }, [assignmentId, router, signIn, steps]);
  useEffect(() => { if (gate.kind === "signedOut") goToSignIn(signIn); }, [gate.kind, signIn]);

  // A frame scheduled with setNext can run before React inserts the outcome.
  // Focus the committed paragraph, or the heading when the alert speaks the full refusal.
  useEffect(() => {
    if (!next) return;
    const outcome = document.getElementById(OUTCOME_ID);
    if (!next.focusHeading) {
      outcome?.focus();
      return;
    }
    const heading = outcome?.closest("section")?.querySelector("h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus();
  }, [next]);

  async function follow(answer: Answer) {
    const sent = attempt.current;
    const status = answer.kind === "nedovrseno" ? await stateOf(assignmentId, sent?.attemptId) : null;
    if (!live.current || attempt.current !== sent) return;
    retryAttempt.current = answer.kind === "check" && answer.state.kind === "none" ? sent : null;
    if (answer.kind === "izjava") reload();
    const line = nextOf(answer, { timing, alternative: false, requestedAt: status?.kind === "ceka" ? status.requestedAt : null });
    if (line.go === "receipt") go("potvrda");
    else if (line.go === "notice") router.push(routerPath(appHref(base, "/student/zadatak/" + assignmentId)));
    else if (line.go === "signIn") goToSignIn(signIn);
    else if (line.go === null) {
      if (answer.kind === "greska" && answer.code === "stale_revision") {
        setNext({ ...line, text: [s.stale], alertAt: 0, focusHeading: true });
        return;
      }
      setNext(line);
    }
  }
  const state = async () => {
    const sent = attempt.current;
    if (!target || !sent) return { kind: "nepoznato" as const };
    const result = await stateOf(assignmentId, sent.attemptId);
    return attempt.current === sent ? forTarget(target, stateForAttempt(sent, result)) : { kind: "nepoznato" as const };
  };
  const checked = async (result: Awaited<ReturnType<typeof state>>) => {
    const sent = attempt.current;
    if (!sent) return;
    const answer = await checkAnswer(assignmentId, result, undefined, sent.attemptId);
    if (attempt.current === sent) await follow(answer);
  };
  const recheck = useRecheck(next?.recheck === true, state, (answer) => void checked(answer));
  const saved = useSavedOnServer(next?.offer === "retryWhenSaved" && target ? target.documentId : null, hasHold);
  async function check() {
    if (next?.recheck) return recheck.readNow();
    if (checking) return;
    setChecking(true);
    await checked(await state());
    if (live.current) setChecking(false);
  }

  const why = !online ? s.offline : timing.kind === "forbidden" ? lateLine(timing)
    : timing.kind === "unavailable" || timing.kind === "submitted" ? t.stageUnavailable
    : !opensSending(gate) ? declarationText(gate) : null;
  const enabled = target !== null && !why && !working && !error && (!next || next.retry);

  // The dialog names one exact server version. Neither a newer save nor an earlier
  // declaration is consent to a different submission. A second click cannot reuse it.
  async function proceed(confirm: boolean) {
    if (!target || !enabled || busy.current || confirm !== dialog || (confirm && late && !lateOk)) return;
    const generation = ticket.current;
    const active = () => live.current && generation === ticket.current;
    busy.current = true;
    setPhase("review");
    let started = false;
    const session = halt.current;
    try {
      const result = await withSettledSheet(target.documentId, async () => {
        if (!confirm) return "show" as const;
        const valid = async () => {
          if (!session || !session.current() || !readOnline(globalThis.window)) return false;
          const [current, fresh, declaration, same] = await Promise.all([
            readTarget(assignmentId), refreshTiming(), serverGate(assignmentId), session.sameSession(),
          ]);
          return active() && same && session.current() && readOnline(globalThis.window)
            && unchanged(target, current) && opensSending(declaration) && declaration.kind === gate.kind
            && fresh.kind === timing.kind && deadlineNow(fresh, dueAt) === due && (!due || Date.parse(due) >= Date.now());
        };
        if (!session || !(await valid())) return "changed" as const;
        const { documentId, revision } = target;
        setPhase("sending");
        const input = submissionAttempt({ assignmentId, documentId, revision }, retryAttempt.current);
        attempt.current = input;
        retryAttempt.current = null;
        started = true;
        return forTarget(target, await submitWork(input, {
          local, api: { fetchImpl: bounded }, current: session.current, signal: session.signal,
          sameSession: valid, onWait: retry.onWait,
        }));
      });
      if (!active()) return;
      setDialog(result === "show");
      setLateOk(false);
      if (typeof result === "string") {
        if (result !== "show") setError(result);
      } else await follow(result);
    } catch {
      if (!active()) return;
      setDialog(false);
      if (started) await follow({ kind: "nepoznato" });
      else setError(confirm ? "unverified" : "unknown");
    } finally {
      busy.current = false;
      if (live.current) setPhase(null);
    }
  }
  const back = () => go("pregled");
  const progress = phase === "review" ? s.review : retry.seconds === null ? t.inProgress : <RetryWaitText seconds={retry.seconds} />;
  const problem = error ?? (read?.kind === "empty" || read?.kind === "unavailable" ? read.kind : null);
  const confirmDisabled = !enabled || (late && !lateOk);
  return (
    <div className={flow.whole}>
      {!read && <FlowLoading title={t.panelTitle} message={s.loading} current={4} />}
      {problem && <FlowStep title={t.panelTitle} current={4}><FlowNote>
        <LoadAlert body={s[problem]} retry={{ label: t.retry, onRetry: onReload }} />
        <StepLink href={work}>{t.openWorkspace}</StepLink>
      </FlowNote></FlowStep>}
      {next && !next.retry && <OutcomePanel page line={next} workHref={work} declarationHref={steps + "izjava"} onBack={back}
        onReload={onReload} onRetry={onReload} onCheck={() => void check()} checking={checking} recheck={recheck.state} saved={saved} />}
      {target && !problem && (!next || next.retry) && (
        <FlowStep title={s.title} current={4} tag={online ? timingTag(timing) : t.offlineTag}><FlowNote>
          {due && <TimeLeft dueAt={due} />}
          {late && <p>{lateLine(timing)}</p>}
          {online && <LateRule assignmentId={assignmentId} past={lateLine(timing) !== null} />}
          <dl className={look.facts}>
            <Fact name={t.due}>{atOf(due ?? (timing.kind === "late" || timing.kind === "forbidden" ? timing.dueAt : dueAt))}</Fact>
            <Fact name={s.version}>V{target.revision}</Fact>
            <Fact name={s.sheets}>{thousands(target.summary.sheets)}</Fact>
            <Fact name={s.cells}>{thousands(target.summary.filledCells)}</Fact>
            <Fact name={s.formulas}>{thousands(target.summary.formulas)}</Fact>
          </dl>
          <p>{!reviewing && s.server}<span role="status">{reviewing && s.review}</span></p>
          {next && next.text.map((line, i) => <p role="alert" key={line} tabIndex={-1} id={i === 0 ? OUTCOME_ID : undefined}>{line}</p>)}
          {why && <p id="sheet-why" role="status">{why}</p>}
          {gate.kind === "unavailable" && <Button tone="secondary" onClick={reload}>{t.declarationRetry}</Button>}
          {gate.kind === "missing" && <StepLink href={steps + "izjava"}>{t.openDeclaration}</StepLink>}
          <FlowFoot>
            <Button tone="secondary" onClick={back}>{t.back}</Button>
            <Button aria-disabled={!enabled || undefined} aria-describedby={why ? "sheet-why" : undefined}
              onClick={() => void proceed(false)}>{t.submit}</Button>
          </FlowFoot>
        </FlowNote></FlowStep>
      )}
      <Dialog open={dialog} title={s.title} dismissible={!working} onClose={() => { if (!busy.current) setDialog(false); }}
        actions={<>
          <Button aria-disabled={confirmDisabled || undefined} busy={working} onClick={() => void proceed(true)}>{t.submit}</Button>
          <Button tone="secondary" busy={working} onClick={() => { if (!busy.current) setDialog(false); }}>{t.cancel}</Button>
        </>}>
        {target && <p className="note">{fill(s.confirm, { title, revision: target.revision })}{gate.kind === "confirmed" ? t.dialogWithDeclaration : ""}.</p>}
        <p className="note">{s.final}</p>
        {late && <>
          <p className="note">{dialogLateLine(timing)}</p>
          <StepCheck id="sheet-late" checked={lateOk} onChange={setLateOk} disabled={working}>{t.lateConfirm}</StepCheck>
          {!lateOk && <p className="meta">{t.lateConfirmWhy}</p>}
        </>}
        {!online && <p role="alert">{s.offline}</p>}
        <p className={working ? "note" : "visually-hidden"} role="status">{working && <><StepSpinner /> {progress}</>}</p>
      </Dialog>
    </div>
  );
}
