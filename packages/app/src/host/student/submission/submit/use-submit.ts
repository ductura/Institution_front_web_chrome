"use client";

// ED-PREDAJA (editor dialog): the state and the server calls of step 4 (PD-3), cut out of SubmitStep's
// body unchanged, so the page and the editor's submission dialog share one submission and neither keeps
// a copy of it. Same calls as before: readWork, submitConfirmed over submitWork (oneAtATime), the
// declaration gate from the server (PIL-K-IZJAVA-VRATA), the 429 wait, the recheck and the late rule.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { goToSignIn, transportWithin } from "../../../../../../../src/client/api";
import { withinHoldLimit } from "../../../../../../../src/client/logout-hold";
import { useOnline } from "../../../../../../../src/client/online-status";
import { readSubmissionState, submitWork, type LocalCall, type SubmissionRead, type SubmitInput, type SubmitOutcome } from "../../../../../../../src/client/submission";
import { readWork } from "../../../../../../../src/components/student/Submission";
import { oneAtATime, type WorkRead } from "../work-read";
import { SERVER_PREFIX } from "../../../../../../../src/client/api";
import { appHref } from "../../../../../../../src/components/index";
import { useHost } from "../../../context";
import { submitText as t } from "./messages.hr";
import { outcomeMessage } from "../../../../../../../src/components/editor/conflict-resolution";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { checkAnswer } from "./check-answer";
import { atOf, fill, nextOf, wordCount, type Answer, type Known, type Next } from "./model";
import { OUTCOME_ID } from "./OutcomePanel";
import { readPageMark, useRetryHalt } from "./retry-halt";
import { isLate, lateLine, timingOf, timingTag, type Timing } from "./timing";
import { useRecheck } from "./use-recheck";
import { useRetryWait } from "./retry-wait";
import { readReceiptDraft, receiptDraftChange, receiptIdentity, type DraftMark } from "./receipt-draft";
import { useSavedOnServer } from "./use-saved-on-server";
import { submitConfirmed, type Confirmed, type NewerChoice } from "./newer-local";
import { deviceHasNewer, deviceText, sendLatestFromDevice, type DeviceText } from "./local-hold";
import { askSubmitInWork } from "./ask-in-work";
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

/** How long a request of the submission may take: past it the outcome is read again, or stays unknown, and the buttons open. */
const ANSWER_LIMIT_MS = 30_000;
/** How long the read before the confirmation may take: past it the dialog says the state could not be read. */
const READ_LIMIT_MS = 10_000;
const answeredInTime = transportWithin(ANSWER_LIMIT_MS);
const readInTime = (assignmentId: string) => withinHoldLimit<Awaited<ReturnType<typeof readWork>> | null>(() => readWork(assignmentId), null, READ_LIMIT_MS);

/** The transport of student.submission.get: the route the host already reads (submitted-work-read.ts). */
const local: LocalCall = async (_id, { params }) => {
  const answer = await answeredInTime(new URL(`${SERVER_PREFIX}student/assignments/${encodeURIComponent(params.assignmentId)}/submission`, globalThis.location.origin), {
    method: "GET", credentials: "include", redirect: "manual", cache: "no-store", headers: { accept: "application/json" },
  });
  if (answer.status === 200 && answer.headers.get("content-type")?.startsWith("application/json")) return { ok: true, status: 200, body: await answer.json() };
  return { ok: false, status: answer.status, code: "unavailable" };
};

/** What the device holds; `unkept`: the open sheet has words beside it that are kept nowhere. */
type Held = DeviceText & { readonly unkept?: boolean; readonly draft?: DraftMark | null };
/** The open choice between the server's version `revision` and the text of this device (`mine` words). */
export type TextAsked = Confirmed & { readonly words: number; readonly mine: number; readonly draft: DraftMark | null; readonly error?: string };

/** Step 4's submission: everything SubmitStep showed, without how it is shown. */
export function useSubmit({ assignmentId, stage, dueAt, timing: given, kind, declarationGate = serverGate, attachedConversations = serverAttachedCount, sessionMark = readPageMark, readRequirements, takeText, keepText, refreshTiming }: SubmitStepProps) {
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
  // OPORAVAK-SLANJA: what the device holds, as read for this confirmation; `asked` is the open choice of a text.
  /** What the student was told before the confirmation: the device cannot be read, or the sheet's last words are kept nowhere. */
  const [told, setTold] = useState<"unknown" | "unkept" | null>(null);
  const [asked, setAsked] = useState<TextAsked | null>(null);
  const [resume, setResume] = useState<number | null>(null);
  /** The version the student chose over the text of this device; the choice covers no other version. */
  const serverChosen = useRef<{ revision: number; draft: DraftMark | null } | null>(null);
  const taken = useRef(false);
  /** Newer text was seen on its way since the dialog opened: the version read then is not the newest one. */
  const onItsWay = useRef<"asks" | "goesFirst" | null>(null);
  const looking = useRef(false);
  /** The sheet, the device and the server are being read before the confirmation opens. */
  const [opening, setOpening] = useState(false);
  // The deadline can pass while the student chooses: it is read again before the confirmation.
  const [fresh, setFresh] = useState<Timing | null>(null);
  const timing = fresh ?? given ?? timingOf(stage, dueAt, null, Date.now());
  const idPath = `/student/radni-prostor/${encodeURIComponent(assignmentId)}`;
  const here = `${idPath}/predaja/slanje`;
  // WEB-429-PREDAJA: a 429 is sent again after its Retry-After; the wait ends when this step goes or the
  // session this page is read under ends (review #1334: the server's mark, not only the browser's record).
  const retry = useRetryWait();
  const halt = useRetryHalt(sessionMark);
  const onWait = useRef(retry.onWait);
  onWait.current = retry.onWait;
  const send = useRef(oneAtATime((input: SubmitInput) => submitWork(input, {
    local, api: { fetchImpl: answeredInTime }, signal: halt.current?.signal, current: halt.current?.current, sameSession: halt.current?.sameSession, onWait: (wait) => onWait.current(wait),
  }))).current;
  const ticket = useRef(0);
  const shown = useRef(false);
  const attempt = useRef<(SubmitInput & {
    readonly draft: Awaited<ReturnType<typeof readReceiptDraft>>;
  }) | null>(null);

  const follow = useCallback(async (answer: Answer, known: Known = { requestedAt: null, alternative: false }) => {
    let step = nextOf(answer, { ...known, timing });
    if (step.go === "receipt") {
      const sent = attempt.current;
      const receipt = receiptIdentity(answer);
      if (!sent || !receipt || receipt.assignmentId !== sent.assignmentId.toLowerCase()
        || receipt.documentId !== sent.documentId || receipt.revision !== sent.revision) {
        step = { go: null, text: [t.differentReceipt], retry: false, offer: "check" };
      } else {
        const draft = await readReceiptDraft(sent.documentId);
        if (!shown.current || attempt.current !== sent) return;
        const change = receiptDraftChange(sent.draft, draft);
        if (change === "session") {
          step = { go: null, text: [t.differentReceipt], retry: false, offer: "check" };
        } else if (change === "newer" || change === "unknown") {
          const text = change === "newer" ? t.earlierReceipt(sent.revision) : t.uncheckedDraft(sent.revision);
          step = { go: null, text: [text], plain: true, retry: false, offer: "receipt" };
        }
      }
    }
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
    attempt.current = null;
    setWork({ kind: "loading" });
    setNext(null);
    const read = await readWork(assignmentId);
    if (mine !== ticket.current) return null;
    if (read.kind === "notice") router.push(routerPath(href(`/student/zadatak/${encodeURIComponent(assignmentId)}`)));
    else if (read.kind === "signIn") goToSignIn(href(here));
    else { setWork(read); return read.kind === "ready" ? read : null; }
    return null;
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
  /** Shows what the device holds beside `read`: a choice of the text, or the note that it could not be read. */
  const name = (held: Held, read: { readonly documentId: string; readonly revision: number; readonly nodes: Parameters<typeof wordCount>[0] }, error?: string) => {
    setTold(held.unkept ? "unkept" : held.kind === "unknown" ? "unknown" : null);
    setAsked(held.kind !== "undelivered" ? null
      : { documentId: read.documentId, revision: read.revision, words: wordCount(read.nodes), mine: held.words, draft: held.draft ?? null, error });
  };
  /** Another version is the one the confirmation names; the declaration is read again for it. */
  const named = (read: NonNullable<typeof ready>) => { onItsWay.current = null; setWork(read); readGate(); setResume(read.revision); };
  /** The open sheet first, then the device: text only the sheet holds is saved once more before anything is said of it. */
  const holds = async (documentId: string): Promise<Held> => {
    const sheet = await keepText?.().catch(() => "unknown" as const) ?? "kept";
    if (sheet === "saved") onItsWay.current = "goesFirst";
    // Take the marker before inspecting what the choice can cover. A newly queued
    // edit between the two reads can never become the baseline of a later receipt.
    const draft = await readReceiptDraft(documentId);
    const held = await deviceText(documentId);
    if (sheet === "unkept") return { ...held, draft, unkept: true };
    return sheet === "unknown" && held.kind === "clear" ? { kind: "unknown", draft } : { ...held, draft };
  };
  const submit = async () => {
    if (ready === null || !online || sending || choosing.current) return;
    choosing.current = true;
    setSending(true);
    const original = { documentId: ready.documentId, revision: ready.revision };
    // Nothing is sent past a text of this device the student was not told about.
    const choice = serverChosen.current;
    const chosen = choice?.revision === original.revision;
    const held: Held = chosen ? { kind: "clear", draft: choice.draft } : await holds(ready.documentId);
    // The student agreed to V<n>: earlier words that reached the server since are in a newer one, which they are asked about.
    const now = held.unkept && held.kind === "clear" ? await readInTime(assignmentId) : null;
    const newest = now?.kind === "ready" && now.revision !== original.revision ? now : null;
    if (!shown.current) { choosing.current = false; return; }
    // Told that the last words are kept nowhere, the student agreed to V<n>; saved since, they are asked again.
    const savedSince = !chosen && told === "unkept" && !held.unkept;
    if (savedSince) onItsWay.current = "goesFirst";
    if (held.kind === "undelivered" || savedSince || newest !== null || (held.unkept ? told !== "unkept" : held.kind === "unknown" && told !== "unknown")) {
      choosing.current = false;
      setSending(false);
      if (newest !== null) named(newest);
      name(held, newest ?? ready);
      setDialog(true);
      return;
    }
    const prior = takeChoice(assignmentId, original);
    const goesFirst = (held.kind === "pending" && onItsWay.current === "goesFirst") || (held.kind === "clear" && onItsWay.current !== null);
    let refusedMeanwhile: Held | null = null;
    // Step 3 already detected a newer version. Even if the queue has since cleared,
    // a request for the latest revision must still check what the server confirmed.
    const result = await submitConfirmed(original, {
      // Beside words kept nowhere, text still on its way is asked about by name: V<n> would leave it out too.
      priorChoice: chosen || (held.unkept && held.kind !== "pending") ? "confirmed" : goesFirst && !held.unkept ? "latest" : prior,
      hasNewer: async () => held.kind === "pending",
      ask: async (confirmed, notSent) => {
        // Refused for good while it was awaited: sending it again cannot succeed, so the student chooses the text instead.
        const draft = notSent ? await readReceiptDraft(confirmed.documentId) : null;
        const now = notSent ? await deviceText(confirmed.documentId) : null;
        if (!shown.current) return null;
        if (now?.kind === "undelivered") { refusedMeanwhile = { ...now, draft }; return null; }
        return new Promise<NewerChoice | null>((resolve) => {
          setSending(false);
          setSendingLatest(false);
          setNewer({ confirmed, notSent });
          choose.current = resolve;
          requestAnimationFrame(() => latestButton.current?.focus());
        });
      },
      sendLatest: (confirmed) => { setSendingLatest(true); return sendLatestFromDevice(assignmentId, confirmed); },
      submitRevision: (target) => {
        if (!shown.current) return Promise.resolve<SubmitOutcome>({ kind: "nepoznato" });
        setSending(true);
        const seen = held.draft ?? null;
        // A confirmed choice from step 3 has no exact local write marker. A
        // newly confirmed server revision also covers no outstanding write.
        const coversHeld = target.revision === original.revision && (chosen || prior !== "confirmed") && held.kind !== "unknown";
        const draft = seen === null || coversHeld ? seen : { ...seen, held: false, sequence: null };
        const input = { assignmentId, ...target };
        attempt.current = { ...input, draft };
        return send(input);
      },
    }).finally(() => { choosing.current = false; });
    choose.current = null;
    if (result.kind === "cancelled") {
      if (!shown.current) return;
      setNewer(null);
      setSending(false);
      setSendingLatest(false);
      if (refusedMeanwhile !== null) name(refusedMeanwhile, ready); else setDialog(false);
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
    if (!shown.current || outcome === null) return;
    await follow(outcome, { requestedAt, alternative: false });
    if (!shown.current) return;
    setSending(false); setSendingLatest(false); setNewer(null); setDialog(false);
  };
  const pick = (choice: NewerChoice | null) => {
    const resolve = choose.current;
    if (resolve === null) return;
    choose.current = null;
    if (choice !== null) setSending(true);
    resolve(choice);
  };
  /**
   * OPORAVAK-SLANJA: the choice of the text. "server" goes on to the confirmation of the version shown. "mine" puts the
   * device's text over exactly that version and waits until the server confirms it; only then is there something to submit.
   */
  const chooseText = async (choice: "mine" | "server") => {
    if (asked === null || choosing.current || sending) return;
    if (choice === "mine" && takeText === undefined) {
      askSubmitInWork(assignmentId);
      openWork();
      return;
    }
    choosing.current = true;
    setSending(true);
    setAsked({ ...asked, error: undefined });
    const stay = (error: string) => { setSendingLatest(false); setSending(false); choosing.current = false; setAsked({ ...asked, error }); };
    if (choice === "mine") {
      setSendingLatest(true);
      if (!taken.current) {
        const outcome = await takeText!(asked.revision).catch(() => "unavailable" as const);
        if (!shown.current) return;
        if (outcome !== "done") {
          // The server may hold another version by now, or the last words were not kept yet: the choice stays open, says
          // so, and the next one is about what the server and this device hold then.
          const error = outcomeMessage(outcome, messagesHr.editor.conflictDialog)!;
          const read = await load();
          const draft = await readReceiptDraft(asked.documentId);
          const held = await deviceText(asked.documentId);
          if (!shown.current) return;
          stay(error);
          if (read === null) return;
          if (held.kind === "undelivered" || held.kind === "unknown") {
            name({ kind: "undelivered", words: held.kind === "undelivered" ? held.words : asked.mine, draft, unkept: told === "unkept" }, read, error);
          } else { setAsked(null); setDialog(false); }
          return;
        }
        taken.current = true;
      }
      const latest = await sendLatestFromDevice(assignmentId, asked);
      if (!shown.current) return;
      if (latest === null) { stay(fill(t.newer.notSent, { n: asked.revision })); return; }
      await load();
      readGate();
      onItsWay.current = null;
    } else serverChosen.current = { revision: asked.revision, draft: asked.draft };
    const now = await refreshTiming?.().catch(() => null) ?? null;
    if (!shown.current) return;
    // A failed read does not undo what is known of the deadline.
    if (now !== null && now.kind !== "unavailable") setFresh(now);
    setResume(choice === "mine" ? asked.revision + 1 : asked.revision);
  };
  // The confirmation opens only for the version the choice named, with the declaration and the deadline as they stand now;
  // otherwise the dialog closes to the step, which says what is missing.
  useEffect(() => {
    if (resume === null || gate.kind === "loading" || work.kind === "loading") return;
    choosing.current = false;
    setResume(null);
    setAsked(null);
    setSending(false);
    setSendingLatest(false);
    if (ready?.revision !== resume || !confirmed || !online || timing.kind === "forbidden") setDialog(false);
  }, [resume, gate, work]); // eslint-disable-line react-hooks/exhaustive-deps
  // PR-9: an unknown outcome is read again on its own; "Provjeri stanje predaje" is one more read of the same count.
  const readCurrentAttempt = async (): Promise<SubmissionRead> => {
    const checked = attempt.current;
    const state = await readSubmissionState(local, assignmentId);
    return attempt.current === checked ? state : { kind: "nepoznato" };
  };
  const recheck = useRecheck(next?.recheck === true, readCurrentAttempt, (state) => {
    const checked = attempt.current;
    void checkAnswer(assignmentId, state).then((answer) => {
      if (shown.current && attempt.current === checked) void follow(answer);
    });
  });
  const check = async () => {
    if (next?.recheck === true) { recheck.readNow(); return; }
    if (checking) return;
    setChecking(true);
    const checked = attempt.current;
    const answer = await checkAnswer(assignmentId, await readCurrentAttempt());
    if (!shown.current) return;
    if (attempt.current === checked) await follow(answer);
    if (shown.current) setChecking(false);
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
    else { setAsked(null); setDialog(false); }
  };
  const dueText = dueAt === null ? t.stageUnavailable : atOf(stage.kind === "extended" ? stage.until : stage.kind === "closed" ? stage.dueAt : dueAt);
  const lines = next === null ? [] : next.text;
  const offline = !online;
  // The tag beside the title: "Bez veze", the teacher's exception or the extended deadline (prototype `submitPanel`).
  const panelTag = offline ? t.offlineTag : timingTag(timing) ?? kind;
  const goBack = () => router.push(routerPath(href(`${idPath}/predaja/pregled`)));
  const late_line = lateLine(timing);
  const openWork = () => router.push(routerPath(href(idPath)));
  /** Opens the confirmation once the device was read; false when nothing opened. */
  const openDialog = async (): Promise<boolean> => {
    if (!canSend || ready === null || looking.current) return false;
    looking.current = true;
    setOpening(true);
    onItsWay.current = null;
    let held = await holds(ready.documentId);
    let read = ready;
    // The sheet's last words may have reached the server after the work was read: the version named here is the newest one.
    if (keepText !== undefined && held.kind === "clear") {
      const now = await readInTime(assignmentId);
      if (now?.kind === "ready") { read = now; onItsWay.current = null; } else held = { kind: "unknown", draft: held.draft, unkept: held.unkept };
    } else if (held.kind === "pending") onItsWay.current ??= "asks";
    looking.current = false;
    if (!shown.current) return false;
    setOpening(false);
    if (read.revision !== ready.revision) named(read);
    serverChosen.current = null;
    taken.current = false;
    name(held, read);
    setLateOk(false);
    setDialog(true);
    return true;
  };

  return {
    href, idPath, here, work, ready, load, gate, readGate, confirmed, attached, dialog, sending, sendingLatest, checking, newer,
    latestButton, next, lateOk, setLateOk, timing, retry, submit, pick, recheck, check, saved, late, closed, canSend, canConfirm, opening,
    lateHold, declarationWhy, describedBy, words, closeDialog, dueText, lines, offline, panelTag, goBack, late_line, openDialog,
    requirements, length, unknown: told === "unknown", unkept: told === "unkept", asked, chooseText, openWork,
  };
}
