"use client";

// HOST-S1 (graditelj, 21. 11. 2026.): the student's work on one assignment in
// the host (WEB-14, WEB-23), read only through src/client: student.assignments.get
// and student.assignment-work.get with the session's cookie. Signed out →
// AAI@EduHr sign-in, back here; a notice not yet acknowledged → the notice
// first; anyone else's or an unknown assignment → not found. A work in
// progress mounts EditorPageWork, which opens the journal and evidence
// (B-8); no save state is claimed while no journal is open.
import { notFound, useRouter } from "next/navigation";
import { lazy, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { trackVisualViewport } from "../editor/shell/visual-viewport";

import { appHref } from "../../../../../src/components/shell/nav.ts";
import EditorPage, { SheetAlert, SheetNote, SheetRetry } from "../../../../../src/components/editor/EditorPage.tsx";
import { editorWorkRead, frameFailureOf } from "../../../../../src/components/editor/EditorPage.read.ts";
import EditorPageWork from "../../../../../src/components/editor/EditorPageWork.tsx";
import { browserOfflineDeps, forgetFrame, frameOf, offlineFrame, rememberFrame } from "../../../../../src/components/editor/offline-open.ts";
import { ReadOnlyMentor } from "../../../../../src/components/editor/mentor/work-state/ReadOnlyMentor.tsx";
import { readSubmittedWork } from "../../../../../src/components/editor/mentor/work-state/submitted-work-read.ts";
import StatusBar from "../../../../../src/components/editor/StatusBar.tsx";
import { StudentReplayHref, studentReplayHrefOf } from "../editor/replay-target";
import { useWorkFigures } from "../editor/work-figures";
import WorkspaceTopBar from "../../../../../src/components/editor/WorkspaceTopBar.tsx";
import { OglIcon } from "../../../../../src/components/editor/ogl-dialog/parts.tsx";
import reviewStyles from "../editor/work/review/Review.module.css";
import { SubmitRow } from "../editor/work/review/SubmitRow";
import { workKindLabel, workspaceContext, workspaceDueAt, workspaceSubtitle } from "../../../../../src/components/editor/workspace-subtitle.ts";
import { openingView, type StudentView } from "../editor/opening/opening-view";
import { browserTransport, createApi, goToSignIn } from "../../../../../src/client/api.ts";
import { readJournalScope } from "../../../../../src/components/editor/EditorPage.scope";
import { WorksDialog } from "./works-dialog/WorksDialog";
import { editorFrame, frameSource } from "./work/frame-source";
import { messagesHr as t } from "../../../../../src/lib/i18n/messages.hr.ts";

import { PracticeBadge, SaveState } from "@ductura/ui";
import { replayLink } from "../shared/replay-entry/entry";
import { similarityMessages } from "../shared/similarity/messages.hr";
import SimilarityLink from "../shared/similarity/SimilarityLink";
import { studentHostHr } from "./i18n/messages.hr";
import { practiceOf } from "./courses/model";
import { nextPath } from "../../bases";
import { useHost } from "../context";
import { useLocale } from "../../i18n";
import { usePageTitle, workTitle } from "../page-title";
import { ChapterReads, chapterReadsFor } from "../editor/chapter-length/chapter-reads";
import { EditorSessionControls } from "../editor/save-status/EditorSessionControls";
import { AssistantMatchNoticeHost } from "../editor/assistant-match-notice/AssistantMatchNoticeHost";
import { PasteOffers } from "../editor/paste-offers/PasteOffers";
import { PasteSourceHost } from "../editor/paste-source/PasteSourceHost";
import { PasteImagesHost } from "../editor/paste-images/PasteImagesHost";
import { PasteFormatHost } from "../editor/paste-format/PasteFormatHost";
import { PasteLinesHost } from "../editor/paste-lines/PasteLinesHost";
import { PasteWhatHost } from "../editor/paste-what/PasteWhatHost";
import { SmallHelps } from "../editor/small-helps/SmallHelps";
import { FollowWordImports } from "../editor/comments/FollowWordImports";
import { ImportHost } from "../editor/import/ImportHost";
import { RevisionActionsHost } from "../editor/work/review/ReviewHost";
import { ShellView } from "../editor/shell/ShellView";
import { markEditorLook } from "../editor/shell/shell-model";
import { RulesHost } from "../editor/rules/RulesHost";
import { AssistantRules, NoticeInstructions } from "../editor/assistant-rules/AssistantRules";
import { AssistantChat } from "../editor/assistant-chat/AssistantChat";
import { AssistantGuidance } from "../editor/assistant-chat/AssistantGuidance";
import { AssistantHead } from "../editor/assistant-chat/AssistantHead";
import PdfExport from "../editor/export/PdfExport";
import LargeFormatEntry from "../editor/export/LargeFormatEntry";
import { GdocsHost } from "../editor/gdocs/GdocsHost";
import { StatusExtras, beforeSubmissionFor, rehearsalSupplementsFor } from "../editor/status/StatusExtras";
import { StatusTools } from "../editor/status/StatusTools";
import { StatusZoom } from "../editor/status/StatusZoom";
import { SelfNoteStatus } from "../editor/status/SelfNoteStatus";
import { MentorMount } from "../editor/right/MentorMount";
import { DeclarationHost } from "../editor/right/DeclarationEntry";
import { AttachmentsCard, SubmittedAttachments } from "../editor/attachments";
import { DrawingsCard } from "../editor/drawings";
import { SourcesMention } from "../editor/sources-mention/SourcesMention";
import { LiteratureList } from "../editor/sources-mention/LiteratureList";
import { useLocalEditor } from "../../../../../src/components/editor/LocalDocument.tsx";
import { courseIdOf } from "../editor/sources-mention/required-literature";
import { MarksHost } from "../editor/marks/MarksHost";
import { SpellingHost } from "../editor/spelling/SpellingHost";
import { HintsHost } from "../editor/hints/HintsHost";
import { ReadAloudDialogHost } from "../editor/read-aloud/ReadAloudDialog";
import { ReadAloudHost } from "../editor/read-aloud/ReadAloudHost";
import { TypewriterHost } from "../editor/ogl-alati/TypewriterHost";
import { CommentsHost } from "../editor/comments/CommentsHost";
import { QuietWritingSession } from "../editor/writing-session/WritingSessionHost";
import { WritingPaceCard } from "../editor/writing-pace/WritingPaceCard";
import { studentFeed } from "../editor/comments/student-feed";
import { CommentCardHost } from "../editor/comments/CommentCard";
import { ChapterMarks } from "../editor/left/ChapterMarks";
import { ChapterPanel } from "../editor/left/ChapterPanel";
import { FootnoteDialogHost } from "../editor/footnote/FootnoteHost";
import { StudentToolbar } from "../editor/toolbar/StudentToolbar";
import { SelectionBubbleHost } from "../editor/selection-bubble/SelectionBubbleHost";
import { CodeRunMount } from "../editor/code-run/CodeRunPanel";
import { SheetToc } from "../editor/toc/SheetToc";
import { SplitHost } from "../editor/split/SplitHost";
import { SheetLiterature, type LiteratureEditor } from "../editor/bibliography/student/SheetLiterature";
import { SheetAbbreviations, type AbbreviationsEditor } from "../editor/abbreviations/SheetAbbreviations";
import type { TocEditor } from "../../../../editor-core/src/outline/index.ts";
import { RailFooter, ResumeEntry, StartWorkHost, StoppingPlaceHost } from "../editor/left/LeftSectionsHost";
import { studentLeftSections } from "../editor/chapter-length/student-left-sections";
import { StartWork } from "./start-work/StartWork";
import { StartWorkWorkspace } from "./start-work/StartWorkWorkspace";
import { readTemplate } from "./start-work/template-port";
import { startContentFor } from "./start-work/template";
import { workKindOf } from "../slides/editor/work-kind";
import { pageKindOf } from "../editor/sheet/kind-port";
import { RubricCard } from "./rubric/RubricCard";
import { RubricSelfCheck } from "./rubric/SelfCheck";
import { StudentGrade } from "./rubric/StudentGrade";
import { PublishedExerciseRubric } from "./rubric/PublishedExerciseRubric";
import { DirectEditSettingHost } from "./direct-edit-setting/DirectEditSetting";
import { DialogsBHost } from "../editor/dialogs-b/DialogsBHost";
import { ExportDialog } from "../editor/ogl-alati/ExportDialog";
import { SentenceLengthDialog } from "../editor/ogl-alati/SentenceLengthDialog";
import { SampleADialogsHost } from "../editor/ogl-naredbe-a/SampleADialogs";
import { requestSampleA } from "../../../../../src/components/editor/commands/sample-a-request.ts";
import { OglViewsHost } from "../editor/ogl-naredbe-b/OglViewsHost";
import { WorkHistoryHost } from "../editor/work-history/WorkHistoryHost";
import { DraftAccess } from "./access-log/DraftAccess";
import { LeaveWorkHost } from "../editor/leave-work/LeaveWorkHost";
import { leaveWork } from "../leave-work";
import { SubmitDialogHost } from "./submission/editor-dialog/SubmitDialogHost";
import { lazyPart } from "../lazy-part";
import { lateNoteFor } from "./submission/submit/late-note";
import { readAfterSubmission, type AfterSubmission } from "./submission/after/read";
import type { DraftOwner } from "./submission/after/RecoveredDraft";
import { SharedPlan } from "../shared/revision-plan/SharedPlan";
import { readWordRange } from "./work/requirements";
import { workText } from "./work/messages.hr";
import { DeniedState } from "../states/States";
import { ErrorCard, FrameStatus, LoadingCard, OfflineBanner, SubmittedBanner, momentHr } from "./work/frame";

// Loaded apart from the editor: drawn only once it is opened.
const StudentBibliographyHost = lazyPart(() => import("../editor/bibliography/student/StudentBibliographyHost").then((m) => m.StudentBibliographyHost), undefined, true);

// IDE-B6: an open work shows no submitted copy.
const SubmittedWork = lazyPart(() => import("./submission/SubmittedWork").then((m) => m.SubmittedWork));
// IDE-B6: the review checks (and the lekta audits behind them) are not part of opening a work; they load when the view is first drawn.
const ChapterHints = lazyPart(() => import("../editor/right/ChapterHints").then((m) => m.ChapterHints));
const UputeGroup = lazyPart(() => import("../editor/right/UputeGroup").then((m) => m.UputeGroup));
const PregledHost = lazyPart(() => import("../editor/right/PregledHost").then((m) => m.PregledHost));

const NONE = { params: undefined, query: undefined, body: undefined } as const;
// ED-OGL-12: the toolbar's style button asks the SampleADialogsHost mounted below for "Stil odlomka".
const openStyleDialog = () => { requestSampleA("style"); };
/** The student has seen what a returned work asks for and went on to write. */
const WRITING = "pisanje";
const UNREACHED = { ok: false, status: 0, code: "unexpected" } as const;

/** What the sheet holds when no editor is mounted. */
function sheetBody(variant: StudentView, assignmentId: string, title: string | null, reread: () => void, spreadsheet = false, submitted?: { submissionId?: string; documentId?: string; revision?: number }, slides = false): ReactNode {
  if (variant === "submission") {
    return (
      <>
        <SheetNote>{t.editor.submittedReadOnly}</SheetNote>
        <SubmittedWork documentId={submitted?.documentId} revision={submitted?.revision} assignmentId={assignmentId} submissionId={submitted?.submissionId} slides={slides} />
      </>
    );
  }
  // WEB-2105: E-7 `prazno`: the empty sheet with its placeholder, and the way to start (the server decides).
  if (variant === "start") {
    return (
      <>
        <SheetNote>{workText.notStarted}</SheetNote>
        <p aria-hidden="true">{workText.placeholder}</p>
        <StartWork assignmentId={assignmentId} title={title ?? ""} onOpened={reread} spreadsheet={spreadsheet} />
      </>
    );
  }
  // S-07 (E4): the read failed: the cause in a role=alert frame in the error colour, "Pokušaj ponovno" under it.
  if (variant === "unavailable") {
    return (
      <>
        <SheetAlert><p>{t.student.unavailable}</p></SheetAlert>
        <SheetRetry label={t.workspace.openRetry} onRetry={reread} />
      </>
    );
  }
  return (
    <SheetNote>
      {t.workspace.documentNotEditable} <span className="soon">{t.workspace.soon}</span>
    </SheetNote>
  );
}

type Rows = { readonly courses?: readonly { readonly assignments?: readonly unknown[] }[] };

/** P-D1: whether the server marked this assignment as practice; a failed read, a missing row or field is not practice. */
export function isPracticeAssignment(assignments: { readonly ok?: boolean; readonly body?: unknown }, assignmentId: string): boolean {
  if (assignments.ok !== true) return false;
  for (const course of (assignments.body as Rows | null | undefined)?.courses ?? []) {
    for (const row of course.assignments ?? []) {
      if (typeof row !== "object" || row === null) continue;
      const id = (row as { id?: unknown }).id;
      if (typeof id === "string" && id.toLowerCase() === assignmentId.toLowerCase()) return practiceOf(row);
    }
  }
  return false;
}

/** The "Probni" mark and its sentence, under the top bar; nothing for a regular assignment. */
function PracticeNote() {
  return <div data-practice-note=""><PracticeBadge practice /> <span>{studentHostHr.student.practiceNote}</span></div>;
}

// A text work does not need the grid or slide editor bundles.
const StudentSubmitted = lazyPart(() => import("./submission/after/StudentSubmitted").then((m) => m.default));
// The publication comes after the submission, so it is not in the initial editor JavaScript (IDE-B6).
const PublishedAssessment = lazyPart(() => import("./rubric/PublishedAssessment").then((m) => m.PublishedAssessment));
const SheetPage = lazy(() => import("../editor/sheet/SheetPage").then(m => ({ default: m.SheetPage })));
const SlidesWork = lazy(() => import("../slides/editor/SlidesWork").then(m => ({ default: m.SlidesWork })));

/** `plain`: a page of the app at the editor's address (the submitted work, no access), without the editor's look. */
type Shown = { kind: "loading" } | { kind: "notFound" } | { kind: "page"; node: ReactNode; plain?: true };

/** RIT-1: what the teacher sees about how the submitted work came about; its place reads it, the page only names the work. */
function SubmittedOrigin(work: { documentId: string; assignmentId: string; submittedAt: string; replayHref: string }) {
  return useWorkFigures()?.submitted(work) ?? null;
}

export function WorkEditorPage({ assignmentId }: { assignmentId: string }) {
  const { base, institution, institutionSlug, displayName } = useHost();
  const router = useRouter();
  const [shown, setShown] = useState<Shown>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  // WEB-NASLOVI-SVE: the tab reads "<naziv rada> — Pisanje" once the work is read.
  const [name, setName] = useState<string | null>(null);
  usePageTitle(workTitle(name, useLocale().app.host.titleWriting));
  useEffect(() => trackVisualViewport(), []);
  // The first HTML carries the editor's look by the address alone (editor-look-path.ts): what is not the editor gives it back.
  const plain = shown.kind === "page" && shown.plain === true;
  useLayoutEffect(() => {
    const clear = markEditorLook(document.documentElement);
    if (plain) clear();
    return clear;
  }, [plain]);
  useEffect(() => {
    let live = true;
    if (attempt > 0) setShown({ kind: "loading" });
    const here = appHref(base, `/student/radni-prostor/${assignmentId}`);
    void (async () => {
      const client = createApi();
      const writing = new URLSearchParams(window.location.search).has(WRITING);
      // IDE-B8: word limits are optional. Start the request in parallel, even when access
      // or a return for revision will prevent the editor from opening.
      const limits = readWordRange(assignmentId).catch(() => null);
      const [courses, mentored, workAnswer, afterReturn] = await Promise.all([
        client("student.assignments.get", NONE).catch(() => UNREACHED),
        client("student.mentored-assignments.get", NONE).catch(() => UNREACHED),
        client("student.assignment-work.get", NONE).catch(() => UNREACHED),
        writing ? null : readAfterSubmission(assignmentId).catch(() => null),
      ]);
      if (!live) return;
      // ED-OFFLINE-OTVORI: no network at all, so a work this person already opened here mounts from its kept frame.
      const offline = browserOfflineDeps();
      const source = frameSource(assignmentId, courses, mentored, workAnswer);
      const assignmentsAnswer = source.assignments;
      const kept = source.offline ? editorFrame(offlineFrame(assignmentId, offline)) : null;
      const assignments = kept === null ? assignmentsAnswer : { ok: true, status: 200, body: kept.assignments } as const;
      const work = kept === null ? workAnswer : { ok: true, status: 200, body: kept.work } as const;
      const read = editorWorkRead(assignmentId, assignments, work, { refusals: true });
      if (read.kind === "ready" && kept === null && assignmentsAnswer.ok && workAnswer.ok) {
        rememberFrame(assignmentId, frameOf(assignmentId, assignmentsAnswer.body, workAnswer.body), offline);
      } else if (source.notice || source.submitted || read.kind === "signedOut" || read.kind === "denied" || read.kind === "notFound") {
        // A later total outage must not reopen an obsolete in-progress frame.
        forgetFrame(assignmentId, offline);
      }
      if (read.kind === "signedOut") return goToSignIn(here);
      if (read.kind === "noticeFirst" || (read.kind === "unavailable" && source.notice)) return router.replace(nextPath(base, `/student/zadatak/${assignmentId}`));
      if (read.kind === "notFound") return setShown({ kind: "notFound" });
      // Design alignment 27. 11. 2026. (A3): a 403 is not a read error; the heading and the way back to one's own space.
      if (read.kind === "denied") {
        return setShown({ kind: "page", plain: true, node: <div className="page"><DeniedState title={t.access.deniedTitle} backLabel={t.access.backToOwn} backHref={appHref(base, "/")} /></div> });
      }
      const kind = workKindOf(assignments, assignmentId);
      const spreadsheet = pageKindOf(assignments, assignmentId) === "spreadsheet";
      const textDraft = read.kind === "ready" && read.workState === "in_progress" && kind === "text" && !spreadsheet;
      const frame = openingView({ role: "student", read, wordRange: textDraft ? null : await limits });
      if (!live) return;
      const useBeforeCount = beforeSubmissionFor(assignmentId);
      const useLate = read.kind === "ready" ? lateNoteFor(assignmentId, read.workState, read.dueAt, read.extendedDueAt ?? null) : undefined;
      const title = read.kind === "ready" ? read.title : null;
      setName(title);
      // Design alignment 27. 11. 2026. (S-07): "{kolegij}, {vrsta}, rok {rok}", the extended deadline when there is one.
      const subtitle = read.kind === "ready" ? workspaceSubtitle(read) : null;
      // WEB-NUZ-PREDAJA-1 (P-17): only the full editor has the text the count reads, so only it counts.
      const bar = <WorkspaceTopBar assignmentId={assignmentId} base={base} title={title} subtitle={subtitle}
        context={read.kind === "ready" ? workspaceContext(read) : null} dueAt={read.kind === "ready" ? workspaceDueAt(read) : null}
        readOnly={frame.view === "submission"} inert={frame.view === "unavailable" || frame.view === "start"}
        inertReason={frame.view === "start" ? workText.notStarted : undefined} compact={frame.view === "draft"}
        // The prototype's header carries the count (nf2.js header(): "Predaja rada" with its number and note).
        useBeforeCount={frame.view === "draft" ? useBeforeCount : undefined} />;
      // WEB-2136: "samo naslovi" and panel widths, only where the panels are (the full editor). ED-MENTOR-POGLED:
      // the mentor's view is the top bar's "Mentor" on this page, not a separate route.
      const studentReplayTarget = studentReplayHrefOf(here, { draft: frame.view === "draft", text: kind === "text", spreadsheet, offlineCopy: kept !== null });
      const studentReplay = studentReplayTarget ?? undefined;
      // The sample's top bar has no "Reprodukcija"; the link is offered by "Svi alati i naredbe" through StudentReplayHref.
      const topBar = frame.view !== "unavailable" && kind === "text" && !spreadsheet
        ? <ShellView editable={frame.view === "draft"} historyAvailable={frame.view === "draft"}>{bar}</ShellView>
        : bar;
      // P-D1: a practice assignment says so in the header of the editor (the submission flow is not touched).
      const practice = read.kind === "ready" && isPracticeAssignment(assignments, assignmentId);
      const practiceNote = practice ? <PracticeNote /> : null;
      const exerciseFeedback = (documentId: string) =>
        <><StudentGrade key={`grade:${documentId}`} documentId={documentId} here={here} /><PublishedExerciseRubric key={documentId} documentId={documentId} here={here} /></>;
      const length = { words: null, range: frame.range };
      // WEB-V13-UREDNIK: a slides work in progress opens the slides editor, anything else the text editor below.
      // Its top bar is the plain one: the shell view switches and the history buttons only work on the text editor.
      // WEB-V14-SHEET-PAGE: a spreadsheet work (`workKind ?? documentKind`) opens the grid; the slides branch below is unchanged.
      // ED-PREDANO-STUDENT: a returned work opens with what the teacher asked for; "Otvori editor" leads on to writing.
      const returned = afterReturn?.kind === "ready" && afterReturn.work.standing === "rework" ? afterReturn.work : null;
      const showSubmitted = (after: AfterSubmission, localDraft?: Promise<DraftOwner | null>) => {
        const { documentId } = after.submitted;
        const replayPage = appHref(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}/reprodukcija`);
        setShown({ kind: "page", plain: true, node: <StudentSubmitted key={after.submitted.submissionId} assignmentId={assignmentId} work={after} title={title ?? t.workspace.title} localDraft={localDraft}
          byline={{ kind: read.kind === "ready" ? workKindLabel(read.workType) : undefined, institution, author: kept === null ? displayName : null }}
          replayHref={replayLink(replayPage, "work", { kind: "step", index: 0 }) + "&predano=" + after.submitted.revision}
          worksHref={appHref(base, "/student/moji-radovi")} onSignedOut={() => goToSignIn(here)}
          onContinue={() => { window.history.replaceState(null, "", `?${WRITING}=1`); setAttempt((n) => n + 1); }}
          published={<><StudentGrade documentId={documentId} here={here} /><PublishedAssessment documentId={documentId} assignmentId={assignmentId} here={here} /></>}
          more={<>{practiceNote}
            <SubmittedBanner assignmentId={assignmentId} base={base} lead={workText.submittedLead.replace("{at}", momentHr(after.submitted.at) ?? "")} />
            <NoticeInstructions assignmentId={assignmentId} />
            {exerciseFeedback(documentId)}
            <PublishedAssessment documentId={documentId} assignmentId={assignmentId} here={here} />
            <ReadOnlyMentor role="student" submitted documentId={documentId} submittedAt={after.submitted.at} />
            <SharedPlan documentId={documentId} role="student" readOnly />
            <SubmittedAttachments assignmentId={assignmentId} onSignedOut={() => goToSignIn(here)} />
            <SubmittedOrigin documentId={documentId} assignmentId={assignmentId} submittedAt={after.submitted.at} replayHref={replayPage} />
            <DirectEditSettingHost documentId={documentId} here={here} submitted /></>} /> });
      };
      if (frame.view === "draft" && kind === "text" && !spreadsheet && returned !== null) return showSubmitted(returned);
      if (read.kind === "ready" && frame.view === "draft" && spreadsheet) {
        return setShown({ kind: "page", node: <SheetPage assignmentId={assignmentId} course={read.course} title={read.title} topBar={<WorkspaceTopBar assignmentId={assignmentId} title={title} subtitle={subtitle} />} length={length} unreadable={false} onRetry={() => setAttempt((n) => n + 1)} exerciseFeedback={exerciseFeedback} /> });
      }
      if (read.kind === "ready" && frame.view === "draft" && kind !== "text") {
        return setShown({ kind: "page", node: <SlidesWork assignmentId={assignmentId} course={read.course} title={read.title} topBar={<WorkspaceTopBar assignmentId={assignmentId} base={base} title={title} subtitle={subtitle} />} length={length} unreadable={kind === "unreadable"} onRetry={() => setAttempt((n) => n + 1)} exerciseFeedback={exerciseFeedback} /> });
      }
      if (read.kind === "ready" && frame.view === "draft") {
        const feed = studentFeed();
        // Only a fresh answer for this assignment can enable live publishing.
        // A kept offline frame lets the student keep writing, never grants consent.
        const noticeAcknowledged = kept === null && read.workState !== "submitted" && assignmentsAnswer.ok &&
          assignmentsAnswer.body.courses.some((course) => course.assignments.some((row) =>
            row.id.toLowerCase() === assignmentId && row.noticeFirst === false));
        const showDraft = (wordRange: typeof frame.range) => setShown({
          kind: "page",
          node: <StudentReplayHref.Provider value={studentReplayTarget}><ChapterReads.Provider value={chapterReadsFor(assignmentId)}>
            <EditorPageWork key={assignmentId} assignmentId={assignmentId} noticeAcknowledged={noticeAcknowledged} base={base} course={read.course} title={read.title} topBar={topBar} headerNote={practiceNote} length={{ words: null, range: wordRange }}
            startContent={startContentFor(readTemplate)}
            statusExtra={<StatusExtras />} statusZoom={<><StatusZoom /><StatusTools /></>} statusProfile={institutionSlug ? institutionSlug.toUpperCase() : null} statusTrailing={<SelfNoteStatus workId={assignmentId} bare />} footnoteDialog={FootnoteDialogHost}
            toolbar={(ctx) => <><StudentToolbar {...ctx} openStyle={openStyleDialog} /><CodeRunMount assignmentId={assignmentId} />
              <SelectionBubbleHost replayHref={studentReplay} workId={assignmentId} workType={read.workType} confirmedWorkSchemaVersion={ctx.confirmedWorkSchemaVersion} underlineAvailable={ctx.underlineAvailable} />
              <PasteOffers>
                {/* ED-76: a paste that holds a quote from the source notebook offers its citation. */}
                <PasteSourceHost documentId={ctx.documentId} />
                {/* ED-108: after a paste, "Zalijepljeno. Što je ovo?": a quote, a source note, the stash or the text as it is. */}
                <PasteWhatHost documentId={ctx.documentId} workId={assignmentId} />
                {/* ED-POB-11: after a passage from a PDF, "Spoji retke" joins its printed lines into paragraphs. */}
                <PasteLinesHost />
                {/* ED-POB-92: after a passage from Word, the pictures it left out, each in the place of its mark. */}
                <PasteImagesHost assignmentId={assignmentId} schemaVersion={ctx.confirmedWorkSchemaVersion} />
                {/* ED-POB-11: a paste that lost a part of its look says so in one line. */}
                <PasteFormatHost />
                {/* NAR-10: "Poništi" after a removed table or a moved chapter, and the key of a tool clicked again and again. */}
                <SmallHelps />
              </PasteOffers></>} useSupplements={rehearsalSupplementsFor(assignmentId)}
            triggers={({ documentId }) => <SourcesMention documentId={documentId} assignmentId={assignmentId}
              openOrigin={() => leaveWork(() => router.push(nextPath(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}/podrijetlo-teksta`)))} />}
            literature={({ documentId }) => <LiteratureList assignmentId={assignmentId}
              // ED-OGL-7: "Stanje literature" opens from the sample's "Uskladi literaturu", in its window.
              sync={(close) => <BibliographyMount documentId={documentId} assignmentId={assignmentId} courseId={courseIdOf(assignments, assignmentId)} onClose={close} />} />}
            hostSections={{
              // ED-CIJELI B24/B42 (prototype right.js `pre [nacrt, upute]`): the instructions and the rubric are the "Upute" view of Pregled.
              review: ({ editor, scope, assignmentId: id, documentId }) => <Suspense fallback={null}><PregledHost editor={editor} assignmentId={id} documentId={documentId} wordRange={wordRange}
                upute={<UputeGroup editor={editor} assignmentId={assignmentId} documentId={documentId} wordRange={wordRange}
                  task={<><NoticeInstructions assignmentId={assignmentId} dueAt={workspaceDueAt(read)} /><WritingPaceCard assignmentId={assignmentId} here={here} /><RubricCard assignmentId={assignmentId} here={here} />
                  {/* OC-36: the student's own check stands under the criteria it is about: the same place in every panel layout and on a phone. */}
                  <RubricSelfCheck editor={editor} scope={scope} assignmentId={assignmentId} />
                  {/* NF-N-OBRAZ-STUD-WEB: what the teacher published for this work (nothing before the publication). */}
                  <PublishedAssessment key={documentId} documentId={documentId} assignmentId={assignmentId} here={here} /></>} />} /></Suspense>,
              // WEB-NUZ-MENTOR-1 (MK-1): the whole Mentor card above the round's actions in the "Mentor" tab.
              work: ({ editor, assignmentId: id, documentId, submitted }) => <>
                {/* ED-OGL-5 (sample `entry resume`): back to the place the person stopped at. */}
                <ResumeEntry workId={assignmentId} editor={editor} />
                <MentorMount editor={editor} assignmentId={id} documentId={documentId} submitted={submitted}
                  replayHref={replayLink(appHref(base, `/student/radni-prostor/${assignmentId}/reprodukcija`), "mentor")}
                  onOrigin={() => leaveWork(() => router.push(nextPath(base, `/student/radni-prostor/${encodeURIComponent(id)}/podrijetlo-teksta`)))} />
                {/* ED-60 (Daniel, Ductus#2058 c.7185479035): the teacher's direct edits are set here, above the round's actions. */}
                {/* Keep Drive actions in the always available work group, inside the viewport. */}
                <GdocsHost documentId={documentId} />
                <DirectEditSettingHost documentId={documentId} here={here} submitted={submitted} />
                <RevisionActionsHost documentId={documentId} assignmentId={assignmentId} replayHref={studentReplay && replayLink(studentReplay, "mentor")} role="student" today={new Date().toISOString().slice(0, 10)} />
                {/* PODUDARNOST (D-260): only where the server has the check. */}
                <SimilarityLink documentId={documentId}>
                  <a className={reviewStyles.entry} href={appHref(base, `/student/radni-prostor/${encodeURIComponent(id)}/podudarnost`)}>
                    <OglIcon name="FileCheck2" />
                    <span><b>{similarityMessages.title}</b></span>
                    <OglIcon name="ChevronRight" size={15} />
                  </a>
                </SimilarityLink>
                {/* ED-PROTO-JEDNAKO (H1): "Predaja rada" is a block of the work tab, as in the prototype, not a button of the top bar. */}
                <DeclarationHost assignmentId={assignmentId} base={base} readOnly={submitted} />
                <SubmitRow assignmentId={assignmentId} base={base} readOnly={submitted} useBeforeCount={useBeforeCount} useLate={useLate} onNavigate={(href) => leaveWork(() => router.push(href))} />
                {/* WEB-PRILOZI-ISTR: the work's research attachments under "Predaja rada": the card reads its list once seen,
                    and growing below the block never moves it out of view. */}
                <AttachmentsCard assignmentId={assignmentId} readOnly={submitted} onSignedOut={() => goToSignIn(here)} />
                {/* WEB-PRILOG-CRTEZ-VERZIJE: the work's technical drawings with their versions, next to the attachments. */}
                <DrawingsCard assignmentId={assignmentId} readOnly={submitted} onSignedOut={() => goToSignIn(here)} />
              </>,
              // PIL-K-KOMENTARI-EDITOR: the Comments card over the real port, in place of the old CommentPanel.
              comments: ({ editor, documentId, session, submitted, signedOut }) =>
                <CommentsHost feed={feed} notesId={assignmentId} replayHref={`${here}/reprodukcija`} editor={editor} documentId={documentId} session={session} submitted={submitted} signedOut={signedOut} />,
              hints: ({ editor, scope }) => <Suspense fallback={null}><ChapterHints editor={editor} scope={scope} workId={assignmentId} /></Suspense>,
              // The dialog "Prije prve rečenice" shows the assignment's instructions (the Upute view of Pregled holds them too).
              // main (#1426): the published practice rubric goes with them; the rubric card itself is in Upute (ED-CIJELI B24/B42).
              instructions: ({ documentId, session, signedOut }) => <>
                <NoticeInstructions assignmentId={assignmentId} />
                {!signedOut && <PublishedExerciseRubric key={`${documentId}:${session.tag}`}
                  documentId={documentId} here={here} session={session} />}
              </>,
              // ED-09 (NF2-P9): the assignment's rules under the Asistent card.
              assistant: ({ editor: assistEditor, submitted, signedOut, scope }) => <>
                <AssistantHead />
                <AssistantGuidance editor={assistEditor} assignmentId={assignmentId} />
                <AssistantChat assignmentId={assignmentId} scope={scope} readOnly={submitted || signedOut} />
                <AssistantRules assignmentId={assignmentId} base={base} />
              </>,
              // ED-71: "Prikaz › Sadržaj na listu" puts the table of contents on the sheet above the text.
              // ED-79: "Dijelovi rada › Popis kratica" puts the list of abbreviations under it.
              sheetTop: ({ editor, scope, documentId }) => <>
                {/* The prototype's #banner sits on the sheet above the contents: the assistant match notice goes there, not under the page. */}
                <AssistantMatchNoticeHost documentId={documentId} />
                <SheetToc editor={editor as unknown as TocEditor | null} scope={scope} documentId={documentId} />
                <SheetAbbreviations editor={editor as unknown as AbbreviationsEditor | null} scope={scope} documentId={documentId} />
              </>,
              // ED-CIJELI (prototype `#fnlist`, `#bib`): the notes and "Literatura" under the text; the rail card stays.
              sheetBottom: ({ editor }) => <SheetLiterature editor={editor as unknown as LiteratureEditor | null} assignmentId={assignmentId} />,
              // ED-POB-71: "Prikaz › Drugi dio rada", read only; the writing record comes from the main editor alone.
              split: ({ editor, documentId }) => <SplitHost editor={editor} documentId={documentId} />,
            }}
            leftSections={({ documentId }) => ({ ...studentLeftSections(assignmentId, documentId, read.dueAt, workspaceDueAt(read), courseIdOf(assignments, assignmentId) !== null), workTitle: title, chapter: <ChapterPanel workId={assignmentId} />,
              // This is the current student's assignment, never infer an author for an offline frame.
              workAuthor: kept !== null ? null : displayName ?? null,
              workKind: workKindLabel(read.workType),
              footer: <RailFooter range={wordRange} dueAt={read.dueAt} workId={assignmentId} />,
              // STUD-2 (package `.asideTitle`): the session's institution with the work's kind, then the course; no card without the institution.
              faculty: institution ? { title: institution, kind: workKindLabel(read.workType), program: read.course || undefined, href: appHref(base, "/student/moji-radovi"),
                works: (close) => <WorksDialog currentId={assignmentId} onClose={close} newHref={appHref(base, "/student/skica/nova")} enrolHref={appHref(base, "/student/upis-u-kolegij")}
                  hrefOf={(id) => appHref(base, `/student/radni-prostor/${encodeURIComponent(id)}`)} /> } : null,
              chapterMarks: (headingId, words, show) => <ChapterMarks workId={assignmentId} headingId={headingId} words={words} show={show} feed={feed} /> })}
            renderPdf={(version) => <>
              <PdfExport assignmentId={assignmentId} version={version} here={`/student/radni-prostor/${assignmentId}`} />
              <LargeFormatEntry />
            </>}
            sessionControls={({ scope, session, documentId }) => <>
              <EditorSessionControls scope={scope} session={session} assignmentId={assignmentId} documentId={documentId} />
              {/* ED-77, ED-OGL: "Sesija pisanja" has no row in the right panel (the sample has none); "Pronađi alat" asks it,
                  the rail's "Današnji cilj" shows it. Kept on this device under the person's scope. */}
              <QuietWritingSession scope={scope} workId={assignmentId} />
              {/* PL-E09: the place to come back to is kept with every panel closed too. */}
              <StoppingPlaceHost workId={assignmentId} />
              {/* ED-16 (NF2-P14): the one "Povijest i usporedba" dialog, asked by the header, Prikaz, Ctrl+K and the left panel. */}
              <WorkHistoryHost documentId={documentId} assignmentId={assignmentId} replayHref={replayLink(appHref(base, `/student/radni-prostor/${assignmentId}/reprodukcija`), "history")}
                draftAccess={studentReplay && <DraftAccess documentId={documentId} session={session} href={appHref(base, `/student/radni-prostor/${assignmentId}/dnevnik-pristupa`)} />} />
              {/* ED-PREDAJA: "Predaja rada" opens the prototype's dialog (Provjera, Izjava, Potvrda) over step 4's submission. */}
              <SubmitDialogHost assignmentId={assignmentId} title={read.title} workState={read.workState} dueAt={read.dueAt} extendedDueAt={read.extendedDueAt ?? null} />
              {/* OPORAVAK-SLANJA: words only the open sheet holds are named before the student leaves the work. */}
              <LeaveWorkHost assignmentId={assignmentId} />
              <DialogsBHost workId={assignmentId} />
              <ExportDialog title={read.title} assignmentId={assignmentId} />
              <SentenceLengthDialog />
              {/* ED-OGL-3a: Stil odlomka, Redoslijed poglavlja, Podaci o radu and Što vidi mentor? of the palette. */}
              <SampleADialogsHost assignmentId={assignmentId} facts={{ title, author: kept !== null ? null : displayName ?? null, kind: workKindLabel(read.workType) ?? null,
                course: read.course || null, institution: institution ?? null, dueAt: read.dueAt ?? null }} />
              <OglViewsHost workId={assignmentId} />
              <FollowWordImports documentId={documentId} />
              <ImportHost key={`import:${documentId}`} studentId={scope} documentId={documentId} assignmentId={assignmentId} />
              <RulesHost assignmentId={assignmentId} />
              <MarksHost workId={documentId} />
              {/* ED-PRAVOPIS: the spelling check (Prikaz › Pravopis), its underline and its popover. */}
              <SpellingHost key={`spelling:${documentId}`} workId={assignmentId} documentId={documentId} />
              {/* ED-98: the comments lit in the text and, up to 1050 px, the card of a tapped comment. */}
              <CommentCardHost documentId={documentId} session={session} feed={feed} />
              <HintsHost scope={scope} workId={documentId} />
              <ReadAloudHost />
              <ReadAloudDialogHost />
              <TypewriterHost />
              {/* EDI-R16: the "Započnite rad" wizard lives here, outside the closable Napredak section, so its dialog is never hidden. */}
              <StartWorkHost workId={assignmentId} />
            </>} />
          </ChapterReads.Provider></StudentReplayHref.Provider>,
        });
        // Keep the editor key and its journal while the status bar and panels gain their limits.
        showDraft(null);
        const range = await limits;
        if (live && range !== null) showDraft(range);
        return;
      }
      if (read.kind === "ready" && frame.view === "start" && kind === "text" && !spreadsheet) {
        return setShown({ kind: "page", node: <StartWorkWorkspace assignmentId={assignmentId} base={base} title={read.title}
          byline={{ kind: workKindLabel(read.workType), institution, course: read.course, author: kept === null ? displayName : null }}
          header={topBar} headerNote={practiceNote} onOpened={() => setAttempt((n) => n + 1)}
          range={frame.range} profile={institutionSlug ? institutionSlug.toUpperCase() : null} /> });
      }
      const textSubmission = frame.view === "submission" && kind === "text" && !spreadsheet;
      const owner = textSubmission && typeof indexedDB !== "undefined" ? readJournalScope().catch(() => null) : null;
      const submission = frame.view === "submission"
        ? await readSubmittedWork(assignmentId, { baseUrl: window.location.origin, fetchImpl: browserTransport })
        : null;
      if (!live) return;
      if (submission?.kind === "session-expired") {
        forgetFrame(assignmentId, offline);
        return goToSignIn(here);
      }
      const receipt = submission?.kind === "potvrdeno" ? submission.receipt.payload : undefined;
      const submittedAt = receipt?.requestedAt === undefined ? null : momentHr(receipt.requestedAt);
      if (textSubmission) {
        const signed = receipt === undefined ? undefined
          : { submissionId: receipt.submissionId, documentId: receipt.documentId, revision: receipt.revision, at: receipt.requestedAt };
        const after = await readAfterSubmission(assignmentId, {}, signed);
        if (!live) return;
        if (after.kind === "signedOut") return goToSignIn(here);
        if (after.kind === "ready") {
          const localDraft = owner !== null && receipt !== undefined && receipt.documentId === after.work.submitted.documentId
            ? owner.then((who) => who?.kind === "scope"
              ? { scope: who.scope, session: who.session, artifactSha256: receipt.artifactSha256 }
              : null)
            : undefined;
          return showSubmitted(after.work, localDraft);
        }
      }
      setShown({
        kind: "page",
        node: (
          <EditorPage
            course={read.kind === "ready" ? read.course : null}
            title={title}
            topBar={topBar}
            heading={frame.view === "submission"}
            banner={<>{practiceNote}{frame.view === "submission"
              ? <SubmittedBanner assignmentId={assignmentId} base={base} lead={submittedAt === null ? undefined : workText.submittedLead.replace("{at}", submittedAt)} />
              : frame.view === "unavailable" ? null : <OfflineBanner />}</>}
            stand={frame.view === "unavailable" ? <ErrorCard failure={frameFailureOf(assignments, work)} onRetry={() => setAttempt((n) => n + 1)} /> : undefined}
            status={frame.view === "unavailable"
              ? <FrameStatus chip={<SaveState state="ERROR" label={workText.errorStatus} />} />
              : frame.view === "start"
                ? <FrameStatus chip={<SaveState state="LOCAL_DURABLE" label={workText.newWork} />} length={length} withNet />
                : frame.view === "submission" && submittedAt !== null
                  ? <FrameStatus chip={<SaveState state="SYNCED" label={workText.submittedStatus.replace("{at}", submittedAt)} />} note={t.workspace.readOnly} length={length} />
                  : <StatusBar save={null} readOnly={frame.view === "submission"} length={length} />}
            aside={frame.view === "submission" && <>
              {/* What the teacher published comes before everything else. */}
              {receipt?.documentId === undefined ? null : exerciseFeedback(receipt.documentId)}
              {receipt?.documentId === undefined ? null : <PublishedAssessment key={receipt.documentId} documentId={receipt.documentId} assignmentId={assignmentId} here={here} />}
              <ReadOnlyMentor role="student" submitted documentId={receipt?.documentId} submittedAt={receipt?.requestedAt} />
              {receipt?.documentId === undefined ? null : <DirectEditSettingHost documentId={receipt.documentId} here={here} submitted />}
              {receipt?.documentId === undefined ? null : <CommentsHost editor={null} documentId={receipt.documentId} session={null} submitted />}
              {/* WEB-PRILOZI-ISTR: the attachments fixed in the submission, read-only. */}
              <SubmittedAttachments assignmentId={assignmentId} onSignedOut={() => goToSignIn(here)} />
            </>}
          >
            {sheetBody(frame.view, assignmentId, title, () => setAttempt((n) => n + 1), spreadsheet, receipt, kind === "slides")}
          </EditorPage>
        ),
      });
    })();
    return () => {
      live = false;
    };
  }, [assignmentId, base, attempt, institution, institutionSlug, displayName]);
  if (shown.kind === "notFound") notFound();
  const opening = (
    // E-7 `ucitavanje`: the frame with a disabled "Predaja rada" and the card of grey bars.
    <EditorPage course={null} title={null} topBar={<WorkspaceTopBar assignmentId={assignmentId} base={base} title={null} inert />}
      stand={<LoadingCard />} status={<FrameStatus chip={<SaveState state="LOCAL_DURABLE" label={workText.loading} />} />}>
      {null}
    </EditorPage>
  );
  if (shown.kind === "loading") return opening;
  return <Suspense fallback={opening}>{shown.node}</Suspense>;
}

/** V18-22-R02 (V20-11, V20-14): the list of literature in the institution's style, under the sources of the work. */
function BibliographyMount({ documentId, assignmentId, courseId, onClose }: { documentId: string; assignmentId: string; courseId: string | null; onClose: () => void }) {
  const editor = useLocalEditor();
  // ED-OGL-7: drawn inside the "Uskladi literaturu" window of the right panel's Izvori.
  return editor ? <StudentBibliographyHost documentId={documentId} editor={editor} assignmentId={assignmentId} courseId={courseId} inWindow={{ onClose }} /> : null;
}
