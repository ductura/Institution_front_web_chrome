"use client";

// WEB-NUZ-MENTOR-1 (NF-6 MK-1): the mount point of the whole Mentor card (host/editor/mentor) in the
// "Mentor" tab of the editor's right panel, above the round's actions; on a phone the same tab is in the
// panel's drawer. Every read goes through src/client; what the server does not give stays "nedostupno".
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { HostSectionContext } from "@/components/editor/EditorPageWork";
import { anchorRange } from "../../../../../editor-core/src/editor/comment-anchor";
import { SharedPlan } from "../../shared/revision-plan/SharedPlan";
import { createApi } from "../../../../../../src/client/api.ts";
import { trailingDebounce } from "../trailing-debounce.ts";
import { readConsultationSlots, type ConsultationSlot, type SlotsApi } from "../../../../../../src/client/consultation-slots.ts";
import type { StudentCriteriaCall } from "../../../../../../src/client/student-working-criteria.ts";
import { listRevisionRequests, type RevisionRequest } from "../../../../../../src/client/revision-requests.ts";
import { readWorkMessages, type WorkMessage } from "../../../../../../src/client/work-messages.ts";
import { readWorkMilestones, type WorkMilestone } from "../../../../../../src/client/work-milestones.ts";

import {
  currentReturn, DefensePanel, MentorCard, OwnPanel, PrepPanel, prepPort, SaidPanel, withReturn,
  type ReadingPlace, type ReadingPort, type ReadingWrite, type ReturnNotice, type TasksRead,
} from "../mentor";
import { placeOf, positionOf, type PlaceEditor } from "../mentor/own-place";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { requestRevisionAction } from "../../../../../../src/components/editor/review/revision-action.ts";
import { useMentorCompare } from "./MentorCompare";
import { MentorHelp } from "./MentorHelp";
import { lazyPart } from "../../shared/lazy-part";
import { ConsultPanel } from "../work/consult/ConsultPanel";
import type { DefenseNode } from "../mentor/defense-model";
import { allQuestions, loadNotes, noteStorage } from "../assist/work-notes";
import { docWords } from "../mentor/prep-model";
import { periodOf, type WorkPeriod } from "../mentor/draft-review";
import { noticeOnce } from "../assistant-rules/assistant-rules";
import { latestReturn } from "../mentor/round-feedback";
import { readRubric } from "../../student/rubric/read";
import { abstractWords, consentOf, mentorIdOf, reportSeen, seenAtOf, thesisShownOf, unreportedSeen, workingStyleOf, workStateOf, type ConsentRead, type MentoredRead } from "./mentor-mount";

// IDE-B6: only a mentored work shows the thesis panel, with all its sections.
const ThesisPanel = lazyPart(() => import("../../thesis/ThesisPanel").then((m) => m.ThesisPanel));

/** The clipboard, when the browser gives it. */
const copyText = (text: string): Promise<boolean> =>
  navigator.clipboard ? navigator.clipboard.writeText(text).then(() => true, () => false) : Promise.resolve(false);

type Read<T> = T | null | undefined;
type Reads = {
  requests: Read<readonly RevisionRequest[]>; milestones: Read<readonly WorkMilestone[]>;
  messages: Read<readonly WorkMessage[]>; slots: Read<readonly ConsultationSlot[]>;
  /** WEB-NF6-RUNDA (MK-8): the whole-work returns; null when unread. */
  returns: Read<readonly ReturnNotice[]>;
  /** MK-9: the student's own "Dokle sam stao" (readingPlace of the sealed note's read). */
  reading: ReadingPlace;
  /** MEN-R08: the mentor's consent in force; null when unread (a work without mentorship answers 404). */
  consent: ConsentRead;
};
/** The slots' client, made at call time (the page's origin is read then, not while rendering). */
const slotsCall = ((...args: Parameters<SlotsApi>) => createApi()(...args)) as SlotsApi;
/** ED-35: the student's read of each teacher's working criteria, made at call time like the slots' client. */
const studentCriteriaCall: StudentCriteriaCall = (id, input) => createApi()(id, { ...input, body: undefined });
const LOADING: Reads = { requests: undefined, milestones: undefined, messages: undefined, slots: undefined, returns: undefined, reading: undefined, consent: null };

/** The most pages of returns read before the list counts as unread (50 returns a page). */
const RETURN_PAGES = 20;

/**
 * WEB-NF6-RUNDA (MK-8): the whole-work returns of this work. The list holds every work, newest first, so it
 * is paged (`nextBefore`) until this work's newest return is found or the list ends; a list not read to its
 * end is null ("nedostupno"), never "no return" (#631 review 2, point 4).
 */
async function readReturns(documentId: string): Promise<readonly ReturnNotice[] | null> {
  let before: string | null = null;
  for (let page = 0; page < RETURN_PAGES; page += 1) {
    const query: { before?: string } = before === null ? {} : { before };
    const answer = await createApi()("notifications.returned-for-revision.list.get", { params: undefined, query, body: undefined });
    if (!answer.ok) return null;
    const mine = answer.body.notifications.filter((n) => n.documentId === documentId);
    if (mine.length > 0) return mine;
    if (answer.body.nextBefore === null) return [];
    before = answer.body.nextBefore;
  }
  return null;
}

/** WEB-NF6-RUNDA (MK-10): the tasks agreed at consultations, for "Od dogovorenog". */
const readTasks: TasksRead = async (documentId) => {
  const answer = await createApi()("work.consultation-tasks.get", { params: { documentId }, query: undefined, body: undefined });
  return answer.ok ? answer.body.tasks : null;
};

/** WEB-NF6-RUNDA (MK-9): sets and clears "Dokle sam stao"; the state shown is the server's answer. */
function readingPort(documentId: string): ReadingPort {
  const outcome = (answer: Awaited<ReturnType<ReturnType<typeof createApi>>>): ReadingWrite => {
    if (answer.ok) {
      const body = answer.body as { readingPlace: { place: { nodeId: string; offset: number }; updatedAt: string } | null };
      return { kind: "ok", reading: { place: body.readingPlace?.place ?? null, updatedAt: body.readingPlace?.updatedAt ?? null } };
    }
    return { kind: answer.status === 401 ? "signedOut" : "failed" };
  };
  return {
    set: async (place) => outcome(await createApi()("work.reading-place.put", { params: { documentId }, query: undefined, body: { place } })),
    clear: async () => outcome(await createApi()("work.reading-place.delete", { params: { documentId }, query: undefined, body: undefined })),
  };
}

/** WEB-NF6-RUNDA (MK-9): only the reading place of the sealed note's read; the note itself stays SealedSelfNote's. */
async function readReading(documentId: string): Promise<ReadingPlace> {
  const answer = await createApi()("work.sealed-self-note.get", { params: { documentId }, query: undefined, body: undefined });
  if (answer.ok) return { place: answer.body.readingPlace?.place ?? null, updatedAt: answer.body.readingPlace?.updatedAt ?? null };
  // A missing note is `readingPlace: null` in a 200; any other answer (404 included) is "nedostupno".
  return null;
}

/** MEN-R08: the mentor's consent; any failed or odd answer is null ("nedostupno" / no consent), never "given". */
async function readConsent(documentId: string): Promise<ConsentRead> {
  return consentOf(await createApi()("work.mentor-consent.get", { params: { documentId }, query: undefined, body: undefined }));
}

/** One read of everything the card shows, again when the work is submitted. Never throws. */
async function readAll(documentId: string): Promise<Reads> {
  const quiet = <T,>(p: Promise<T>) => p.catch(() => null);
  const [requests, milestones, messages, slots, returns, reading, consent] = await Promise.all([
    quiet(listRevisionRequests(documentId)), quiet(readWorkMilestones(documentId)),
    quiet(readWorkMessages(documentId)), quiet(readConsultationSlots(slotsCall, documentId)), quiet(readReturns(documentId)),
    quiet(readReading(documentId)), quiet(readConsent(documentId)),
  ]);
  return {
    requests: requests?.kind === "ok" ? requests.requests : null,
    milestones: milestones?.ok ? milestones.body.milestones : null,
    messages: messages?.ok ? messages.body.messages : null,
    slots: slots?.kind === "ready" ? slots.slots : null,
    returns,
    reading,
    consent,
  };
}

export function MentorMount({ assignmentId, documentId, submitted, editor, onOrigin, replayHref = "" }: {
  /** The assignment of the work; its rubric, when there is one, replaces the working criteria. */
  assignmentId?: string;
  documentId: string; submitted: boolean;
  /** ED-CIJELI D01: opens the origin page ("Podrijetlo"); absent = the toolbar has no such button. */
  onOrigin?: () => void;
  /** The replay page, for "Usporedi predaje" when fewer than two versions were sent. */
  replayHref?: string;
  /** The open editor; the abstract's length is counted from its text. */
  editor: HostSectionContext["editor"];
}) {
  const [attempt, setAttempt] = useState(0);
  const [allWords, setAllWords] = useState<number | null>(null);
  const [reads, setReads] = useState<Reads>(LOADING);
  const [words, setWords] = useState<number | null>(null);
  const [byRubric, setByRubric] = useState(false);
  // DEMO-POP-3: null while the student's mentored works are read; the thesis panel waits for them.
  const [thesis, setThesis] = useState<boolean | null>(null);
  // ED-CIJELI D19: "Kako mentor radi" is the mentor's working style; undefined while read, null when unavailable.
  const [howText, setHowText] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setThesis(null);
    setHowText(undefined);
    void createApi()("student.mentored-assignments.get", { params: undefined, query: undefined, body: undefined })
      .catch(() => ({ ok: false }) as const)
      .then((answer) => {
        if (!live) return;
        setThesis(thesisShownOf(answer as MentoredRead, assignmentId));
        const teacherId = mentorIdOf(answer as MentoredRead, assignmentId);
        if (teacherId === null) { setHowText(null); return; }
        void createApi()("mentorship.working-style.get", { params: { teacherId }, query: undefined, body: undefined })
          .catch(() => ({ ok: false }) as const)
          .then((style) => { if (live) setHowText(workingStyleOf(style as Parameters<typeof workingStyleOf>[0])); });
      });
    return () => { live = false; };
  }, [assignmentId]);
  // IDE-F4-WEB-NACRT-SREDINA-ROKA: the assignment's period, from the notice the editor already reads once.
  const [period, setPeriod] = useState<WorkPeriod | null>(null);
  useEffect(() => {
    setPeriod(null);
    if (!assignmentId) return;
    let live = true;
    void noticeOnce(assignmentId).then((read) => { if (live) setPeriod(periodOf(read)); }, () => undefined);
    return () => { live = false; };
  }, [assignmentId]);
  useEffect(() => {
    setByRubric(false);
    if (!assignmentId) return;
    let live = true;
    // Only a rubric with criteria replaces them; any other answer keeps the card as it was.
    void readRubric(createApi(), assignmentId).then((read) => { if (live) setByRubric(read.kind === "ok"); });
    return () => { live = false; };
  }, [assignmentId]);
  useEffect(() => {
    let live = true;
    setReads(LOADING);
    void readAll(documentId).then((next) => { if (live) setReads(next); });
    return () => { live = false; };
  }, [documentId, submitted, attempt]);
  useEffect(() => {
    if (!editor) { setWords(null); setAllWords(null); return; }
    const count = () => { setWords(abstractWords(editor.state.doc)); setAllWords(docWords(editor.state.doc as unknown as Parameters<typeof docWords>[0])); };
    // Both counts walk the whole document: after the first update they are read once per pause, not per key.
    const counter = trailingDebounce(count);
    count();
    editor.on("update", counter.run);
    return () => { editor.off("update", counter.run); counter.cancel(); };
  }, [editor]);

  // WEB-NF6-RUNDA (MK-8): the latest whole-work return gives the revision its deadline and the mentor's comment.
  const ret = reads.returns ? currentReturn(latestReturn(reads.returns, documentId), reads.requests ?? []) : null;
  const state = reads.requests === undefined && !submitted ? undefined : withReturn(workStateOf(submitted, reads.requests ?? null, reads.consent), ret);
  const said = reads.requests === undefined || reads.returns === undefined ? undefined
    : reads.requests === null || reads.returns === null ? null : { ret, requests: reads.requests };
  // MEN-R06 (MEN-21): what the student was shown is told to the server once per page; a failed call is retried on the next read.
  const reported = useRef<{ documentId: string; ids: Set<string> }>({ documentId, ids: new Set() });
  const onShown = useCallback((shown: readonly RevisionRequest[]) => {
    if (reported.current.documentId !== documentId) reported.current = { documentId, ids: new Set() };
    const mine = reported.current;
    const items = unreportedSeen(shown, mine.ids);
    if (items.length === 0) return;
    items.forEach((i) => mine.ids.add(i.id));
    void reportSeen(createApi(), documentId, items).then((done) => {
      items.forEach((i) => { if (!done.includes(i.id)) mine.ids.delete(i.id); });
    });
  }, [documentId]);
  const prep = useMemo(() => prepPort(documentId, readTasks), [documentId]);
  const mark = useMemo(() => readingPort(documentId), [documentId]);
  const placeEditor = editor as unknown as (PlaceEditor & { commands?: { focus(pos?: number): boolean } }) | null;
  // ED-CIJELI D08: the operations stay where they are (comments, the send dialog, the rehearsal); the card asks for them.
  const onAction = useCallback((action: string) => {
    if (action === "walk") requestPanel("comments");
    else if (action === "sendRevision" || action === "sendForReview") requestRevisionAction("send");
    else if (action === "rehearsal") requestRevisionAction("rehearsal");
  }, []);
  const cmp = useMentorCompare({ documentId, assignmentId, replayHref });
  return (
    <>
      <SharedPlan key={documentId} documentId={documentId} role="student" readOnly={submitted} editor={editor}
        visitQuote={editor && !submitted ? (anchor, button) => {
          if (editor.isDestroyed) return false;
          const range = anchorRange(editor.state.doc, anchor);
          if (!range) return false;
          const drawer = button.closest<HTMLDialogElement>('dialog[data-drawer-side="right"]');
          if (drawer) drawer.dispatchEvent(new Event("cancel", { cancelable: true }));
          requestAnimationFrame(() => {
            if (editor.isDestroyed) return;
            const current = anchorRange(editor.state.doc, anchor);
            if (!current) return;
            editor.chain().setTextSelection(current).scrollIntoView().run();
            editor.view.focus();
            // ED-PAPIR-WORD: on the A4 pages the passage can sit in a page the editor's own scrolling misses,
            // so its paragraph is brought into view too.
            const at = editor.view.domAtPos(current.from).node;
            (at instanceof Element ? at : at.parentElement)?.closest("[data-node-id]")?.scrollIntoView({ block: "nearest" });
          });
          return true;
        } : undefined} />
      {assignmentId && documentId && <MentorHelp assignmentId={assignmentId} documentId={documentId} />}
      <MentorCard role="student" onOrigin={onOrigin} compare={cmp.compare} onAction={onAction} state={state} period={period} consent={reads.requests === undefined ? undefined : reads.consent} milestones={reads.milestones} messages={reads.messages} slots={reads.slots}
        seenAt={reads.messages ? seenAtOf("student", reads.messages) : null}
        howText={howText} words={words} prep={null}
        said={<SaidPanel read={said} now={new Date()} onShown={onShown} onRetry={() => setAttempt((n) => n + 1)} />}
        prepPanel={<PrepPanel port={prep} words={allWords} editable={!submitted} onCopy={copyText}
          questions={() => allQuestions(loadNotes(noteStorage(), assignmentId ?? documentId))} />}
        defense={<DefensePanel workId={assignmentId ?? documentId} onCopy={copyText}
          doc={() => (editor ? editor.state.doc as unknown as DefenseNode : null)} />}
        consult={<ConsultPanel documentId={documentId} role="student" revision={1} slotsCall={slotsCall} criteriaCall={null} studentCriteriaCall={studentCriteriaCall} byRubric={byRubric} submitted={submitted} />} />
      {/* WEB-NF6-RUNDA (MK-9): only in the student's own editor, only before submission. */}
      {!submitted && <OwnPanel documentId={documentId} reading={reads.reading} mark={mark}
        currentPlace={placeEditor ? () => placeOf(placeEditor) : undefined}
        onGoToPlace={placeEditor ? (place) => {
          const pos = positionOf(placeEditor.state.doc, place);
          if (pos !== null) placeEditor.commands?.focus(pos);
          return pos !== null;
        } : undefined} />}
      {/* WEB-V16-KOSTUR: "Završni rad", only for a mentored work (DEMO-POP-3); the server's 404 still hides it. */}
      {thesis && <Suspense fallback={null}><ThesisPanel documentId={documentId} role="student" /></Suspense>}
      {cmp.dialogs}
    </>
  );
}
