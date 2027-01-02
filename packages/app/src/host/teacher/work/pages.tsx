"use client";

import { placedBlocks } from "../comments/placed-blocks";
import { LinkArrow, PageFrame, PageState, Skeleton } from "@ductura/ui";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { MentorContent } from "../n06/MentorTools";
import { studioSources } from "../n06/studio-sources";
import { createApi } from "@/client/api";
import { routerPath } from "../../../bases";
import { watchSessionEnd } from "@/client/session-end";
import type { SessionMark } from "@/client/session-marks";
import { readTeacherWorkAccess } from "@/client/teacher-work";
import { WorkMentorSections } from "@/components/editor/mentor/milestones/WorkMentorSections";
import { DefenceContext } from "../n06/StudioDefence";
import { RoundButton } from "./RoundButton";
import { ReadOnlyMentor } from "@/components/editor/mentor/work-state/ReadOnlyMentor";
import { appHref } from "@/components/shell/nav";
import { anchorForSelection, commentBlocks, placeAnchor, placeThreads } from "@/components/teacher/comment-place";
import LiveText, { LiveTextStatus, liveStopped, openMarks, useLiveView } from "@/components/teacher/LiveText";
import { liveWorkHref } from "@/components/teacher/LiveWorkFrame";
import RecordLimits from "@/components/teacher/RecordLimits";
import { selectedRange, selectInBlock } from "@/components/teacher/selection";
import { useProcessSummary } from "@/components/teacher/SummaryCard";
import { useComments } from "@/components/teacher/TeacherComments";
import { commentDrafts } from "../comments/comment-drafts";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import TeacherComments, { type BankInsertion } from "../comments/TeacherCommentsPanel";
import { shownSnapshot } from "../proposals/OriginCheck";
import ProposalsPanel from "../proposals/ProposalsPanel";
import { TextElementsView } from "../text-elements/TextElements";
import { textElementsMessages } from "../text-elements/messages.hr";
import { elementsOfLive } from "../text-elements/model";
import { ReadOnlySheetText } from "../../editor/readonly/ReadOnlySheetText";
import { useTextElements } from "../text-elements/useTextElements";
import { textBlocksOfDocument } from "../../shared/provenance/marked-text";
import { AddToInterview } from "../interview/AddToInterview";
import { paragraphNumber } from "../interview/paragraph-number";
import { manuscriptCounts } from "../n06/facts-model";
import { outlineOf } from "../n06/outline-model";
import { proposalsPort } from "../proposals/port";
import type { TextAnchor } from "@/domain/collaboration";
import { messagesHr as t } from "@/lib/i18n/messages.hr";

import { hostText } from "../../../text";
import { useHost } from "../../context";
import { TeacherBibliographyHost } from "../../editor/bibliography/teacher/TeacherBibliographyHost";
import MobileReview from "../mobile-review/MobileReview";
import { N12Consultations } from "../n12/N12Consultations";
import { n12Messages as consultationMessages } from "../n12/messages.hr";
import type { WorkAccessLost } from "../n06/read";
import WorkFrame from "../n06/WorkFrame";
import { Icon } from "../n06/StudioIcons";
import WorkFold from "../n06/WorkFold";
import type { ChangeAt } from "../work-overview/change-at";
import WorkOverview from "../work-overview/WorkOverview";
import TaskLine from "../work-overview/TaskLine";
import ParagraphOrigin from "../../shared/paragraph-origin/ParagraphOrigin";
import { workFrameMessages as frameText } from "../n06/messages.hr";
import { replayLink } from "../../shared/replay-entry/entry";
import ReplayPage from "../n09/ReplayPage";
import { useTeacherRead } from "../../pages";
import N11Compare from "../n11/Compare";
import type { N11Version } from "../n11/model";
import N11Entry from "../n11/Entry";
import { n11Messages } from "../n11/messages.hr";
import { n11Port } from "../n11/port";
import N07ReceiptPage from "../n07/ReceiptPage";
import SummaryPage from "../n10/SummaryPage";
import { n10Messages } from "../n10/messages.hr";
import { n10Port } from "../n10/port";
import type { N10Port } from "../n10/model";
import { teacherLinks } from "../work-digest/links";
import WorkDigest from "../work-digest/WorkDigest";
import { workDigestPort } from "../work-digest/port";
import WorkShare from "../n06/WorkShare";
import SimilarityLink from "../../shared/similarity/SimilarityLink";
import SimilarityPage from "../../similarity/SimilarityPage";
import { similarityMessages } from "../../shared/similarity/messages.hr";
import TextOrigin from "../work-origin/TextOrigin";
import Talk from "../work-origin/Talk";
import { momentsOf, unlistedOf } from "../work-origin/moments";
import { momentPortOf } from "../work-origin/moment-port";
import { readMarkedText } from "../../shared/provenance/text-read";
import { readOnce } from "../../shared/provenance/text-once";
import ProvenanceMap from "../../shared/provenance/ProvenanceMap";
import InterviewPage from "../interview/InterviewPage";
import { interviewMessages } from "../interview/messages.hr";
import { interviewPort } from "../interview/port";
import ChangesSinceReview from "../changes-since-review/ChangesSinceReview";
import { teacherDetailChangesPort } from "../changes-since-review/port";
import CommentBank from "../comment-bank/CommentBank";
import { commentBankPort, draftCommentsPort } from "../comment-bank/port";
import TeacherDirectEdit from "../direct-edit/TeacherDirectEdit";
import { TEACHER_EDIT_WRITABLE, teacherEditPort } from "../direct-edit/port";
import { WorkMilestones } from "../work-milestones/WorkMilestones";
import { readStatement } from "./rubric/AiContext";
import { RubricMarks } from "./rubric/RubricMarks";
import { WorkGrade } from "./rubric/WorkGrade";
import { ExerciseRubricPublication } from "./rubric/ExerciseRubricPublication";
import TextChecksCard from "./text-checks/TextChecksCard";
import { teacherWorkMessages as workText } from "./messages.hr";
import { useShownSubmission } from "./shown-submission";
import { submissionStyleHr } from "../../shared/submission-style/messages.hr";
import { useShownStyle } from "./shown-style";
import { useShownRevision } from "./shown-revision";
import ReviewPage from "./review/ReviewPage";
import { reviewMessages } from "./review/messages.hr";
import { submissionsMessages } from "../submissions/messages.hr";
import { SlidesOrWork } from "../slides/SlidesReview";
import { kindReaders } from "./kind-readers";
import { SheetOrWork } from "./sheet/SheetReview";
import linkStyles from "./links.module.css";

const editPort = teacherEditPort();

// Read only when the tools are opened, so it stays out of what the page loads first.
const ProcessBrief = lazy(() => import("./rubric-process/ProcessBrief"));

const VIEWS = {
  live: { suffix: "", title: t.liveView.context },
  replay: { suffix: "/reprodukcija", title: t.replay.titleTeacher },
  receipt: { suffix: "/predaja", title: t.receipt.title },
  consultations: { suffix: "/konzultacije", title: consultationMessages.title },
  comparison: { suffix: "/usporedba", title: n11Messages.title },
  summary: { suffix: "/sazetak", title: n10Messages.title },
  interview: { suffix: "/priprema-razgovora", title: interviewMessages.title },
  // WEB-NUZ-PG (NF-5 PG-1): one review of the work, the views as tabs.
  review: { suffix: "/pregled", title: reviewMessages.title },
  // PODUDARNOST (D-260): the similarity report of a submitted work, the same one the student sees.
  similarity: { suffix: "/podudarnost", title: similarityMessages.title },
} as const;

type View = keyof typeof VIEWS;

function WorkStatus({ title, children }: { title: string; children: ReactNode }) {
  return <PageFrame title={title}>{children}</PageFrame>;
}

export function TeacherWorkPage({ documentId, view }: { documentId: string; view: View }) {
  const path = liveWorkHref(documentId);
  const title = VIEWS[view].title;
  if (path === null) return <WorkStatus title={title}><PageState kind="empty" text={t.liveView.invalid} /></WorkStatus>;
  return <Access key={`${view}:${path}`} documentId={documentId} path={path} view={view} />;
}

function Access({ documentId, path, view }: { documentId: string; path: string; view: View }) {
  const { base } = useHost();
  const [access, retry] = useTeacherRead<SessionMark>(base, () => readTeacherWorkAccess());
  const title = VIEWS[view].title;
  if (access?.kind === "ready") return <OpenWork documentId={documentId} path={path} view={view} session={access.value} />;
  return (
    <WorkStatus title={title}>
      {access?.kind === "unavailable" ? <PageState kind="error" text={workText.unavailable} retryLabel={t.teacherLiveWork.retry} onRetry={retry} />
        : access?.kind === "signedOut" ? <PageState kind="empty" text={hostText.signingIn} />
        : access?.kind === "notTeacher" ? <PageState kind="empty" text={t.teacher.signedOut} />
        : <PageState kind="loading" label={workText.loading} />}
    </WorkStatus>
  );
}

function OpenWork({ documentId, path, view, session }: {
  documentId: string; path: string; view: View; session: SessionMark;
}) {
  const { base } = useHost();
  const [ended, setEnded] = useState(false);
  const watch = useRef<ReturnType<typeof watchSessionEnd> | null>(null);
  useLayoutEffect(() => {
    const listener = watchSessionEnd(session, () => setEnded(true));
    watch.current = listener;
    return () => { watch.current = null; listener.close(); };
  }, [session]);
  const current = useCallback(() => watch.current?.ended() === false, []);
  const kind = useMemo(() => kindReaders(), [documentId, session.tag]);
  const summaryPort = useMemo(() => n10Port(current), [current]);

  const title = VIEWS[view].title;
  const workHref = appHref(base, path);
  if (ended) return <WorkStatus title={title}><PageState kind="empty" text={t.liveView.connection.signedOut} /></WorkStatus>;
  if (view === "consultations") {
    // N-12 (WEB-2161). The router adds the basePath itself, so it gets the path without "/aplikacija".
    return <N12Consultations key={documentId} documentId={documentId} workHref={workHref}
      appPath={`${routerPath(workHref)}/konzultacije`} />;
  }
  if (view === "comparison") {
    return <N11Compare key={documentId} port={n11Port} documentId={documentId} signInHref={workHref} workHref={workHref}
      replayHref={replayLink(`${workHref}${VIEWS.replay.suffix}`, "comparison")} />;
  }
  if (view === "summary") {
    // N-10 (WEB-2157): the summary as its own page. Daniel 9. 12.: the curve, the sessions, the origin map and what the
    // record cannot show live here; the live work keeps only the figures and the share, with a link to this page.
    return <ProcessSummaryPage key={documentId} port={summaryPort} documentId={documentId} workHref={workHref} current={current} />;
  }
  if (view === "interview") {
    // N-14 (WEB-1530): the teacher's preparation for a talk about the work.
    return <InterviewPage key={documentId} port={interviewPort} documentId={documentId} workHref={workHref}
      summaryHref={`${workHref}${VIEWS.summary.suffix}`}
      originHref={workHref} moments={{ port: momentPortOf(summaryPort), replayHref: `${workHref}${VIEWS.replay.suffix}` }} />;
  }
  if (view === "review") {
    return <ReviewPage key={documentId} documentId={documentId} current={current} />;
  }
  if (view === "similarity") {
    return <SimilarityPage key={documentId} documentId={documentId} workHref={workHref} role="teacher" onSignedOut={() => setEnded(true)} />;
  }
  if (view === "receipt") {
    // N-07 "Što je student predao" (WEB-2155).
    return <N07ReceiptPage key={documentId} documentId={documentId} workHref={workHref} current={current} />;
  }
  if (view === "replay") {
    return <ReplayPage documentId={documentId} session={session} workHref={workHref} />;
  }
  // WEB-V13-NASTAVNIK-PREGLED: a slides work opens the slides reading, any other work this page.
  // WEB-V14-SHEET-SUBMIT: a spreadsheet work opens the read-only grid; every other kind falls through to the line above.
  // The milestone review (approve, ask for a revision) is mounted in the slides and the sheet reading too, so a
  // teacher can answer a stage a student submitted for any kind of work (WEB#1360).
  const milestones = (shown: number | null) => <KindWorkReview documentId={documentId} shown={shown} workHref={workHref} current={current} />;
  return <SheetOrWork read={kind.sheet} key={`${documentId}:${session.tag}`} documentId={documentId} path={path} below={milestones} fallback={
    <SlidesOrWork read={kind.slides} documentId={documentId} path={path} below={milestones}
      fallback={<LiveWork documentId={documentId} workHref={workHref} session={session} />} />} />;
}


/**
 * N-10 with the whole "Kako je rad nastao" above it; under the origin map the paragraph shares of pasted and unconfirmed
 * input (NAST-POVIJEST-NASTANKA) and what the record cannot show.
 */
function ProcessSummaryPage({ port, documentId, workHref, current }: {
  port: N10Port; documentId: string; workHref: string; current: () => boolean;
}) {
  const [changeAt, setChangeAt] = useState<ChangeAt | null>(null);
  const [firsts, setFirsts] = useState<ReadonlyMap<string, number> | null>(null);
  const digestPort = useMemo(() => workDigestPort(current), [current]);
  const replayHref = `${workHref}${VIEWS.replay.suffix}`;
  // The chapters and the map in "Svi podaci" draw the same text: one read for both.
  const text = useMemo(() => readOnce(readMarkedText), []);
  return <SummaryPage replayHref={replayHref} changeAt={changeAt} firsts={firsts} port={port} documentId={documentId} workHref={workHref} signInHref={`${workHref}${VIEWS.summary.suffix}`}
    digest={(read) => <WorkDigest plain links={teacherLinks} port={digestPort} documentId={documentId} summary={read.summary} details={read.details} />}
    header={(read) => <WorkOverview onRecord={setChangeAt} onFirsts={setFirsts} documentId={documentId} summary={{ kind: "ok", summary: read.summary }} replayHref={replayHref} brief replayInBar />}
    about={<TaskLine documentId={documentId} />}
    below={() => <TextOrigin plain legendLinks documentId={documentId} call={text} replayHref={replayHref} />}
    aside={(read) => <Talk plain changeAt={changeAt} versions={read.versions ?? []} sessions={read.summary.sessions.items} unlisted={unlistedOf(read.summary, read.details, read.notes)} moments={momentsOf(read.summary, read.details, read.notes)} replayHref={replayHref} />}
    map={<ProvenanceMap documentId={documentId} textCall={text} />}
    after={<><WorkShare documentId={documentId} folded paragraphs="pg-odlomci" /><ParagraphOrigin documentId={documentId} replayHref={replayHref} /><RecordLimits folded /></>} />;
}

/** The milestone review of a slides or a spreadsheet work; the text work mounts it inside its own page. */
function KindWorkReview({ documentId, shown, workHref, current }: { documentId: string; shown: number | null; workHref: string; current: () => boolean }) {
  const call = useMemo(() => createApi(), []);
  const submission = useShownSubmission(documentId, { revision: shown, snapshot: "", href: workHref });
  return <>
    <WorkMilestones key={`milestones:${documentId}`} documentId={documentId} call={call} />
    <WorkGrade key={`grade:${documentId}`} documentId={documentId} call={call} submission={submission} />
    <ExerciseRubricPublication key={`publication:${documentId}`} documentId={documentId} call={call} current={current} submission={submission} />
  </>;
}

// A 204 confirms this live work exists before its first publication. Keep the
// same private workspace through a tab pause and the arrival of the first text.
export function emptyStudioDraft(view: ReturnType<typeof useLiveView>["view"]): boolean {
  return view.empty && view.document === null && view.hash === null && !liveStopped(view)
    && view.connection !== "loading" && !view.submitted && !view.awaitingPublication;
}

type LiveWorkProps = { documentId: string; workHref: string; session: SessionMark };

function DeniedLiveWork({ reason }: { reason: WorkAccessLost }) {
  return <WorkStatus title={VIEWS.live.title}><PageState kind="empty" text={t.liveView.connection[reason]} /></WorkStatus>;
}

export function LiveWork(props: LiveWorkProps) {
  // Unmount the reader and its subscriptions when either read refuses access.
  const [lost, setLost] = useState<WorkAccessLost | null>(null);
  if (lost) return <DeniedLiveWork reason={lost} />;
  return <LiveReader {...props} onAccessLost={setLost} />;
}

function LiveReader({ documentId, workHref, session, onAccessLost }: LiveWorkProps & { onAccessLost: (reason: WorkAccessLost) => void }) {
  const rubricCall = useMemo(() => createApi(), []);
  const { view, current, resumeReturnedWork } = useLiveView(documentId, session);
  const readerDenial = view.connection === "signedOut" || view.connection === "notFound" ? view.connection : null;
  const fallback = readerDenial === null && view.document === null && !view.empty && view.connection === "retrying";
  const elementsState = useTextElements(documentId, fallback, current);
  const denied = readerDenial ?? elementsState.accessLost ?? null;
  useEffect(() => {
    if (denied !== null) onAccessLost(denied);
  }, [denied, onAccessLost]);
  const stopped = denied !== null;

  const [versions, setVersions] = useState<readonly N11Version[]>([]);
  const summary = useProcessSummary(documentId, current, !stopped);
  const briefPort = useMemo(() => n10Port(current), [current]);
  const briefStatement = useCallback((id: string) => readStatement(rubricCall, id), [rubricCall]);
  const comments = useComments(documentId, current, !stopped);
  const revoked = stopped || comments.outcome?.kind === "forbidden" || comments.outcome?.kind === "signedOut";
  const forms = useMemo(() => commentDrafts(documentId), [documentId, session.tag, revoked]);
  useUnsentSource(forms.held);
  const textRef = useRef<HTMLDivElement>(null);
  // WEB-2153: use the older text-elements route only when the live reader has not shown text.
  const [draft, setDraft] = useState<TextAnchor | null>(null);
  // WEB-V17-BANK-INSERT: a bank text on its way into the new comment.
  const [insertion, setInsertion] = useState<BankInsertion | null>(null);
  // ED-130: the text of a check waits until its new comment is open; an insertion already there
  // when the form opens is not applied, so it goes in only after the draft is on screen.
  const [checked, setChecked] = useState<BankInsertion | null>(null);
  useEffect(() => {
    if (checked === null) return;
    setInsertion((now) => ({ n: (now?.n ?? 0) + 1, text: checked.text }));
    setChecked(null);
  }, [checked]);
  // INT-15: a new comment names the revision of the text on screen.
  const { revision, commentState, refresh: refreshRevision } = useShownRevision(documentId, view.hash, view.submitted || !!view.awaitingPublication, current, !stopped && view.document !== null && (view.sharedRevision === undefined || view.connection === "live"),
    undefined, undefined, view.submission, view.sharedRevision);
  const proposalSnapshot = useMemo(() => !revoked && comments.outcome?.kind === "ok" && !comments.outcome.stale
    ? shownSnapshot(documentId, view, revision, commentState) : undefined,
  [revoked, comments.outcome, documentId, view, revision, commentState]);
  const placed = stopped || comments.outcome?.kind !== "ok" ? [] : placeThreads(view.document, comments.outcome.threads);
  const gaps = !stopped && summary.outcome?.kind === "ok" ? summary.outcome.summary.gaps.items : [];
  const showingSubmission = view.submitted && revision !== null && !view.awaitingPublication;
  // The initial reader also has submitted=false, before it knows whether the work is a draft.
  const showingDraft = !view.submitted && (view.awaitingPublication || view.document !== null || emptyStudioDraft(view));
  const receiptHref = `${workHref}${VIEWS.receipt.suffix}`;
  // ARH-C2: a grade and a level go to the submission on screen; the text of a draft changes all the time, its state does not.
  const submissionSnapshot = view.hash && view.submission ? `${view.hash}:${view.submission.attempt}` : view.hash ?? "";
  const submission = useShownSubmission(documentId, { revision: showingSubmission ? revision : null, snapshot: view.submitted ? submissionSnapshot : "draft",
    href: workHref, enabled: !stopped });
  const style = useShownStyle(documentId, { submitted: view.submitted, returned: !!view.awaitingPublication, hash: view.hash, revision, target: submission.target });
  const formed = style.kind === "ready" ? style.style : undefined;
  // NAS-R19: a v3 text with citations or footnotes is drawn as elements whenever the shared reader holds it.
  const liveElements = useMemo(() => (stopped ? null : elementsOfLive(view.document, formed && { style: formed.style, footnotes: formed.footnote })), [stopped, view.document, formed]);
  const shownElements = liveElements ?? (fallback ? elementsState.elements : null);
  // The older route answers for a submitted work too, but it cannot say which submission its text is.
  const unformed = (view.document !== null && style.kind === "ready" && style.failed)
    || (liveElements === null && shownElements !== null && submission.target.kind === "unshown");
  // The status bar includes headings. Submission rows only count the body, as in the Studio reader.
  // Use only the verified bytes on the page. A receipt can predate the current draft.
  const sources = useMemo(() => stopped ? [] : studioSources(view.document), [stopped, view.document]);
  const { words, paragraphWords } = useMemo(() => {
    const blocks = stopped ? null : textBlocksOfDocument(view.document);
    if (!blocks) return { words: null, paragraphWords: null };
    return manuscriptCounts(blocks);
  }, [stopped, view.document]);
  // PRIKAZ-RADA-GRAF: the headings of the text on screen, for "Struktura rada".
  const outline = useMemo(() => (stopped ? [] : outlineOf(view.document)), [stopped, view.document]);
  const select = () => {
    const root = textRef.current;
    const range = root && selectedRange(root, window.getSelection());
    if (view.document && range) setDraft(anchorForSelection(view.document, range.nodeId, range.start, range.end));
  };

  // OC-54: the paragraph of the marked words, for „Dodaj u razgovor”.
  const marked = !stopped && draft && placeAnchor(view.document, draft)
    ? paragraphNumber(textBlocksOfDocument(view.document) ?? [], draft.nodeId) : null;

  if (denied !== null) return <DeniedLiveWork reason={denied} />;
  return (
    <MobileReview>
      <DefenceContext.Provider value={{ outcome: stopped ? null : comments.outcome, current, refresh: comments.load, submitted: view.submitted }}>
      <MentorContent.Provider value={{ doc: stopped ? null : view.document,
        insert: !stopped && revision !== null && comments.outcome?.kind === "ok" && !comments.outcome.stale && placeAnchor(view.document, draft)
          ? text => setInsertion(now => ({ n: (now?.n ?? 0) + 1, text })) : undefined }}>
      <WorkFrame onAccessLost={onAccessLost} resumeReturnedWork={resumeReturnedWork} liveSubmitted={view.submitted} liveEnded={stopped} versions={versions} readable={!stopped && view.document !== null} documentId={documentId} current={current} gaps={gaps} summary={stopped ? null : summary.outcome} words={words} outline={outline}
        emptyDraft={emptyStudioDraft(view)} sources={sources} studioEdition={view.submitted || view.awaitingPublication ? revision : "live"}
        shownSubmission={view.submitted && revision !== null && paragraphWords !== null ? { revision, paragraphWords } : undefined}
        reviewDocument={stopped || comments.outcome?.stale || revision === null ? null : view.document} placed={placed} selection={draft}
        onStudioComment={(id, quote, body, startHint) => {
          if (stopped || !current() || !view.document || comments.outcome?.kind !== "ok") return false;
          // Recheck the passage against the verified work. Never retarget an open draft
          // or attach a comment to a similar passage elsewhere in the paragraph.
          const block = textBlocksOfDocument(view.document)?.find((item) => item.id === id);
          if (!block) return false;
          const start = startHint ?? draft?.startHint ?? (block.text.length - block.text.trimStart().length);
          const anchor = anchorForSelection(view.document, id, start, start + quote.length);
          if (!anchor || anchor.quote !== quote || placeAnchor(view.document, anchor)?.start !== start) return false;
          if (draft) return draft.nodeId === id && draft.quote === quote &&
            draft.prefix === anchor.prefix && draft.suffix === anchor.suffix;
          setDraft(anchor);
          if (body.trim()) setChecked({ n: 1, text: body });
          return true;
        }}
        planRevision={comments.outcome?.stale ? null : revision}
        changes={stopped ? null : <ChangesSinceReview key={`changes:${documentId}`} documentId={documentId} port={teacherDetailChangesPort}
          triggerContent={<><Icon name="pulse" /><span className="visually-hidden">Otvori promjene </span>Od zadnjeg pregleda <span>Pregledaj <Icon name="right" size={15} /></span></>} />}
        connection={shownElements === null ? <LiveTextStatus view={view} showAge /> : null}
        comments={stopped ? null : <>
          {draft && marked !== null && <AddToInterview key={`${draft.nodeId}:${draft.quote}`} documentId={documentId} paragraph={marked}
            interviewHref={workHref + VIEWS.interview.suffix} />}
          <TeacherComments replayHref={view.document && view.connection === "live" && !view.submitted && !view.awaitingPublication
              ? workHref + VIEWS.replay.suffix : undefined} consultationHref={workHref + VIEWS.consultations.suffix} documentId={documentId} outcome={comments.outcome} placed={placed}
              nodeOrder={view.document ? commentBlocks(view.document) : []}
              places={view.document ? placedBlocks(view.document) : []} current={current} readOnly={view.document === null}
              forms={forms} draft={draft} revision={revision} commentState={commentState} refreshRevision={refreshRevision} insert={insertion}
              textRoot={() => textRef.current} locate={(anchor) => placeAnchor(view.document, anchor)}
              onDraftDone={() => setDraft(now => now === draft ? null : now)}
              onReload={() => void comments.load()} onShow={({ nodeId, start, end }) => {
                const root = textRef.current;
                if (!root || selectInBlock(root, nodeId, start, end)) return;
                // A picture, table, formula or box has no letters to select: show the block itself.
                [...root.querySelectorAll<HTMLElement>("[data-node-id]")].find((el) => el.dataset.nodeId === nodeId)?.scrollIntoView({ block: "center" });
              }} /></>}
        text={<>
          {unformed && <p className="note" role="status">{submissionsMessages.styleFailed}</p>}
          {view.document !== null && style.kind === "ready" && style.newerPrint && <p className="note" role="status">{submissionStyleHr.unknownPrint}</p>}
          {view.document !== null && style.kind === "waiting" ? <Skeleton label={frameText.loading} />
            : shownElements !== null
            ? <>
              {liveElements !== null && <p><span className="sync-chip" data-tone={view.submitted ? "ok" : view.connection === "live" ? "ok" : "warn"} role="status">
                <span className="sync-chip__dot" aria-hidden="true" />{view.submitted ? t.liveView.submitted : view.sharedRevision !== undefined ? t.liveView.shared(view.sharedRevision) : t.liveView.connection[view.connection]}</span></p>}
              {view.awaitingPublication && <p className="note">{workText.awaitingPublication}</p>}
              <div ref={textRef} onMouseUp={select} onKeyUp={select} onTouchEnd={select}>
                <TextElementsView elements={shownElements} marks={liveElements ? openMarks(placed) : []} />
              </div>
            </>
            : <>
              {view.connection === "retrying" && view.document === null && <p role="alert">{workText.liveUnavailable}</p>}
              {fallback && elementsState.unavailable && <p role="status">{textElementsMessages.unavailable}</p>}
              <LiveText view={view} pendingReturnNote={view.awaitingPublication ? workText.awaitingPublication : undefined} marks={openMarks(placed)} textRef={textRef} onSelect={select} controlsInShell
                renderText={(document, marks) => <ReadOnlySheetText insideReader document={document} marks={marks} citationStyle={formed}
                  onRange={(range) => setDraft(anchorForSelection(document, range.nodeId, range.start, range.end))} />} />
            </>}
          {!stopped && <ul data-teacher-work-links="" className={linkStyles.links}>
            {showingSubmission && <>
              <li><a href={`${workHref}${VIEWS.review.suffix}`}>{reviewMessages.entry}<LinkArrow /></a></li>
              <li><a href={receiptHref}>{VIEWS.receipt.title}<LinkArrow /></a></li>
              <SimilarityLink documentId={documentId}><li><a href={`${workHref}${VIEWS.similarity.suffix}`}>{VIEWS.similarity.title}<LinkArrow /></a></li></SimilarityLink>
            </>}
            {/* Daniel 9. 12.: the replay and the consultations are linked once, in the head. */}
            <N11Entry onVersions={setVersions} port={n11Port} documentId={documentId} href={`${workHref}${VIEWS.comparison.suffix}`} />
          </ul>}
        </>}
        aside={facts => <>
          {!stopped && <>
            <ReadOnlyMentor documentId={documentId} role="teacher"
              submitted={showingSubmission ? true : showingDraft ? false : undefined}
              receiptHref={showingSubmission ? receiptHref : undefined} />
            {/* ED-CIJELI D10/D89/D27 (mentor3.js): the teacher's Etape and Poruke, with the deadline edit while the work is open. */}
            <RoundButton documentId={documentId} replayHref={`${workHref}${VIEWS.replay.suffix}`}
              threads={comments.outcome?.kind === "ok" ? comments.outcome.threads : null}
              elements={shownElements} gaps={summary.outcome?.kind === "ok" ? summary.outcome.summary.gaps.items.length : null} />
            <WorkMentorSections documentId={documentId} role="teacher" current={current}
              mayEditDue={!view.submitted && (view.document !== null || view.empty)} />
            {/* PM2-R04 (M6.4): direct edits. Hidden while the server has no write route (TEACHER_EDIT_WRITABLE=false, TODO(ugovor)): a dead area is not shown. */}
            {TEACHER_EDIT_WRITABLE ? <TeacherDirectEdit key={`direct:${documentId}`} assignmentId={documentId} port={editPort} segments={[]} writable /> : null}
            {/* ED-130: the text checks; a finding becomes a new comment on its words. */}
            {view.document !== null && <TextChecksCard document={view.document} ready={comments.outcome?.kind === "ok"}
              onComment={(anchor, text) => { setDraft(anchor); setChecked((now) => ({ n: (now?.n ?? 0) + 1, text })); }} />}
            {/* The tools used now and then stay closed, so the text and the comments come first. */}
            <div data-tool="tools" tabIndex={-1}><WorkFold summary={frameText.foldTools}>
              {/* WEB-1704 (M6.7): deferred comments and the bank; a draft is anchored to the text selected in the work. */}
              <CommentBank key={`bank:${documentId}`} assignmentId={documentId} drafts={draftCommentsPort} bank={commentBankPort}
                anchor={placeAnchor(view.document, draft) ? draft : null}
                onInsert={(inserted) => setInsertion((now) => ({ n: (now?.n ?? 0) + 1, text: inserted }))} />
              {/* OC-49: how the work came about, beside the rubric. */}
              {showingSubmission && <Suspense fallback={null}><ProcessBrief key={`brief:${documentId}`} documentId={documentId} port={briefPort} assignmentId={facts?.assignmentId ?? null}
                summaryHref={`${workHref}${VIEWS.summary.suffix}`} receiptHref={receiptHref}
                replayHref={revoked || view.awaitingPublication ? null : `${workHref}${VIEWS.replay.suffix}`}
                statement={briefStatement}
                comments={comments.outcome == null ? undefined : comments.outcome.kind === "ok" ? comments.outcome.threads.length : null} /></Suspense>}
              <RubricMarks replayFacts={revoked || view.awaitingPublication ? null : facts} key={`rubric:${documentId}`} documentId={documentId} call={rubricCall} submission={submission} />
              <WorkGrade key={`grade:${documentId}`} documentId={documentId} call={rubricCall} submission={submission} />
              <ExerciseRubricPublication key={`publication:${documentId}:${session.tag}`}
                assignmentId={facts?.assignmentId} documentId={documentId} call={rubricCall} current={current} submission={submission} />
              <WorkMilestones key={`milestones:${documentId}`} documentId={documentId} call={rubricCall} />
              <ProposalsPanel key={documentId} snapshot={proposalSnapshot} documentId={documentId} send={proposalsPort} current={current} />
            </WorkFold></div>
          </>}
        </>}
        below={stopped ? null : <TeacherBibliographyHost documentId={documentId} submitted={view.submitted} />} />
      </MentorContent.Provider>
      </DefenceContext.Provider>
    </MobileReview>
  );
}
