"use client";

import { WorkspaceHeader, WorkspaceModes, WorkspaceRoleButton } from "@/components/editor/WorkspaceTopBar";
import { useToolbarGroupOrder } from "../../settings/display/EditorLayout";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

import type { LiveTextDocument } from "@/components/teacher/comment-place";
import type { TextAnchor } from "@/domain/collaboration";
import { useSheetTheme } from "@/components/shell/useSheetTheme";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import type { PanelGroup } from "@/components/editor/layout-prefs/RightPanel";
import { requestPanel } from "@/components/editor/layout-prefs/open-panel";
import { requestRevealSection } from "@/components/editor/layout-prefs/reveal-section";
import { FocusToolButton } from "../../editor/toolbar/FocusToolButton";
import { TeacherReadAloud } from "./TeacherReadAloud";
import DraftPins from "./DraftPins";
import bar from "@/components/editor/WorkspaceTopBar.module.css";
import { appHref } from "@/components/shell/nav";
import { ReviewTextProvider } from "../comments/CommentChange";
import { StudentWorkFrame } from "../../student/work/StudentWorkFrame";
import { useHost } from "../../context";
import { pinReplay } from "../../shared/replay-entry/entry";
import type { RevisionDraft } from "../revision/RevisionSection";
import { WORK_TYPES, type Context } from "../work/review/model";
import { LiveHistoryDialog } from "./VersionsDialog";
import { SearchDialog } from "./StudioRail";
import { elementsById } from "../comments/along-text";
import { toggleFocusMode } from "@/components/editor/layout-prefs/focus-mode";
import { useReviewTypography } from "./ReviewTypography";
import { AppearanceDialog, PlanDialog } from "./ReviewDialogs";
import { PlanContext, usePlanChoices } from "./PlanContext";
import { Icon } from "./StudioIcons";
import type { Facts } from "./model";
import { readerHeadings, type OutlineEntry } from "./outline-model";
import { goToHeading } from "./WorkOutline";
import StudioWorkspace from "./StudioWorkspace";
import { MentorButton, MentorTools, useMentorTools } from "./MentorTools";
import StudioDialog, { type StudioTool } from "./StudioDialog";
import { studioReturn } from "./StudioReplay";
import type { StudioSource } from "./studio-sources";
import type { N11Version } from "../n11/model";
import { ShellView } from "../../editor/shell/ShellView";
import live from "./live.module.css";
import { liveShellMessages as t, workFrameMessages as wf } from "./messages.hr";

const READER_GROUPS: readonly PanelGroup[] = ["comments", "sources", "review", "work"];
const WITHOUT_SOURCES = READER_GROUPS.filter(group => group !== "sources");

/**
 * Drafts use the student's header and paper, with read-only controls and the teacher's own actions.
 * The private tools dialog is independent of the submitted-work review.
 * Nothing here writes to the document or opens a writing session: the student editor stack is not mounted.
 */
export default function LiveShell({ documentId, facts, context, outline, workHref, details, banners, aside, below, status, timeline,
  children, reviewDocument, comments, changes, connection, placed = [], prepareRevision, versions = [], sources, selection = null, onStudioComment }: {
  documentId: string; facts: Facts; context: Context | null; outline: readonly OutlineEntry[];
  workHref: string; details: ReactNode; banners: ReactNode; aside: ReactNode; below: ReactNode; status: ReactNode; timeline: ReactNode;
  children: ReactNode; reviewDocument?: LiveTextDocument | null; comments?: ReactNode; changes?: ReactNode; connection?: ReactNode;
  placed?: readonly PlacedThread[]; prepareRevision?: (draft: RevisionDraft) => void;
  versions?: readonly N11Version[]; sources?: readonly StudioSource[]; selection?: TextAnchor | null;
  onStudioComment?: (id: string, quote: string, body: string, start?: number) => boolean;
}) {
  const { base, institution } = useHost();
  const manuscript = useRef<HTMLDivElement>(null);
  const [student, setStudent] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const planComments = useRef<HTMLDivElement>(null);
  const planFacts = useRef<HTMLDivElement>(null);
  // Opens the comments group and the card with this number (the plan and the numbers in the margin).
  const showThread = (number: number) =>
    planComments.current?.querySelector("[data-studio-comments]")?.dispatchEvent(new CustomEvent("studio-thread", { detail: number }));
  function leavePlan(thread?: number) {
    setPlanOpen(false);
    setStudent(false);
    requestPanel(thread === undefined ? "work" : "comments");
    // The target may be inside the newly mounted phone sheet or hidden by the student preview.
    requestAnimationFrame(() => {
      if (thread !== undefined) {
        showThread(thread);
      } else {
        planFacts.current?.focus({ preventScroll: true });
        planFacts.current?.scrollIntoView?.({ block: "start" });
      }
    });
  }
  // The mentor's private Studio stays with the live draft, as in the reading frame (StudioFrame).
  const [studio, setStudio] = useState<"studio" | "native" | "history" | "search" | "appearance" | null>(null);
  const [replayParagraph, setReplayParagraph] = useState("");
  const paper = useSheetTheme();
  const typography = useReviewTypography();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keep the replay location for the next explicit Studio visit, leaving the draft visible.
    setReplayParagraph(studioReturn(window.location.search, workHref) ?? "");
    setStudio(null);
  }, [workHref]);
  const closeStudio = () => { setReplayParagraph(""); setStudio(null); };
  const reveal = (tool: StudioTool) => {
    closeStudio();
    setStudent(false);
    if (tool === "search" || tool === "appearance") return setStudio(tool);
    if (tool === "timeline") return requestRevealSection("history");
    if (tool === "voice") {
      requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>("[data-teacher-voice]")?.click());
      return;
    }
    requestPanel(tool === "sources" ? "sources" : tool === "mentor" || tool === "tools" ? "review" : "comments");
    requestAnimationFrame(() => {
      const target = root.current?.querySelector<HTMLElement>(`[data-tool="${tool}"]`);
      const fold = tool === "tools" && target?.querySelector("details");
      if (fold) fold.open = true;
      target?.scrollIntoView?.({ block: "start" });
    });
  };
  const openComment = (id: string, quote: string, body: string, start?: number) => {
    if (!onStudioComment?.(id, quote, body, start)) return false;
    closeStudio();
    // The new comment form lives in the comments group: on a phone that group sits in the closed bottom sheet.
    requestPanel("comments");
    return true;
  };
  const { open, plan, included, toggle, omitCreated } = usePlanChoices(placed);
  const title = context?.title ?? t.untitled;
  const kind = context ? WORK_TYPES[context.workType] : null;
  const replay = (
    <a className={live.replay} data-student-replay="work" aria-label={t.replay} title={t.replay}
      href={pinReplay(workHref + "/reprodukcija", undefined)}><Icon name="play" /><span>{t.replay}</span></a>
  );
  const header = (
    <WorkspaceHeader teacherLive title={title} barLabel={t.barLabel} tabsLabel={t.tabsLabel}
      backHref={appHref(base, "/nastavnik/moji-kolegiji")} backLabel={t.back.replace(/^Ductura: /, "")}
      subtitle={[facts.studentName ?? t.noName, kind ?? wf.workKind, context?.course].filter(Boolean).join(", ")}
      tabs={<WorkspaceModes readOnly end={replay} />}
      actions={
        <span className={bar.acts}>
          <span className={`${bar.savedChip} ${live.stamp}`} title={wf.stampLive}><Icon name="pulse" /><span>{wf.stampLive}</span></span>
          <i className={bar.rule} aria-hidden="true" />
          <button type="button" className={`${bar.btn} ${bar.opt}`} aria-label={t.studio} title={t.studio}
            aria-haspopup="dialog" onClick={() => setStudio("studio")}><Icon name="studio" /><span>{t.studio}</span></button>
          <WorkspaceRoleButton target="student" label={t.student} pressed={student}
            title={student ? t.studentOn : t.studentOff} onClick={() => setStudent(!student)} />
          <button type="button" className={`${bar.btn} ${bar.pri}`} aria-haspopup="dialog" onClick={() => setPlanOpen(true)}
            aria-label={plan.length ? `${t.plan} ${plan.length}` : t.plan} title={t.plan}>
            <Icon name="plan" /><span>{t.plan}{plan.length > 0 && <b> {plan.length}</b>}</span>
          </button>
          <span className={bar.endNarrow}>{replay}</span>
        </span>
      } />
  );
  const [scale, setScale] = useState(100);
  const newComment = () => {
    requestPanel("comments");
    // A mobile sheet only mounts its comment form when opened.
    requestAnimationFrame(() => planComments.current?.querySelector<HTMLButtonElement>("[data-new-comment]")?.click());
  };
  const zoom = (
    <div className={live.zoom}>
        <button type="button" data-appearance-element="reader-minus" aria-label="Smanji tekst" disabled={scale <= 80} onClick={() => setScale(scale - 10)}><Icon name="minus" size={16} /></button>
        <button type="button" data-appearance-element="reader-reset" aria-label="Vrati na 100 %" onClick={() => setScale(100)}>{scale} %</button>
        <button type="button" data-appearance-element="reader-plus" aria-label="Povećaj tekst" disabled={scale >= 160} onClick={() => setScale(scale + 10)}><Icon name="plus" size={16} /></button>
      </div>
  );
  const orderTools = useToolbarGroupOrder("mentor");
  const readingGroups = orderTools([
    { id: "history", tool: timeline != null && <button type="button" data-appearance-element="reader-history" aria-label="Povijest rada" title="Povijest rada" aria-haspopup="dialog" onClick={() => setStudio("history")}>
        <Icon name="layers" /><span>Povijest rada</span>
      </button> },
    { id: "scale", tool: <>{zoom}
      <select data-appearance-element="reader-scale" aria-label="Veličina teksta" value={scale} onChange={event => setScale(Number(event.target.value))}>
        {[80, 90, 100, 110, 120, 130, 140, 150, 160].map(value => <option key={value} value={value}>{value} %</option>)}
      </select></> },
    { id: "voice", tool: <TeacherReadAloud key={documentId} manuscript={manuscript} /> },
    { id: "comment", tool: comments != null && <button type="button" data-appearance-element="reader-comment" aria-label="Dodaj komentar" title="Dodaj komentar" onClick={newComment}>
        <Icon name="chats" /><span>Komentar</span>
      </button> },
  ]);
  const readingTools = (
    <div className={live.readingTools} data-student-tools="" role="group" aria-label="Alati za čitanje">
      {readingGroups.map(({ id, tool }) => <Fragment key={id}>{tool}</Fragment>)}
      <span data-toolbar-spacer="" aria-hidden="true" />
      <FocusToolButton />
    </div>
  );
  const openThread = (number: number) => {
    closeStudio();
    requestPanel("comments");
    requestAnimationFrame(() => showThread(number));
  };
  const mentor = useMentorTools(!student, documentId);
  const teacher = {
    newComment: comments != null ? newComment : undefined,
    mentorTab: false,
    comments: <>{changes && <div data-tool="changes">{changes}</div>}<div ref={planComments} data-tool="comments">{comments}</div></>,
    review: <div data-tool="mentor"><MentorButton open={() => mentor.show("menu")} />{aside}</div>,
    work: <div ref={planFacts} data-tool="facts" tabIndex={-1}>{banners}{connection}{details}</div>,
    ...(below != null ? { sources: <div data-tool="sources">{below}</div> } : {}),
  };
  return (
    <ReviewTextProvider documentId={documentId} doc={reviewDocument} edition="live">
      <PlanContext.Provider value={{ included, toggle, omitCreated }}>
        <div ref={root} className={live.live} data-teacher-live="">
        <StudentWorkFrame base={base} title={title} readOnly toolbarIntro="locked" tools={student ? undefined : readingTools}
          byline={{ kind, author: facts.studentName, course: context?.course ?? null }}
          header={<ShellView editable={false} historyAvailable={false}>{header}</ShellView>} headerNote={student ? <p role="status">{t.studentNote}</p> : undefined} status={status}
          leftSections={{ reader: { headings: readerHeadings(outline), jump: (id) => {
            if (manuscript.current) goToHeading(manuscript.current, id);
          } }, faculty: institution ? {
            title: institution, kind: kind ?? undefined, program: context?.course ?? undefined,
            href: appHref(base, "/nastavnik/moji-kolegiji"), destination: "courses",
          } : null, history: timeline }}
          rightSections={student ? { commentsAvailable: false } : teacher}
          rightGroups={student || below != null ? READER_GROUPS : WITHOUT_SOURCES}>
          {/* The numbers stand outside the zoomed text, so their positions are screen pixels. */}
          <div style={{ position: "relative" }}>
            <div ref={manuscript} {...typography.manuscript} style={{ zoom: student ? 1 : scale / 100 }}>{children}</div>
            {!student && comments != null && <DraftPins manuscript={manuscript} placed={placed} onSelect={openThread} />}
          </div>
        </StudentWorkFrame>
        </div>
      </PlanContext.Provider>
      {/* A closed library keeps drafts in memory while preview disables the tools. */}
      <MentorTools key={documentId} {...mentor} documentId={documentId} facts={facts} title={context?.title} manuscript={manuscript} edition="live" />
      <PlanDialog placed={placed} visible={planOpen} close={() => setPlanOpen(false)} manuscript={manuscript}
        chosen={plan} remaining={open.filter(({ thread }) => !included(thread.number))} toggle={toggle}
        follow={leavePlan} facts={() => leavePlan()} submitted={false} prepare={prepareRevision} />
      <StudioWorkspace key={"studio:" + workHref} workHref={workHref} replayParagraph={replayParagraph} documentId={documentId}
        assignmentId={facts.assignmentId} visible={studio === "studio"} wheelEnabled={!student && !selection && !planOpen && studio === null}
        onWheel={() => setStudio("studio")} manuscript={manuscript} title={context?.title} author={facts.studentName ?? undefined} sources={sources} versions={versions}
        selection={selection} outline={outline} paper={paper} onClose={closeStudio} onComment={openComment}
        onTools={() => { setReplayParagraph(""); setStudio("native"); }} />
      {studio === "history" && <LiveHistoryDialog documentId={documentId} assignmentId={facts.assignmentId} workHref={workHref} versions={versions} close={closeStudio}
        sessions={() => reveal("timeline")} />}
      {studio === "search" && manuscript.current && <SearchDialog blocks={elementsById(manuscript.current)}
        outline={outline} close={closeStudio} jump={id => {
          closeStudio();
          requestAnimationFrame(() => { if (manuscript.current) goToHeading(manuscript.current, id); });
        }} />}
      {studio === "appearance" && <AppearanceDialog typography={typography.controls} close={closeStudio} zoom={zoom}
        reading={!!root.current?.querySelector("[data-focus-on]")} toggle={() => { closeStudio(); toggleFocusMode(); }} />}
      {studio === "native" && <StudioDialog voice available={{ timeline: timeline != null, sources: below != null, changes: !!changes }} workHref={workHref} submitted={false} title={context?.title} onClose={closeStudio} onTool={reveal} />}
    </ReviewTextProvider>
  );
}
