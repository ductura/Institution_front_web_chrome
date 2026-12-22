"use client";

// ED-PREDAJA (editor dialog): the state and the server calls of step 4 (PD-3), cut out of SubmitStep's
// body unchanged, so the page and the editor's submission dialog share one submission and neither keeps
// a copy of it. Same calls as before: readWork, submitConfirmed over submitWork (oneAtATime), the
// declaration gate from the server (PIL-K-IZJAVA-VRATA), the 429 wait, the recheck and the late rule.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { browserTransport, goToSignIn } from "../../../../../../../src/client/api";
import { useOnline } from "../../../../../../../src/client/online-status";
import { readSubmissionState, submitWork, type LocalCall, type SubmitInput, type SubmitOutcome } from "../../../../../../../src/client/submission";
import { readWork } from "../../../../../../../src/components/student/Submission";
import { oneAtATime, whileShown, type WorkRead } from "../work-read";
import { SERVER_PREFIX } from "../../../../../../../src/client/api";
import { appHref } from "../../../../../../../src/components/index";
import { useHost } from "../../../context";
import { submitText as t } from "./messages.hr";
import { atOf, nextOf, wordCount, type Answer, type Known, type Next } from "./model";
import { OUTCOME_ID } from "./OutcomePanel";
import { readPageMark, useRetryHalt } from "./retry-halt";
import { isLate, lateLine, timingOf, timingTag } from "./timing";
import { useRecheck } from "./use-recheck";
import { useRetryWait } from "./retry-wait";
import { useSavedOnServer } from "./use-saved-on-server";
import { submitConfirmed, type Confirmed, type NewerChoice } from "./newer-local";
import { deviceHasNewer, sendLatestFromDevice } from "./local-hold";
import { takeChoice } from "./newer-choice";
import { serverAttachedCount, type AttachedCount } from "../declaration/attached-count";
import { routerPath } from "../../../../bases";
import { opensSending, serverGate, useDeclarationGate } from "../summary/declaration-gate";
// Review #590, 3: the declaration in the words of the one source (PR-2), not step 4's own.
import { declarationText } from "../summary/declaration-gate";
import type { SubmitStepProps } from "./SubmitStep";
import { noticeFor } from "../length/LengthNote";
import { rememberWarnings } from "../length/submitted-warnings";
import { useRequirements } from "../length/use-requirements";

export const WHY_ID = "submission-why";
export const LATE_WHY_ID = "submission-late-why";

/** The transport of student.submission.get: the route the host already reads (submitted-work-read.ts). */
const local: LocalCall = async (_id, { params }) => {
  const answer = await browserTransport(new URL(`${SERVER_PREFIX}student/assignments/${encodeURIComponent(params.assignmentId)}/submission`, globalThis.location.origin), {
    method: "GET", credentials: "include", redirect: "manual", cache: "no-store", headers: { accept: "application/json" },
  });
  if (answer.status === 200 && answer.headers.get("content-type")?.startsWith("application/json")) return { ok: true, status: 200, body: await answer.json() };
  return { ok: false, status: answer.status, code: "unavailable" };
};

/** Step 4's submission: everything SubmitStep showed, without how it is shown. */
export function useSubmit({ assignmentId, stage, dueAt, timing: given, kind, declarationGate = serverGate, attachedConversations = serverAttachedCount, sessionMark = readPageMark, readRequirements }: SubmitStepProps) {
  const router = useRouter();
  const { base } = useHost();
  const online = useOnline();
  const href = (path: string) => appHref(base, path);
  const [work, setWork] = useState<WorkRead>({ kind: "loading" });
  const [dialog, setDialog] = useState(false);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  // INT-16: the warning of a newer version on this device, in the same dialog; `notSent` after a send that did not arrive.
  const [newer, setNewer] = useState<{ readonly confirmed: Confirmed; readonly notSent: boolean } | null>(null);
  const [sendingLatest, setSendingLatest] = useState(false);
  const choose = useRef<((choice: NewerChoice | null) => void) | null>(null);
  const latestButton = useRef<HTMLButtonElement>(null);
  const [next, setNext] = useState<Extract<Next, { go: null }> | null>(null);
  // PR-7: the second confirmation of a late submission, asked in the dialog each time it opens.
  const [lateOk, setLateOk] = useState(false);
  const timing = given ?? timingOf(stage, dueAt, null, Date.now());
  const idPath = `/student/radni-prostor/${encodeURIComponent(assignmentId)}`;
  const here = `${idPath}/predaja/slanje`;
  // WEB-429-PREDAJA: a 429 is sent again after its Retry-After; the wait ends when this step goes or the
  // session this page is read under ends (review #1334: the server's mark, not only the browser's record).
  const retry = useRetryWait();
  const halt = useRetryHalt(sessionMark);
  const onWait = useRef(retry.onWait);
  onWait.current = retry.onWait;
  const send = useRef(oneAtATime((input: SubmitInput) => submitWork(input, {
    local, signal: halt.current?.signal, current: halt.current?.current, sameSession: halt.current?.sameSession, onWait: (wait) => onWait.current(wait),
  }))).current;
  const ticket = useRef(0);
  const shown = useRef(false);

  const follow = useCallback((answer: Answer, known: Known = { requestedAt: null, alternative: false }) => {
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
    setWork({ kind: "loading" });
    setNext(null);
    const read = await readWork(assignmentId);
    if (mine !== ticket.current) return;
    if (read.kind === "notice") router.push(routerPath(href(`/student/zadatak/${encodeURIComponent(assignmentId)}`)));
    else if (read.kind === "signIn") goToSignIn(href(here));
    else setWork(read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId, here, base, router]);

  const { gate, reload: readGate } = useDeclarationGate(assignmentId, declarationGate);
  const confirmed = opensSending(gate);
  // F4-PRE-R02: read again with the gate, so a change made in PD-10 shows here too.
  const [attached, setAttached] = useState<AttachedCount | null | "loading">("loading");
  useEffect(() => {
    let live = true;
    void attachedConversations(assignmentId).then((n) => { if (live) setAttached(n); }, () => { if (live) setAttached(null); });
    return () => { live = false; };
  }, [assignmentId, attachedConversations, gate]);
  useEffect(() => { if (gate.kind === "signedOut") goToSignIn(href(here)); }, [gate.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { shown.current = true; return () => { shown.current = false; }; }, []);
  useEffect(() => { void load(); return () => { ticket.current += 1; }; }, [load]);

  const ready = work.kind === "ready" ? work : null;
  // A second click before React renders must not start another attempt without the consumed choice.
  const choosing = useRef(false);
  const submit = async () => {
    if (ready === null || !online || sending || choosing.current) return;
    choosing.current = true;
    setSending(true);
    const original = { documentId: ready.documentId, revision: ready.revision };
    // Step 3 already detected a newer version. Even if the queue has since cleared,
    // a request for the latest revision must still check what the server confirmed.
    const result = await submitConfirmed(original, {
      priorChoice: takeChoice(assignmentId, original),
      hasNewer: deviceHasNewer,
      ask: (confirmed, notSent) => {
        return new Promise<NewerChoice | null>((resolve) => {
          setSending(false);
          setSendingLatest(false);
          setNewer({ confirmed, notSent });
          choose.current = resolve;
          requestAnimationFrame(() => latestButton.current?.focus());
        });
      },
      sendLatest: (confirmed) => { setSendingLatest(true); return sendLatestFromDevice(assignmentId, confirmed); },
      submitRevision: (target) => { setSending(true); return send({ assignmentId, documentId: target.documentId, revision: target.revision }); },
    }).finally(() => { choosing.current = false; });
    choose.current = null;
    if (result.kind === "cancelled") {
      if (shown.current) { setNewer(null); setSending(false); setDialog(false); }
      return;
    }
    const outcome: SubmitOutcome | null = result.answer;
    // IDE-F3-WEB-PREDAJA-BLOK: the server's word range warnings go with the receipt; the work is submitted either way.
    if (outcome?.kind === "predano") rememberWarnings(outcome);
    // The server holds no confirmed declaration for this revision: read the gate again, so sending stays closed.
    if (outcome?.kind === "izjava") readGate();
    // PR-8: an unfinished submission names the request time only when the server holds it (`ceka`).
    const state = outcome?.kind === "nedovrseno" ? await readSubmissionState(local, assignmentId) : null;
    const requestedAt = state?.kind === "ceka" ? state.requestedAt : null;
    whileShown(shown, (answer: SubmitOutcome) => {
      setSending(false); setSendingLatest(false); setNewer(null); setDialog(false); follow(answer, { requestedAt, alternative: false });
    })(outcome);
  };
  const pick = (choice: NewerChoice | null) => {
    const resolve = choose.current;
    if (resolve === null) return;
    choose.current = null;
    if (choice !== null) setSending(true);
    resolve(choice);
  };
  // PR-9: an unknown outcome is read again on its own; "Provjeri stanje predaje" is one more read of the same count.
  const recheck = useRecheck(next?.recheck === true, () => readSubmissionState(local, assignmentId),
    (state) => whileShown(shown, (answer: Answer) => follow(answer))({ kind: "check", state }));
  const check = async () => {
    if (next?.recheck === true) { recheck.readNow(); return; }
    if (checking) return;
    setChecking(true);
    const state = await readSubmissionState(local, assignmentId);
    whileShown(shown, (answer: Answer) => { setChecking(false); follow(answer); })({ kind: "check", state });
  };
  // PR-8: "Pokušaj ponovno" after a refusal opens once the device holds nothing the server has not confirmed.
  const saved = useSavedOnServer(next?.offer === "retryWhenSaved" && ready !== null ? ready.documentId : null, deviceHasNewer);

  const late = isLate(timing);
  // F4-PRE-R01: the assignment takes no submission after the deadline and no exception is open: said before the click.
  const closed = timing.kind === "forbidden";
  const canSend = ready !== null && confirmed && online && !closed && !sending && (next === null || next.retry);
  const canConfirm = canSend || sending;
  const lateHold = late && !lateOk;
  const declarationWhy = declarationText(gate);
  const why = !online ? t.offline : !confirmed ? declarationWhy : undefined;
  const describedBy = online && closed && !sending ? "sb-late" : why || sending ? WHY_ID : undefined;
  const words = ready === null ? 0 : wordCount(ready.nodes);
  // Too few or too many words of the revision that is sent: said before and in the confirmation, never a reason to close it.
  const requirements = useRequirements(assignmentId, readRequirements);
  const length = noticeFor(ready === null ? null : words, requirements);
  const closeDialog = () => {
    if (sending) return;
    if (choose.current !== null) pick(null);
    else setDialog(false);
  };
  const dueText = dueAt === null ? t.stageUnavailable : atOf(stage.kind === "extended" ? stage.until : stage.kind === "closed" ? stage.dueAt : dueAt);
  const lines = next === null ? [] : next.text;
  const offline = !online;
  // The tag beside the title: "Bez veze", the teacher's exception or the extended deadline (prototype `submitPanel`).
  const panelTag = offline ? t.offlineTag : timingTag(timing) ?? kind;
  const goBack = () => router.push(routerPath(href(`${idPath}/predaja/pregled`)));
  const late_line = lateLine(timing);
  const openDialog = () => {
    if (!canSend) return;
    setLateOk(false);
    setDialog(true);
  };

  return {
    href, idPath, here, work, ready, load, gate, readGate, confirmed, attached, dialog, sending, sendingLatest, checking, newer,
    latestButton, next, lateOk, setLateOk, timing, retry, submit, pick, recheck, check, saved, late, closed, canSend, canConfirm,
    lateHold, declarationWhy, describedBy, words, closeDialog, dueText, lines, offline, panelTag, goBack, late_line, openDialog,
    requirements, length,
  };
}
