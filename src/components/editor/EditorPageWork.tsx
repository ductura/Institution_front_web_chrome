"use client";

/**
 * The editor mounted on `/student/radni-prostor/<assignmentId>` (WEB-14b) for a work already
 * started. First the person's journal scope is read from the session route (WEB-14c,
 * fail closed: without a valid `journalScope` and `sessionTag` nothing is
 * opened). The session mark goes to SessionObserver and the provider, so a
 * sign-out or another sign-in elsewhere stops this sheet. Then the
 * work is opened once through src/client (`openWork`, evidence.open.post over
 * createApi); its documentId names the document in that journal. Then
 * LocalDocument owns the editor, the journal, the Web Lock (one writer per
 * document, A-12) and the EvidenceSession that sends the text and verifies
 * each receipt. The toolbar (WEB-15) and the status bar read that provider.
 * Nothing here sends text by itself.
 */

import { useHelpViewRequest } from "./help/help-request";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { ReadingSlot } from "./WorkspaceTopBar";
import { setReadingView } from "./reading-view";

import { openWork, type OpenOutcome } from "@/client/evidence-ingest";
import { useOnline } from "@/client/online-status";
import type { SessionMark } from "@/client/session-marks";
import loadAlert from "@/components/shell/LoadAlert.module.css";
import SessionObserver from "@/components/shell/SessionObserver";
import { editorHelpHr, messagesHr as t } from "@/lib/i18n/messages.hr";

import EditorPage, { SheetNote } from "./EditorPage";
import { openFailureExit, openFailureText, type OpenFailure } from "./open-failure";
import { readJournalScope, type ScopeRead } from "./EditorPage.scope";
import { browserOfflineDeps, offlineOpen, rememberOpen, type OfflineOpenDeps } from "./offline-open";
import EditorToolbar from "./EditorToolbar";
import type { FootnoteDialogComponent } from "./footnotes/useV3EditorDialogs";
import EditorCommands from "./commands/EditorCommands";
import { LocalDocumentProvider, LocalEditor, useLocalEditor, useLocalPending, useLocalSaveRead, useLocalSavingOnDevice, useLocalSignedOut, useLocalSubmitted } from "./LocalDocument";
import { offlineWaitingText, reconnectShown, reconnectText } from "./save-level";
import { EditorHelpDialogs, useEditorHelp, type EditorHelpView } from "./help/EditorHelp";
import { EditorHelpMenu } from "./help/EditorHelpMenu";
import helpStyles from "./help/EditorHelp.module.css";
import editorLayoutStyles from "./layout/Layout.module.css";
import { EditorNotices } from "./help/EditorNotices";
import { dictationRunning, watchDictationRunning } from "./addons/dictation/running";
import { AssistantComingSoonCard } from "./assistant/coming-soon/AssistantComingSoonCard";
import { EditorSourceProofs } from "./sources/proofs/editor-source-proofs";
import StatusBar from "./StatusBar";
import StatusBarLive from "./StatusBarLive";
import CommentPanel from "./CommentPanel";
import RevisionPanel from "./RevisionPanel";
import { EditorPanelLayout } from "./SidePanels";
import { WorkHead } from "./work-head/WorkHead";
import { SubmissionRehearsal, type SubmissionRehearsalProps } from "./submission-rehearsal/SubmissionRehearsal";
import { BelowBar } from "./layout-prefs/below-bar";
import { SheetChapterAction, type LeftSections } from "./layout-prefs/LeftPanel";
import { WorkPrintExport, type RenderPdf } from "./print-export/docx-download/WorkPrintExport";
import { offerPrintPreview, PRINT_PREVIEW_EVENT } from "./print-export/print-event";
import { TriggerPopover } from "./triggers/TriggerPopover";
import { useSheetEsc } from "./use-sheet-esc";
import { CoverCardMount } from "./pages/cover-card-mount";

/** A host's toolbar for the tools slot; it is mounted inside the document provider. */
export type ToolbarSlot = (ctx: {
  workPartsKey: string; assignmentId: string; documentId: string; footnoteDialog?: FootnoteDialogComponent;
  /** The server-confirmed schema version of the work; footnotes open only for 3. */
  confirmedWorkSchemaVersion?: number;
  underlineAvailable?: boolean;
  trailingTools: ReactNode;
  openHelp: (view: EditorHelpView) => void;
  openCommands: () => void;
}) => ReactNode;

/** What a host section is given: the live editor, the ids of the work and the state of its session. */
export type HostSectionContext = {
  editor: Editor | null; assignmentId: string; documentId: string;
  session: SessionMark; submitted: boolean; signedOut: boolean;
  /** The person's journal scope (WEB-14c): what a card keeps on this device is kept under it. */
  scope: string;
};
/**
 * `comments` is the host's Comments card (PIL-K-KOMENTARI-EDITOR); when the host gives one, the
 * old CommentPanel is not rendered at all.
 */
export type HostSections = {
  review?: (ctx: HostSectionContext) => ReactNode;
  work?: (ctx: HostSectionContext) => ReactNode;
  comments?: (ctx: HostSectionContext) => ReactNode;
  /**
   * The host's Asistent tab (ED-10, NF2-P10: the conversation, then ED-09's "Pravila za ovaj
   * zadatak"); when the host gives one, the "uskoro" card is not rendered.
   */
  assistant?: (ctx: HostSectionContext) => ReactNode;
  /** ED-09 (NF2-P9): the assignment's instructions in "Prvi redak"; none without it. */
  instructions?: (ctx: HostSectionContext) => ReactNode;
  /** ED-77: the row at the foot of the right panel (the writing session); none without it. */
  footer?: (ctx: HostSectionContext) => ReactNode;
  /** ED-71: what the host shows on the sheet above the text (prototype `#toc`, "Sadržaj na listu"). */
  sheetTop?: (ctx: HostSectionContext) => ReactNode;
  /** ED-CIJELI: what the host shows on the sheet under the text (prototype `#fnlist`, `#bib`: the notes and "Literatura"). */
  sheetBottom?: (ctx: HostSectionContext) => ReactNode;
  /** ED-CIJELI D38: the notes of the chapter under the cursor, in the "Uz tekst" layout of the right panel. */
  hints?: (ctx: HostSectionContext) => ReactNode;
  /** ED-POB-71: the second, read-only view of the same work beside the place of writing; none without it. */
  split?: (ctx: HostSectionContext) => ReactNode;
};

export type OpenRead =
  | { readonly kind: "opening" }
  | { readonly kind: "ready"; readonly documentId: string; readonly scope: string; readonly session: SessionMark; readonly schemaVersion?: number; readonly underlineAvailable?: true;
    /** ED-22 (NF2-P26): the server's minute of the last signed save, said while another tab holds the work. */
    readonly lastSignedAt?: string }
  /** ED-01b: the cause of a failed open, said with its one way out. */
  | { readonly kind: "failed"; readonly failure: OpenFailure };

const failed = (failure: OpenFailure): OpenRead => ({ kind: "failed", failure });

/** What the page does with one answer of the open route, under the person's journal scope and session. */
export function openReadOf(outcome: OpenOutcome, scope: string, session: SessionMark): OpenRead {
  switch (outcome.status) {
    case "opened":
      return { kind: "ready", documentId: outcome.work.documentId, scope, session,
        ...(outcome.underlineAvailable ? { underlineAvailable: true as const } : {}),
        ...(outcome.work.schemaVersion === undefined ? {} : { schemaVersion: outcome.work.schemaVersion }),
        ...(outcome.work.lastSignedAt === undefined ? {} : { lastSignedAt: outcome.work.lastSignedAt }) };
    case "unauthenticated":
      return failed("signedOut");
    case "not_found":
      return failed("missing");
    case "not_accepting":
      return failed("closed");
    case "upgrade_required":
      return failed("reload");
    case "unavailable":
      return failed(outcome.offline ? "offline" : "server");
  }
}

export type WorkReaders = {
  readonly readScope: () => Promise<ScopeRead>;
  readonly open: (assignmentId: string) => Promise<OpenOutcome>;
};

const LIVE_READERS: WorkReaders = { readScope: () => readJournalScope(), open: (id) => openWork(id) };

/**
 * The scope first, then the work: no valid scope (WEB-14c) opens nothing, not
 * even the evidence session, and the page shows that the work cannot be opened.
 */
export async function readWork(
  assignmentId: string, readers: WorkReaders = LIVE_READERS, offline: OfflineOpenDeps = browserOfflineDeps(),
): Promise<OpenRead> {
  const scope = await readers.readScope().catch((): ScopeRead => ({ kind: "unavailable" }));
  // A sign-in without a journal scope cannot open a work: the way out is to sign in again (NF2-P1).
  if (scope.kind === "signedOut" || scope.kind === "noScope") return failed("signedOut");
  if (scope.kind === "unavailable") {
    // ED-OFFLINE-OTVORI: no network at all, so the work this person already opened here opens from the journal.
    const kept = scope.offline ? offlineOpen(assignmentId, offline) : null;
    if (kept !== null) return { kind: "ready", documentId: kept.documentId, scope: kept.scope, session: kept.session,
      ...(kept.schemaVersion === undefined ? {} : { schemaVersion: kept.schemaVersion }) };
    return failed(scope.offline ? "offline" : "server");
  }
  const outcome = await readers.open(assignmentId).catch((): OpenOutcome => ({ status: "unavailable" }));
  const read = openReadOf(outcome, scope.scope, scope.session);
  if (read.kind === "ready") rememberOpen(assignmentId, {
    scope: read.scope, documentId: read.documentId, session: read.session,
    ...(read.schemaVersion === undefined ? {} : { schemaVersion: read.schemaVersion }) }, offline.store);
  return read;
}

/**
 * ED-01b: the opening note, or the cause of a failed open in `role="alert"` with
 * its one way out. The frame says the same sentence for the same cause.
 */
function Note({ read, assignmentId, base, onRetry }: {
  read: Exclude<OpenRead, { kind: "ready" }>; assignmentId: string; base: string; onRetry: () => void;
}) {
  if (read.kind === "opening") return <SheetNote>{t.workspace.openLoading}</SheetNote>;
  const exit = openFailureExit(read.failure, { assignmentId, base });
  return (
    <div role="alert" data-open-failure={read.failure}>
      {/* Design alignment 27. 11. 2026. (E5): the cause in the error frame of LoadAlert; the way out stays under it. */}
      <p className={loadAlert.alert}>{openFailureText(read.failure)}</p>
      {exit.kind === "link"
        ? <a className="btn" href={exit.href}>{exit.label}</a>
        : <button type="button" className="btn" onClick={exit.kind === "retry" ? onRetry : () => globalThis.location.reload()}>{exit.label}</button>}
    </div>
  );
}

export default function EditorPageWork({
  assignmentId,
  noticeAcknowledged = false,
  publishHeld = false,
  base = "",
  course,
  title,
  topBar,
  headerNote,
  length,
  sessionControls,
  renderPdf,
  statusExtra,
  statusTrailing,
  statusZoom,
  statusProfile,
  useSupplements,
  triggers,
  literature,
  hostSections,
  leftSections,
  footnoteDialog,
  toolbar,
  startContent,
}: {
  /** STUD-3: the host's text size control; given, the status bar is the student package's (see StatusBar `zoom`). */
  statusZoom?: ReactNode;
  /** STUD-3: the faculty's short name for the package bar's "<profile> Lekta" label. */
  statusProfile?: string | null;
  assignmentId: string;
  /** Only the current assignment's server-confirmed acknowledgment permits publishing. */
  noticeAcknowledged?: boolean;
  /** A host showing a teacher preview in this same editor must pause the publisher. */
  publishHeld?: boolean;
  /** F4-V17-R01: the blocks a work with no stored text starts with (the faculty template's skeleton); null for none. */
  startContent?: (assignmentId: string) => Promise<readonly unknown[] | null>;
  /** The host's base path, for the links of a failed open (ED-01b); "" at the root. */
  base?: string;
  course: string;
  title: string;
  topBar?: ReactNode;
  headerNote?: ReactNode;
  length?: ComponentProps<typeof StatusBar>["length"];
  sessionControls?: (work: Extract<OpenRead, { kind: "ready" }>) => ReactNode;
  /** The host's PDF download in the print preview (WEB-1803). */
  renderPdf?: RenderPdf;
  /** Rendered at the end of the status bar, inside the document provider (host/editor/status). */
  statusExtra?: ReactNode;
  /** S1 (prototype): the host's "Poruka sebi" at the right edge of the status bar; not shown to a submitted work. */
  statusTrailing?: ReactNode;
  /** The rehearsal's extra rows; a hook of the host, constant for the page's life. */
  useSupplements?: () => SubmissionRehearsalProps["supplements"];
  /** The host's "@" and "/" menus with the sources of the work; without it the menus open without sources (WEB-2123). */
  triggers?: (work: { documentId: string }) => ReactNode;
  /** The host's list of the work's sources above the proofs in the sources card (WEB-2123). */
  literature?: (work: { documentId: string }) => ReactNode;
  /** Cards the host adds to the right panel (WEB-2121): the Pregled card and the revision actions. */
  hostSections?: HostSections;
  /** The host's sections of the left panel (WEB-2126). */
  /** The left panel's sections, or a function of the opened work's document (PIL-D7-POVIJEST). */
  leftSections?: LeftSections | ((work: { documentId: string }) => LeftSections);
  /** The host's footnote dialog in place of the copied one (PIL-K-FUSNOTA). */
  footnoteDialog?: NonNullable<ComponentProps<typeof EditorToolbar>>["footnoteDialog"];
  /** The host's toolbar for the tools slot in place of the copied EditorToolbar (PIL-K-TRAKA). */
  toolbar?: ToolbarSlot;
}) {
  const [read, setRead] = useState<OpenRead>({ kind: "opening" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    if (attempt > 0) setRead({ kind: "opening" });
    void readWork(assignmentId)
      .catch((): OpenRead => failed("server"))
      .then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [assignmentId, attempt]);

  if (read.kind !== "ready") {
    return (
      <EditorPage course={course} title={title} topBar={topBar} banner={headerNote} status={<StatusBar save={null} length={length} />}>
        <Note read={read} assignmentId={assignmentId} base={base} onRetry={() => setAttempt((n) => n + 1)} />
      </EditorPage>
    );
  }
  return (
    <>
      <SessionObserver tag={read.session.tag} at={read.session.at} />
      {/* The confirmed schema version is part of the key: another version mounts a new sheet (PIL-K-SHEMA-V3). */}
      <LocalDocumentProvider key={`${read.session.tag}:${read.scope}:${read.documentId}:${read.schemaVersion ?? ""}`} scope={read.scope} documentId={read.documentId} assignmentId={assignmentId} session={read.session} schemaVersion={read.schemaVersion}
        livePublish={noticeAcknowledged} publishHeld={publishHeld}
        startContent={startContent ? () => startContent(assignmentId) : undefined}>
        <WorkSurface course={course} title={title} topBar={topBar} headerNote={headerNote} length={length}
          assignmentId={assignmentId} documentId={read.documentId} scope={read.scope} session={read.session} schemaVersion={read.schemaVersion} underlineAvailable={read.underlineAvailable === true} lastSignedAt={read.lastSignedAt} saveSummary={Boolean(sessionControls)} renderPdf={renderPdf} hostSections={hostSections} leftSections={leftSections} footnoteDialog={footnoteDialog} toolbar={toolbar} triggers={triggers} literature={literature}
          statusExtra={statusExtra} statusTrailing={statusTrailing} statusZoom={statusZoom} statusProfile={statusProfile} useSupplements={useSupplements} />
        {sessionControls?.(read)}
      </LocalDocumentProvider>
    </>
  );
}

const noSupplements = (): SubmissionRehearsalProps["supplements"] => undefined;

function WorkSurface({ course, title, topBar, headerNote, length, assignmentId, documentId, scope, session, schemaVersion, underlineAvailable, lastSignedAt, saveSummary, renderPdf, hostSections, leftSections, footnoteDialog, toolbar, triggers, literature, statusExtra, statusTrailing, statusZoom, statusProfile, useSupplements }: {
  statusZoom?: ReactNode;
  statusProfile?: string | null;
  course: string;
  title: string;
  topBar?: ReactNode;
  headerNote?: ReactNode;
  length?: ComponentProps<typeof StatusBar>["length"];
  assignmentId: string;
  documentId: string;
  scope: string;
  session: SessionMark;
  schemaVersion?: number;
  underlineAvailable: boolean;
  lastSignedAt?: string;
  saveSummary: boolean;
  renderPdf?: RenderPdf;
  statusExtra?: ReactNode;
  /** S1 (prototype): the host's "Poruka sebi" at the right edge of the status bar; not shown to a submitted work. */
  statusTrailing?: ReactNode;
  useSupplements?: () => SubmissionRehearsalProps["supplements"];
  triggers?: (work: { documentId: string }) => ReactNode;
  /** The host's list of the work's sources above the proofs in the sources card (WEB-2123). */
  literature?: (work: { documentId: string }) => ReactNode;
  hostSections?: HostSections;
  /** The left panel's sections, or a function of the opened work's document (PIL-D7-POVIJEST). */
  leftSections?: LeftSections | ((work: { documentId: string }) => LeftSections);
  /** The host's footnote dialog in place of the copied one (PIL-K-FUSNOTA). */
  footnoteDialog?: NonNullable<ComponentProps<typeof EditorToolbar>>["footnoteDialog"];
  /** The host's toolbar for the tools slot in place of the copied EditorToolbar (PIL-K-TRAKA). */
  toolbar?: ToolbarSlot;
}) {
  const editor = useLocalEditor();
  const useRows = useSupplements ?? noSupplements;
  const supplements = useRows();
  const [printOpen, setPrintOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const locked = reading;
  // A temporary ProseMirror veto leaves the provider in charge of the lock, session and submission.
  // Removing the veto never enables a sheet the provider has made read-only.
  useEffect(() => {
    if (!locked || !editor || editor.isDestroyed) return;
    const key = new PluginKey("studentReading");
    editor.commands.blur();
    editor.registerPlugin(new Plugin({ key, props: { editable: () => false } }));
    setReadingView(true);
    return () => { setReadingView(false); if (!editor.isDestroyed) editor.unregisterPlugin(key); };
  }, [editor, locked]);
  // ED-OGL-23: one step per Esc, focus mode before reading, reading before leaving the sheet (sample app.js:212).
  const leaveReading = useCallback(() => setReading(false), []);
  useSheetEsc(editor, reading, leaveReading);
  const signedOut = useLocalSignedOut();
  const submitted = useLocalSubmitted();
  // ED-06: "Izvezi ▾ → Pregled ispisa" opens this page's print preview.
  useEffect(() => {
    if (signedOut) return;
    const asked = (event: Event) => { event.preventDefault(); setPrintOpen(true); };
    document.addEventListener(PRINT_PREVIEW_EVENT, asked);
    const withdraw = offerPrintPreview();
    return () => { withdraw(); document.removeEventListener(PRINT_PREVIEW_EVENT, asked); };
  }, [signedOut]);
  const ctx: HostSectionContext = { editor, assignmentId, documentId, session, submitted, signedOut, scope };
  const { phase, state, receiptVerified, awaitingReply } = useLocalSaveRead();
  const savingLocally = useLocalSavingOnDevice();
  const online = useOnline();
  // DIKTAT-GOVOR-WEB-LOGIKA: while the microphone is on, the notice above the text says so and stops it.
  const stopDictation = useSyncExternalStore(watchDictationRunning, dictationRunning, () => null);
  const pending = useLocalPending(online);
  // A refused commit leaves pending edits on the device even though sending has stopped.
  const canSend = phase === "ready" && state !== null && state !== "CONFLICT" && state !== "RECOVERY_REQUIRED"
    && (state !== "ERROR" || awaitingReply);
  const reconnected = useReconnected(online, pending, pending === 0 || (state === "SYNCED" && receiptVerified)) && canSend;
  const help = useEditorHelp(signedOut ? null : scope, documentId);
  const [view, setView] = useState<EditorHelpView | null>(null);
  // ED-CIJELI B42: the Upute group opens the Pomoc dialog (writing view) through a request.
  useHelpViewRequest(setView);
  const [guideTarget, setGuideTarget] = useState<HTMLDivElement | null>(null);
  // With immediatelyRender: false, TipTap attaches after the first commit.
  // Keep the opening sheet for that commit instead of mounting the panels,
  // toolbar and dialogs twice, first with a missing editor.
  if (!editor && phase === "loading") {
    return (
      <EditorPage course={course} title={title} topBar={topBar} banner={headerNote} status={<StatusBar save={null} length={length} />}>
        <SheetNote>{t.workspace.openLoading}</SheetNote>
      </EditorPage>
    );
  }
  const workPartsKey = `ductura.editor.work-parts:${JSON.stringify([scope, documentId])}`;
  const trailingTools = <>
    <EditorHelpMenu key={signedOut ? "signed-out" : scope} scope={signedOut ? null : scope} editor={editor} onSelect={setView} />
    {!signedOut && <WorkPrintExport documentId={documentId} title={title} course={course} renderPdf={renderPdf} open={printOpen} onOpenChange={setPrintOpen} overlayTarget={guideTarget} />}
  </>;
  return (
    <ReadingSlot.Provider value={editor && !signedOut ? { active: reading, change: setReading } : null}>
    <EditorPanelLayout title={title} aboveTitle={hostSections?.sheetTop?.(ctx)} headerNote={headerNote} focusInTools={Boolean(toolbar)} toolsInHeader={Boolean(toolbar && topBar)} leftSections={typeof leftSections === "function" ? leftSections({ documentId }) : leftSections}
      header={<>
        <a className={editorLayoutStyles.skipEditor} href="#tekst-rada" onClick={(event) => {
          if (!editor || editor.isDestroyed || !editor.isEditable) return;
          event.preventDefault();
          editor.commands.focus();
        }}>Preskoči na tekst rada</a>
        {topBar ?? <p>{course} / {title}</p>}
      </>}
      tools={toolbar ? <EditorCommands>{(commandTrigger, openCommands) => <>
        {reading && <button className={editorLayoutStyles.resume} type="button" onClick={() => setReading(false)}>Zatvori čitanje</button>}
        {/* ED-OGL-15: the tool row stays in the reading view as in the sample; the sheet is vetoed above and the row draws no writing tool. */}
        <div className={helpStyles.toolbar} data-student-tools="">
        {toolbar({ workPartsKey, assignmentId, documentId, footnoteDialog, confirmedWorkSchemaVersion: schemaVersion, underlineAvailable, openHelp: setView, openCommands,
          trailingTools: <>{trailingTools}{commandTrigger}</> })}
        <BelowBar><div ref={setGuideTarget} style={{ display: "contents" }} /></BelowBar>
      </div></>}</EditorCommands> : <EditorCommands><div className={helpStyles.toolbar}>
        <EditorToolbar footnoteDialog={footnoteDialog} workPartsKey={workPartsKey} confirmedWorkSchemaVersion={schemaVersion} />
        {trailingTools}
      </div></EditorCommands>}
      status={<StatusBarLive evidence lastSignedAt={lastSignedAt} length={length} online={saveSummary ? online : undefined} pending={pending} liveWords={Boolean(statusExtra)}
        onRecorded={() => setView("recorded")}
        zoom={statusZoom} profile={statusProfile}
        trailing={submitted || signedOut ? null : statusTrailing}>{statusExtra}</StatusBarLive>}
      rightSections={{ sources: literature ? <EditorSourceProofs assignmentId={assignmentId} documentId={documentId} bibliography={false}>{literature({ documentId })}</EditorSourceProofs> : <EditorSourceProofs assignmentId={assignmentId} documentId={documentId} />,
        comments: hostSections?.comments ? hostSections.comments(ctx) : <CommentPanel documentId={documentId} session={session} />,
        review: hostSections?.review?.(ctx),
        assistant: hostSections?.assistant ? hostSections.assistant(ctx) : <AssistantComingSoonCard />,
        footer: hostSections?.footer?.(ctx), hints: hostSections?.hints?.(ctx) }}
      split={hostSections?.split?.(ctx)}
      renderWork={(closeDrawer) => phase === "loading" ? <SheetNote>{t.workspace.openLoading}</SheetNote> : <>
        <WorkHead assignmentId={assignmentId} title={title} readOnly={submitted || signedOut} />
        {!signedOut && <SubmissionRehearsal editor={editor} assignmentId={assignmentId} documentId={documentId}
          sessionTag={session.tag} session={session} onJumpToDocument={closeDrawer}
          supplements={supplements} onPrintPreview={() => setPrintOpen(true)} />}
        <RevisionPanel documentId={documentId} assignmentId={assignmentId} session={session} />
        {/* F4-PM1-R12B: the cover's data, kept on a v4 work as a coverSet step (contract v4 §9, point 7). */}
        <CoverCardMount editor={editor} schemaVersion={schemaVersion} readOnly={submitted || signedOut} />
        {hostSections?.work?.(ctx)}
      </>}>
      <EditorNotices notices={!online
        ? [{ kind: "offline", savingLocally, waiting: pending ? offlineWaitingText(pending) : null }]
        : [...(reconnected ? [{ kind: "reconnected" as const, sending: reconnectText(pending) }] : []),
          ...(stopDictation ? [{ kind: "dictation" as const, stop: stopDictation }] : [])]} />
      <span id="tekst-rada" tabIndex={-1} />
      <LocalEditor lastSignedAt={lastSignedAt} />
      {hostSections?.sheetBottom?.(ctx)}
      {!submitted && !signedOut && !locked && <SheetChapterAction />}
      {triggers ? triggers({ documentId }) : <TriggerPopover editor={editor} />}
    </EditorPanelLayout>
    {/* Outside the sheet: a window on the app's surface must not take the paper's ink. */}
    <EditorHelpDialogs view={view} onClose={() => setView(null)} help={help} documentId={documentId} assignmentId={assignmentId}
      fresh={phase === "ready" && editor?.isEmpty}
      notice={{ course, title, length: length?.range ?? undefined, instructions: hostSections?.instructions?.(ctx) ?? null }} />
    </ReadingSlot.Provider>
  );
}

/**
 * ED-01c (NF2-P2 b): true from the return of the network, with changes
 * waiting, until nothing waits (`settled`). It never says the server.
 */
function useReconnected(online: boolean, pending: number | null, settled: boolean): boolean {
  const wasOnlineRef = useRef(online);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const next = reconnectShown(shown, wasOnlineRef.current, { online, pending, settled });
    wasOnlineRef.current = online;
    if (next !== shown) setShown(next);
  }, [online, pending, settled, shown]);
  return shown;
}


