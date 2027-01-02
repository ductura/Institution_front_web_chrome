"use client";

import { PageFrame, PageState, reducedMotion, SegmentedControl, LinkArrow } from "@ductura/ui";
// The editor's serif, so the sheet's text is the editor's (Daniel 10. 12.).
import "@ductura/ui/editor-fonts.css";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { editText } from "@/client/replay-record/replay-footnotes";
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { positionScope, useReplayPosition } from "./useReplayPosition";
import type { SessionMark } from "@/client/session-marks";
import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";
import { displayMessages as dm } from "./display.messages.hr";
import { appearanceOpen, openAppearance, useAppearanceOpen, useReplayDisplay } from "./display";
import { changesBetween, numberHighlights } from "./compare-numbers";
import { changeLink } from "./copy-link";
import { shownRecord } from "./shown-record";
import { studioParagraph } from "../../shared/studio-paragraph";
import { lookKinds, lookOfPin, type LookKind } from "./kinds";
import { KindIcon } from "./KindIcon";
import { LinkDialog, RepeatDialog, ScopeDialog, type ScopeChoice } from "./PartDialogs";
import { usePageShape } from "../../editor/page-format/use-page-shape";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { SessionBar, SessionRows, type Loop } from "./SessionBar";
import { MoreDialog, SettingsDialog } from "./Settings";
import { Legend } from "./Legend";
import { Essentials, type CurrentWork } from "./Essentials";
import { Explore } from "./Explore";
import exploreCss from "./Explore.module.css";
import { sessionColors } from "../session-colors";
import { Story } from "./Story";
import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { holdReplay, recordStateText, useReplayRecordState } from "../../shared/record-state/record-state";
import { RecordTools } from "./made/RecordTools";
import { Milestones } from "./made/Milestones";
import { SourceHistory, sessionSources, sourceEvents } from "./made/SourceHistory";
import { SessionPanel } from "./made/SessionPanel";
import { MobileRow } from "./MobileRow";
import { practiceMoments } from "./practice-moments";
import { PracticeDialog } from "./PracticeDialog";
import { EarlierReading } from "./EarlierReading";
import { earlierMessages } from "./earlier.messages.hr";
import { practiceText } from "./practice-text";
import { practiceMessages } from "./practice.messages.hr";
import { paragraphRevision } from "./paragraph-links";
import { ParagraphDialog } from "./ParagraphDialog";
import { transferPlaces } from "./AiTransfers";
import display from "./Display.module.css";
import palettes from "./Palette.module.css";
import { SessionContext } from "./made/SessionContext";
import { RemovedFromWork } from "./made/RemovedFromWork";
import { StepNotes } from "./StepExplanation";
import { useReplay } from "@/components/replay/ReplayView";
import replayStyles from "@/components/replay/ReplayView.module.css";
import {
  annotationLabel, noReplayWords, editOf, deletedOption, deletedParagraphs, describeChange, fill, gapWords, historyRows, nodeText, paragraphEdits, paragraphOption, replayBlocks, describeMove, movedSpan, replayCover,
  replaySources, stepsOf, type ChangePart, type ParagraphEdit,
} from "@/components/replay/replay-view";
import type { DocumentNode, DocumentNodeV3 } from "@/domain/document";
import { ReceiptFacts } from "./ReceiptFacts";
import { ProcessPerspective } from "@/components/summary/ProcessPerspective";
import { madeMessages } from "./made/messages.hr";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { formatDateTimeHr } from "@/lib/i18n/hr";

import { replayStart, sentenceStart } from "./start";
import { completeUntil } from "./event-facts";
import { previousView, seeView, viewTrail, type View, type ViewTrail } from "./view-history";
import type { ReplayTarget } from "../../shared/replay-entry/entry";
import { useReplayEntry } from "./useReplayEntry";
import { usePasteThreshold } from "./usePasteThreshold";
import { useRecordWithheld } from "./useRecordWithheld";
import { chapterPlayback } from "./chapter-tracks";
import { chapterLabel } from "./made/ChapterGrid";
import { chapterDifferences, type ChapterDifference } from "./chapter-differences";
import { comparePages, comparisonBeat } from "../../shared/work-paper/comparison";
import { rowEvidence } from "./made/session-panel";
import { shownLayers } from "./replay-layers";
import { ReplayContents } from "./ReplayContents";
import { StepComparison } from "./StepComparison";
import { CompareControls } from "./CompareControls";
import { compareMessages } from "./compare.messages.hr";
import { alignReading, scrollToBlock, showFirstDifference } from "./reading-alignment";
import { captionOf, captionReview, sentences } from "./captioned";
import { importDisplay } from "./import-pair";
import { chartEvent } from "./chart-event";
import { placeVersions, useDrawingVersions } from "./drawing-versions";
import { drawingVersionsMessages } from "./drawing-versions.messages.hr";
import { DrawingsNow, DrawingVersions } from "./DrawingVersions";
import { cellBreaks, cellChange } from "./CellChange";
import { formulaChange } from "./FormulaChange";
import { reviewAnchors } from "./review-anchors";
import { useCommentMarks } from "./comment-marks";
import { useThreads } from "./made/SessionContext";
import { reachedRevision, stepComments } from "./replay-comments";
import { useReviewEvents } from "./review-events";
import { quickReviewMessages } from "./quick-review/messages.hr";
import { QuickReview, ReviewStatus } from "./QuickReview";
import { useQuickClock } from "./quick-clock";
import { readingBeat, schedule } from "./quick-timing";
import { eventMessages } from "./event.messages.hr";
import { quickEvents } from "./quick-events";
import { SelectionReplay } from "./SelectionReplay";
import { Made } from "./made/Made";
import { currentPortion, fateScopes } from "./fates";
import { lineageOf } from "./text-lineage";
import { placesOf, withoutChange } from "./without";
import { withoutMessages } from "./without.messages.hr";
import { WithoutBar, WithoutChoice } from "./WithoutInsert";
import { Hunt } from "./Hunt";
import { reportsOf } from "./narrowing";
import { chaptersOf, type Portion } from "./portions";
import { kindMessages as km, n09Messages as m, trackMessages as tm } from "./messages.hr";
import type { ReplaySession } from "@/client/replay";

import {
  type PlaybackMode, DEFAULT_SPEED, followingStep, keyAction, playable, precedingStep, sessionAt, sessionDate, sessionMinutes, sessionSpans, sourceTag, stepDelay, stepsIn,
  type SessionSpan, type Speed,
  PARAGRAPH_SELECTOR,
} from "./model";
import { Help } from "./Help";
import { Search } from "./SearchDialog";
import { buildSearchIndex, searchChapters } from "./search";
import { advance, bigPastes, bigPiece, cutAt, historiesOf, markPercent, marksOf, railMarksOf, pasted, playFrom, sessionPieces, sessionShare } from "./video";
import { newParagraphs } from "./new-paragraph";
import { insertedDisplay } from "./inserted-content";
import { originsAt, originsBefore } from "./sheet";
import { ReplayLoading } from "./ReplayBeginning";
import { EmptyReplay } from "./EmptyReplay";
import { Stage, Text } from "./Stage";
import { Deck } from "./Deck";
import { Rail } from "./Rail";
import { Panel } from "./Panel";
import { TopBar, type Exit } from "./TopBar";
import { NO_EVENTS, submissionSteps, useSubmissions, useWorkReading, type SubmissionEvent } from "./submissions";
import { useBookmarks } from "./bookmarks";
import { changeTexts, groupChanges, groupIndexAt, type ChangeGroup } from "./panel-model";
import { PAUSE_PATH, PLAY_PATH } from "./icons";
import panelStyles from "./Panel.module.css";
import { markFacts } from "./summary";
import { changedParagraphs, groupWords, wholeWords } from "./whole-word";
import { panelMessages as pm } from "./panel.messages.hr";
import styles from "./Replay.module.css";
import "./uzor/stil.ograden.css";
import { workPageStyles as page } from "../../shared/work-page/WorkPage";
import stack from "../work/card-stack.module.css";
import { useTaskCrumb } from "../n06/task-context";
import { evidenceOf } from "./evidence";

const t = messagesHr.replay;
const sw = messagesHr.workspace;
/** The letters a mark is shown on in the key: a type specimen, not a word (hidden from assistive technology). */
const LEGEND_SAMPLE = "Abc";
type Player = Extract<ReplayPlayer, { ok: true }>;
const NO_SESSIONS: readonly ReplaySession[] = [];

/** A row closed until its title is clicked (Daniel 10. 12.: the controls and notes under the sessions take no room until asked for). */
function Fold({ id, title, open, children }: { id: string; title: string; open?: boolean; children: ReactNode }) {
  return (
    <section className={styles.fold} aria-labelledby={id}>
      <details open={open === true ? true : undefined}>
        <summary><h2 id={id} className={styles.foldTitle}>{title}</h2></summary>
        <div className={styles.foldBody}>{children}</div>
      </details>
    </section>
  );
}

// Only compensate for layout above a clicked control. Keep the page scrollable.
function restoreHeight(element: HTMLElement, anchorY: number) {
  for (let box = element.parentElement; box; box = box.parentElement) {
    if (box === document.scrollingElement || /auto|scroll/.test(getComputedStyle(box).overflowY)) {
      const delta = element.getBoundingClientRect().top - anchorY;
      if (Math.abs(delta) < 1) break;
      box.scrollTop += delta;
    }
  }
}

/** The paragraph's number within its chapter, as the prototype counts them: from the heading above it, the heading not counted. */
const ordinalIn = (nodes: readonly DocumentNodeV3[] | null, id: string): number | null => {
  let n = 0;
  for (const node of nodes ?? []) {
    if (node.type === "heading") n = 0;
    else n++;
    if (node.id === id) return Math.max(1, n);
  }
  return null;
};

// A caller without a session guard (the submitted version) unmounts the player when the session ends.
const PLAYER_OPEN = () => true;

/**
 * The player over one verified record; `n` is the change shown (from 1; 0 only for a record with gaps and no change).
 * `pasteAbove` is the faculty's threshold of a large paste as the process summary gives it, or null when it was not read.
 */
export function N09Player({ player: record, recordNotice, documentId, openings, sample = false, practiceCurrent, replayCurrent, denyReceipt, currentWork, positionKey = null, positionSession = null, sessions = NO_SESSIONS, target = null, perspective, intro, pasteAbove = null, submitted = null, submissions = NO_EVENTS, format, work = null, exit, views, onBookmark, onTextOnly, onParagraph }: {
  /** Set only by a host supplying invented data. Never infer it from the title or the work ID. */
  sample?: boolean;
  recordNotice?: string | null;
  /** The work read from the server; absent for a sample, which has no recorded transfers to ask about. */
  documentId?: string | undefined;
  /** Supplied only by StudentReplay after the submitted record passes its receipt check. */
  practiceCurrent?: (() => boolean) | undefined;
  currentWork?: CurrentWork | undefined;
  openings?: ReactNode;
  replayCurrent?: (() => boolean) | undefined;
  denyReceipt?: ((record: Player) => void) | undefined;
  positionSession?: SessionMark | null; positionKey?: string | null; player: Player; sessions?: readonly ReplaySession[]; target?: ReplayTarget | null; perspective?: "teacher" | "student"; intro?: string; pasteAbove?: number | null;
  /** The submitted revision the record is pinned to and ends with; null for a work still being written. */
  submitted?: number | null;
  /** The history of the work's submissions, when the page read it. */
  submissions?: readonly SubmissionEvent[];
  /** The work the page names under its own heading; the window says it in its bar. */
  work?: string | null;
  /** The place the replay was opened from: its name, and its address when it is another page. */
  exit?: Exit | undefined;
  /** The other views of this work, as words above the chart. */
  views?: ReactNode;
  /** The export page of the requested revision. Null means the read failed. */
  format?: PageFormat | null | undefined;
  /** REP-4: the keys B and F and Enter on a paragraph ask the page for these; with none given the key does nothing. */
  onBookmark?: () => void; onTextOnly?: () => void; onParagraph?: (blockId: string) => void;}) {
  // From here on every number is a shown change; only the link, the place kept for this tab and what opened the page name the
  // record's own steps.
  const { player, shownOf, stepOf } = useMemo(() => shownRecord(record, sessions), [record, sessions]);
  const continuousRecord = useMemo(() => record.end === "complete" &&
    !record.entries.some(entry => entry.entry === "gap" || entry.change.stepsNotReceived), [record]);
  const allChanges = useMemo(() => player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : [])), [player]);
  const spans = useMemo(() => sessionSpans(sessions, allChanges), [sessions, allChanges]);
  const sent = useMemo(() => {
    const shown = new Map<number, number>();
    for (const [step, version] of submissionSteps(submissions, record, submitted)) shown.set(shownOf(step), Math.max(version, shown.get(shownOf(step)) ?? 0));
    return shown;
  }, [submissions, record, submitted, shownOf]);
  // One initial seek per entry. A subsequent summary read or manual navigation must never rewind playback.
  const [start] = useState(() => {
    if (target?.kind === "sentence") return sentenceStart(target, submitted, player);
    const steps = record.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
    const found = replayStart(target, steps, sessionSpans(sessions, steps));
    return found === null ? null : { ...found, index: shownOf(found.index) };
  });
  const [n, setN] = useState(start?.index ?? player.total);
  const [earlier, setEarlier] = useState<{ record: Player; n: number; role: typeof perspective } | null>(null);
  const earlierButton = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  const [limits, setLimits] = useState<HTMLDivElement | null>(null);
  const [selectedPortion, setPortion] = useState<Portion | null>(start && "portion" in start ? start.portion : null);
  const [preview, setQuick] = useState<number | "captions">(0);
  const [quickSpeed, setQuickSpeed] = useState<Speed>(1);
  // REPRODUKCIJA-IZGLED-2: a part that plays over until told otherwise. It belongs to the whole work, so any narrowing ends it.
  const [loop, setLoop] = useState<Loop | null>(null);
  const setScoped = (id: string | null) => { setQuick(0); setPortion(null); setLoop(null); setParagraphScope(id); };
  const [scoped, setParagraphScope] = useState<string | null>(start?.paragraph ?? null);
  const [playing, setPlaying] = useState(false);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const [mode, setMode] = useState<PlaybackMode>("smart");
  const [speed, setSpeed] = useState<Speed>(DEFAULT_SPEED);
  const [pauseAtMarks, setPauseAtMarks] = useState(false);
  const [pauseBetweenSessions, setPauseBetweenSessions] = useState(false);
  // The number of the one session that plays alone, from its own row, or null. The slider and the bar are always the whole
  // work's (Daniel 10. 12.): a session alone only bounds where playback runs, it never narrows the slider.
  const [only, setOnly] = useState<number | null>(null);
  // ED-REPRODUKCIJA-RED (Daniel 11. 12.): the sheet and the bar live in a window over the whole screen, opened by a button
  // on the page; the page itself keeps the sessions, one at a time.
  const [popOpen, setPopOpen] = useState(start !== null);
  const [panel, setPanel] = useState({ current: 0, place: 0 });
  // Opened straight from another page the window leads back there; opened again from this page, back to this page.
  const [entered, setEntered] = useState(start !== null);
  const leaveTo = exit?.href;
  const leave = exit === undefined || leaveTo === undefined || entered ? exit : { label: m.backToReplay };
  const savedStep = useReplayPosition(positionKey, record.total, popOpen && !preview, n === player.total ? record.total : stepOf(n), positionSession);
  const saved = savedStep === null ? null : shownOf(savedStep);
  const openRef = useRef<HTMLButtonElement>(null);
  const jumpOrigin = useRef<{ button: HTMLElement; anchorY: number } | null>(null);
  const fromRef = useRef<HTMLElement | null>(null);
  // What a move made on the page with the window closed is said as; the open window says its own moves.
  const [said, setSaid] = useState("");
  // REPRODUKCIJA-IZGLED-2: the kinds the list and the track are narrowed to, the track of one session, the rows of the sessions.
  const [filter, setFilter] = useState<ReadonlySet<LookKind>>(() => new Set());
  const toggleKind = (kind: LookKind) => setFilter((on) => { const next = new Set(on); if (!next.delete(kind)) next.add(kind); return next; });
  const [alone, setAlone] = useState(false);
  const [lanesOpen, setLanesOpen] = useState(false);
  const [linkHref, setLinkHref] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const appearance = useAppearanceOpen();
  useEffect(() => {
    if (note === "") return;
    const timer = setTimeout(() => setNote(""), 4000);
    return () => clearTimeout(timer);
  }, [note]);
  // One dialog at a time; each gives the focus back to what opened it.
  const [dialog, setDialog] = useState<"search" | "help" | "settings" | "more" | "legend" | "scope" | "repeat" | "practice" | null>(null);
  useEffect(() => {
    if (!popOpen) return;
    setSaid("");
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, [popOpen]);

  // REP-3: the panel's own state: bookmarks, the "before" view of one change, and where a replayed change stops.
  const bookmarks = useBookmarks();
  const [peekAt, setPeekAt] = useState<number | null>(null);
  const [repeatEnd, setRepeatEnd] = useState<number | null>(null);
  const finalDocument = useMemo(() => player.documentAt(player.total), [player]);
  const finalBlocks = useMemo(() => replayBlocks(finalDocument), [finalDocument]);
  const finalNodes = finalBlocks ?? [];
  const currentDocument = useMemo(() => n === player.total ? finalDocument : player.documentAt(n), [player, n, finalDocument]);
  const nodes = useMemo(() => currentDocument === finalDocument ? finalBlocks : replayBlocks(currentDocument), [currentDocument, finalDocument, finalBlocks]);
  const priorDocument = useMemo(() => n > 0 ? player.documentBefore(n) : null, [player, n]);
  const priorNodes = useMemo(() => priorDocument === null ? null : replayBlocks(priorDocument), [priorDocument]);
  const change = allChanges[n - 1] ?? null;
  const gaps = useMemo(() => player.entries.flatMap((e) => (e.entry === "gap" ? [e] : [])), [player]);
  // The checked boundary belongs to this snapshot, in the same numbering as the slider. Session minutes cannot establish freshness.
  const checked = player.total === 0 ? null : player.end === "stopped" ? m.checkedUntilBreak(player.total)
    : gaps.length > 0 ? m.checkedWithGaps(player.total) : m.checkedThrough(player.total);
  const deleted = useMemo(() => deletedParagraphs(
    allChanges, new Set(finalNodes.map((node) => node.id)),
  ), [allChanges, finalNodes]);
  const chapters = useMemo(() => chaptersOf(finalNodes), [finalNodes]);
  const finishedWork = useMemo(() => ({ nodes: finalNodes, sources: replaySources(finalDocument) }), [finalNodes, finalDocument]);
  const onlySpan = useMemo(() => spans.find((s) => s.number === only) ?? null, [spans, only]);
  const wholeSteps = useMemo(() => playable(stepsOf(player.total, null)), [player]);
  // ED-REPRODUKCIJA-VIDEO: the paragraph histories are read once; the marks are the pastes and the larger deletions.
  const histories = useMemo(() => historiesOf(allChanges, player.paragraphHistory), [allChanges, player]);
  // Check a retained or restored choice against the current record, even when its length has not changed.
  const needFates = dialog === "scope" || selectedPortion?.value.startsWith("f:") === true;
  const fates = useMemo(() => needFates ? fateScopes(histories, player.total, record) : [], [needFates, histories, player, record]);
  const portion = useMemo(() => currentPortion(selectedPortion, fates), [selectedPortion, fates]);
  useEffect(() => { if (selectedPortion && !portion) setPortion(null); }, [selectedPortion, portion]);
  const steps = useMemo(
    () => portion?.steps ?? (scoped === null ? wholeSteps : playable(stepsOf(player.total, player.paragraphHistory(scoped)))),
    [portion, player, scoped, wholeSteps],
  );
  const playSteps = useMemo(() => stepsIn(steps, onlySpan, gaps), [steps, onlySpan, gaps]);
  // A session played alone waits one step before its first change. For a later session that step is the last change of
  // the session before it: the sheet is then shown as that session found it, with no change marked on it and none said,
  // so a change of the session before is never shown as the session's own.
  const held = portion?.baseline === n || (onlySpan !== null && n === onlySpan.first - 1);
  // The cards name that session already, not the one before it.
  const hereSession = held ? onlySpan : sessionAt(spans, n);
  const place = Math.max(0, steps.reduce((p, s, i) => (s <= n ? i : p), 0));

  const marks = useMemo(() => marksOf(histories), [histories]);
  // One reading of the kinds for the list, the track, the phone's row and the paper, so they can never differ.
  const texts = useMemo(() => changeTexts(histories), [histories]);
  const displayTexts = useMemo(() => insertedDisplay(player, allChanges, importDisplay(player, allChanges, texts)), [player, allChanges, texts]);
  const [trackFocused, setTrackFocused] = useState(false);
  const paragraphs = useMemo(() => newParagraphs(allChanges, texts, player), [allChanges, texts, player]);
  const groups = useMemo(() => groupChanges(allChanges, displayTexts, spans, paragraphs, sent), [allChanges, displayTexts, spans, paragraphs, sent]);
  const paragraphTexts = useMemo(() => changedParagraphs(histories), [histories]);
  const kinds = useMemo(() => lookKinds(allChanges, displayTexts, paragraphs), [allChanges, displayTexts, paragraphs]);
  const drawings = useDrawingVersions(sample ? undefined : documentId, replayCurrent);
  const [drawingsOpen, setDrawingsOpen] = useState(false);
  const placedDrawings = useMemo(() => drawings.read?.kind === "ready" ? placeVersions(drawings.read.versions, record, shownOf) : [],
    [drawings.read, record, shownOf]);
  const sourceLog = useMemo(() => sourceEvents(record, shownOf), [record, shownOf]);
  const [expanded, setExpanded] = useState(start?.paragraph != null);
  const marksShown = useCommentMarks();
  const threads = useThreads();
  // The change overview lists where comments stand, so opening it reads them as well.
  const placed = useReviewEvents(preview !== 0 || expanded, currentWork, record, submitted, shownOf);
  const titled = useMemo(() => preview ? captionReview(allChanges, sourceLog, sent, gaps, player.end === "stopped", placed) : null,
    [preview, allChanges, sourceLog, sent, gaps, player.end, placed]);
  const quick = preview === "captions" ? titled ?? 0 : preview;
  const sourceCounts = useMemo(() => sessionSources(sourceLog, spans), [sourceLog, spans]);
  const blocksBefore = useCallback((index: number) => replayBlocks(player.documentBefore(index)), [player]);
  const blocksAt = useCallback((index: number) => replayBlocks(player.documentAt(index)), [player]);
  const chapterSteps = useMemo(() => chapterPlayback({ nodes: finalNodes, changes: allChanges, histories, blocksBefore, blocksAt, kinds, spans }, chapters),
    [finalNodes, allChanges, histories, blocksBefore, blocksAt, kinds, spans, chapters]);
  const chapterOf = useMemo(() => {
    if (chapters.length === 0) return undefined;
    // The chapters come in the order of the document, so the last one that holds a paragraph is the nearest heading above it.
    const names = new Map<string, string>(finalNodes.map((node) => [node.id, km.beforeChapters]));
    for (const chapter of chapters) for (const id of chapter.ids) names.set(id, chapter.label);
    return (id: string) => names.get(id) ?? null;
  }, [chapters, finalNodes]);
  // Pause and jump on the same marks the reader sees (including replacements and the submitted versions).
  const markList = useMemo(() => {
    const visible = new Set(steps);
    const all = new Set([...railMarksOf(histories, allChanges).map((mark) => mark.index), ...sent.keys()]);
    return [...all].filter((index) => visible.has(index)).sort((a, b) => a - b);
  }, [histories, allChanges, steps, sent]);
  const markAt = useMemo(() => new Set(markList), [markList]);
  const laneWords = useMemo(() => new Map(spans.map((s) => [s.number, sessionPieces(histories, gaps, s.first, s.last)] as const)), [spans, histories, gaps]);
  // Daniel 10. 12.: a large paste is set apart in the sessions' words; only its size, no word on it. "Large" is the
  // summary's own line (more characters at once than the faculty's threshold); with no threshold read nothing is set apart.
  const bigPaste = useMemo(() => bigPastes(marks, pasteAbove), [marks, pasteAbove]);

  // Each session reveals only its recorded changes through the current step.
  const lanePlaying = useRef(false);
  useLayoutEffect(() => { lanePlaying.current = playing && !popOpen; }, [playing, popOpen]);
  const lanesRef = useRef<HTMLOListElement>(null);
  const markEdges = (line: HTMLElement) => {
    const tail = line.querySelector<HTMLElement>("[data-tail]")?.offsetWidth ?? 0;
    const atEnd = line.scrollLeft >= line.scrollWidth - line.clientWidth - tail - 1;
    line.dataset.edge = line.scrollLeft < 1 ? atEnd ? "none" : "start" : atEnd ? "end" : "middle";
  };
  const glide = useRef<{ frame: number; cancel?: () => void }>({ frame: 0 });
  const lineScrolled = (line: HTMLElement) => {
    markEdges(line);
    if (Math.abs(line.scrollLeft - Number(line.dataset.aim ?? line.scrollLeft)) > 2) glide.current.cancel?.();
  };
  // Recalculate the line after rotation or resizing.
  // The end of a drag under way, so a drag the browser cancels or the page leaves still lets go of the window.
  const dragStop = useRef<(() => void) | null>(null);
  const [cursor, setCursor] = useState<{ index: number } | null>(null);
  const [positioned, setPositioned] = useState(start !== null);
  const revealStep = (index: number) => {
    setPositioned(true);
    if (expanded && index > 0) setCursor({ index });
  };
  const [exploreAt, setExploreAt] = useState(n);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const anchorDocument = !sample && expanded && currentWork?.target.role === perspective ? currentWork?.target.documentId : undefined;
  const anchors = useMemo(() => anchorDocument
    ? reviewAnchors(record, anchorDocument, submissions, placed.discussed, shownOf) : [],
  [anchorDocument, record, submissions, placed.discussed, shownOf]);
  const reviewList = useMemo(() => submitted === null && anchorDocument && perspective && placed.discussed.length
    ? { role: perspective, revisions: placed.discussed, total: player.total, kinds, sources: sourceLog } : undefined,
  [submitted, anchorDocument, perspective, placed.discussed, player.total, kinds, sourceLog]);
  const [laneWidth, setLaneWidth] = useState(0);
  useEffect(() => {
    const resized = () => setLaneWidth(window.innerWidth);
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  }, []);
  useEffect(() => () => { dragStop.current?.(); }, []);
  const layers = useMemo(() => expanded && replayCurrent && replayCurrent()
    ? shownLayers(record, shownOf, player.total) : undefined, [expanded, replayCurrent, record, shownOf, player.total]);

  // Follow the actual end of the written prefix. Short lines start at the left
  // margin, then the paper travels left under the caret as the record grows.
  useLayoutEffect(() => {
    // The player's window covers the whole screen, so the lines behind it are brought up to date when it closes; measuring
    // them under it would cost a jump a restyle of the whole player.
    if (popOpen) return;
    const line = lanesRef.current?.querySelector<HTMLElement>("[data-lane]");
    const head = line?.querySelector<HTMLElement>("[data-here]");
    const written = line?.querySelector<HTMLElement>("[data-written]");
    if (!line || !head || !written) return;
    const g = glide.current;
    const bounds = line.getBoundingClientRect();
    const scale = line.clientWidth && bounds.width ? bounds.width / line.clientWidth : 1;
    const padding = Number.parseFloat(getComputedStyle(line).paddingLeft) || 0;
    const width = Math.max(0, (head.getBoundingClientRect().left - bounds.left) / scale + line.scrollLeft - padding);
    const previous = Number(line.dataset.width ?? 0);
    const sequential = Number(line.dataset.step) === n - 1;
    line.dataset.width = String(width);
    line.dataset.step = String(n);
    const limit = Math.max(0, line.clientWidth - padding * 2) * 0.58;
    const show = (x: number) => {
      const remaining = Math.max(0, width - x);
      written.style.clipPath = remaining > 0 ? `inset(-8px ${remaining}px -8px 0)` : "";
      head.style.transform = remaining > 0 ? `translateX(-${remaining}px)` : "";
      const left = Math.max(0, Math.min(x - limit, line.scrollWidth - line.clientWidth));
      line.dataset.aim = String(left);
      line.scrollLeft = left;
      line.closest("li")?.style.setProperty("--rp-needle", (padding + x - line.scrollLeft) + "px");
      markEdges(line);
    };
    const stop = () => {
      if (g.frame) cancelAnimationFrame(g.frame);
      g.frame = 0;
      written.style.clipPath = "";
      head.style.transform = "";
    };
    g.cancel = stop;
    const smooth = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === false && !reducedMotion()
      && typeof requestAnimationFrame === "function";
    const animate = smooth && lanePlaying.current && sequential && width > previous &&
      !written.querySelector("mark[data-new],del[data-new]") && width - previous < Math.max(700, line.clientWidth);
    const started = performance.now();
    const draw = (time: number) => {
      if (!line.isConnected) return;
      const progress = animate ? Math.min(1, Math.max(0, time - started) / 295) : 1;
      show(previous + (width - previous) * progress);
      g.frame = progress < 1 ? requestAnimationFrame(draw) : 0;
    };
    show(animate ? previous : width);
    if (smooth && (animate || !line.clientWidth)) g.frame = requestAnimationFrame(draw);
    return () => { stop(); g.cancel = undefined; };
  }, [n, laneWords, laneWidth, expanded, detailsOpen, held, popOpen, earlier]);
  // Dragging a line slides it by hand; the next step of the replay brings the change shown back into view.
  const dragLine = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const line = e.currentTarget;
    const x = e.clientX;
    const left = line.scrollLeft;
    glide.current.cancel?.();
    const move = (ev: PointerEvent) => { line.scrollLeft = left - (ev.clientX - x); };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      line.classList.remove(styles.laneDragging ?? "");
      if (dragStop.current === stop) dragStop.current = null;
    };
    dragStop.current?.();
    dragStop.current = stop;
    line.classList.add(styles.laneDragging ?? "");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };
  // "Prije" and "Ponovi" follow only the changes before this one; a resume checkpoint cannot inherit earlier paste marks.
  const peeking = peekAt === n && priorNodes !== null;
  const pasteHistories = useMemo(() => new Map([...histories].filter(([, entries]) =>
    entries.some(e => e.entry === "change" && pasted(e.source)))), [histories]);
  const origins = useMemo(() => {
    const shown = peeking ? priorNodes : nodes;
    return new Map((shown ?? []).flatMap(node => {
      const history = pasteHistories.get(node.id);
      if (!history) return [];
      return [[node.id, (peeking ? originsBefore : originsAt)(history, n, nodeText(node))] as const];
    }));
  }, [peeking, priorNodes, nodes, pasteHistories, n]);

  const touchedHistories = useMemo(() => (change?.blockIds ?? []).map((id) => ({ id, history: histories.get(id) ?? player.paragraphHistory(id) })), [histories, player, change]);
  const [compare, setCompare] = useState(false);
  // R-185: the views left behind while this window is open. The quick review and the comparison are not views of their own.
  const trail = useRef<ViewTrail | null>(null);
  const [canReturn, setCanReturn] = useState(false);
  useEffect(() => {
    if (!popOpen) { trail.current = null; setCanReturn(false); return; }
    if (preview || compare) return;
    const view: View = { n, scoped, portion, filter, only };
    trail.current = trail.current === null ? viewTrail(view) : seeView(trail.current, view, steps, playing, Date.now());
    setCanReturn(trail.current.past.length > 0);
  }, [popOpen, preview, compare, n, scoped, portion, filter, only, steps, playing]);
  const returnToPrevious = () => {
    const back = trail.current && previousView(trail.current);
    if (!back) return;
    trail.current = back.trail;
    const view = back.view as View & { filter: ReadonlySet<LookKind> };
    seek(view.n);
    setParagraphScope(view.scoped);
    setPortion(view.portion);
    setFilter(view.filter);
    setOnly(view.only);
    setLoop(null);
    setCanReturn(back.trail.past.length > 0);
  };
  const [pinned, setPinned] = useState<{
    label: string; document: typeof priorDocument; blocks: typeof priorNodes; at: number; session: number | null;
  } | null>(null);
  const [chapterKey, setChapterKey] = useState("");
  const [onlyChanged, setOnlyChanged] = useState(false);
  // Where a jump to a chapter left the later sheet; the earlier one stays put until the reader scrolls on.
  const jumped = useRef<number | null>(null);
  const toDifference = useRef(false);
  // Choosing the second session moves the replay; the comparison gives the place back when it ends.
  const placeBefore = useRef<{ n: number; scoped: typeof scoped; only: typeof only; reveal: number } | null>(null);
  const [comparisonSpeed, setComparisonSpeed] = useState<Speed>(1);
  // As in the prototype, the left page is the last submitted version before this change, or the start when none went before it.
  const lastSent = useMemo((): [number, number] | null => {
    let best: [number, number] | null = null;
    for (const [index, version] of sent) if (index < n && (best === null || index > best[0])) best = [index, version];
    return best;
  }, [sent, n]);
  const sentDocument = useMemo(() => player.documentAt(lastSent === null ? 0 : lastSent[0]), [player, lastSent]);
  const sentNodes = useMemo(() => replayBlocks(sentDocument), [sentDocument]);
  const referenceNodes = pinned !== null ? pinned.blocks : held || n === 0 ? nodes : sentNodes;
  const comparedNodes = peeking ? priorNodes : nodes;
  const comments = useMemo(() => stepComments(threads instanceof Map ? [...threads.values()].flat() : [], nodes ?? [],
    n < 1 ? 0 : reachedRevision(record.entries, stepOf(n))), [threads, nodes, n, record, stepOf]);
  // The step each page of the comparison stands at; the numbers in the text come from the changes between the two.
  const referenceAt = pinned?.at ?? (held || n === 0 ? n : lastSent === null ? 0 : lastSent[0]);
  const comparedAt = peeking ? n - 1 : n;
  // A checkpoint is after the gap but before change n. It is not the end of the preceding session.
  const atCheckpoint = peeking && gaps.some(g => g.gap === "resumed" && g.beforeIndex === n);
  const gapBoundary = atCheckpoint ? n : comparedAt;
  const crosses = (before: number) => before > Math.min(referenceAt, gapBoundary) && before <= Math.max(referenceAt, gapBoundary);
  const comparisonGap = compare && gaps.some(g => crosses(g.beforeIndex));
  // A report marks a boundary before a change, even on an intact chain. Keep it separate from a gap.
  const comparisonReports = useMemo(() => compare ? allChanges.filter(c => c.stepsNotReceived) : [], [compare, allChanges]);
  const reported = comparisonReports.some(c => crosses(c.index));
  const differences = useMemo(() => {
    if (!compare || !referenceNodes || !comparedNodes) return null;
    const pages = comparePages(referenceNodes, comparedNodes);
    if (comparisonGap) return pages;
    const before = new Map<string, string>(referenceNodes.map((node) => [node.id, nodeText(node)]));
    const after = new Map<string, string>(comparedNodes.map((node) => [node.id, nodeText(node)]));
    const shownAs = (index: number) => groups[groupIndexAt(groups, index)]?.first ?? index;
    const toneOf = (index: number) => kinds.get(index);
    for (const id of new Set([...pages.left.keys(), ...pages.right.keys()])) {
      const by = changesBetween(histories.get(id) ?? [], referenceAt, comparedAt, before.get(id) ?? "", after.get(id) ?? "");
      if (by === null) continue;
      const left = pages.left.get(id);
      const right = pages.right.get(id);
      if (left) pages.left.set(id, numberHighlights(left, by.removedBy, shownAs, toneOf));
      if (right) pages.right.set(id, numberHighlights(right, by.insertedBy, shownAs, toneOf));
    }
    return pages;
  }, [compare, comparisonGap, referenceNodes, comparedNodes, histories, groups, kinds, referenceAt, comparedAt]);
  const comparedChapters = useMemo(() => differences && referenceNodes && comparedNodes
    ? chapterDifferences(referenceNodes, comparedNodes, differences) : [], [differences, referenceNodes, comparedNodes]);
  const coverChanged = useMemo(() => compare && referenceNodes !== null && comparedNodes !== null
    && JSON.stringify(replayCover(referenceNodes)) !== JSON.stringify(replayCover(comparedNodes)), [compare, referenceNodes, comparedNodes]);
  const chosenChapter = comparedChapters.find((c) => c.key === chapterKey) ?? null;
  const omitted = useMemo(() => onlyChanged && comparedChapters.some((c) => c.changed)
    ? new Set(comparedChapters.flatMap((c) => c.changed ? [] : [...c.before, ...c.after].map((node) => node.id))) : undefined, [onlyChanged, comparedChapters]);
  const comparedSession = atCheckpoint ? null : spans.find((s) => s.last === comparedAt)?.number ?? null;
  const readingAligned = pinned?.session != null || chosenChapter !== null || omitted !== undefined;
  const next = followingStep(steps, n);
  // Where playback goes on to: inside the session that plays alone, or through the whole work.
  const playNext = followingStep(playSteps, n);
  // Stop on arrival at a gap, never on departure. Several gaps can share the same checked change.
  const playbackStops = useMemo(() => {
    const stops = new Set(gaps.map(g => g.beforeIndex));
    if (!portion && pauseBetweenSessions && popOpen && scoped === null && !onlySpan && repeatEnd === null && loop === null) {
      for (const span of spans.slice(0, -1)) stops.add(span.last);
    }
    return stops;
  }, [gaps, portion, pauseBetweenSessions, popOpen, scoped, onlySpan, repeatEnd, loop, spans]);
  // Jumping straight to a checked change must obey the same gap pause as the clock.
  // A held baseline only shows the sheet before the chosen range. Play from a pause never jumps.
  const startAt = useCallback((at: number, baseline = false) => {
    setN(at);
    setPlaying(baseline || !gaps.some(g => g.beforeIndex === at));
  }, [gaps]);
  // Where a part starts over: before its first change, or on it when the record resumes there from another checked state.
  const loopStart = loop === null ? 0 : gaps.some((g) => g.gap === "resumed" && g.beforeIndex === loop.from) ? loop.from : loop.from - 1;
  const boundaries = useMemo(() => {
    const indices = new Set(playbackStops);
    if (pauseAtMarks || mode !== "steady") for (const index of markAt) indices.add(index);
    return indices;
  }, [pauseAtMarks, mode, markAt, playbackStops]);
  const review = useMemo(() => {
    if (!quick) return null;
    const required = new Set(playbackStops);
    if (pauseAtMarks) markAt.forEach(index => required.add(index));
    return schedule(player.total, quick, quickEvents(allChanges, histories), spans.map(s => s.last), required, titled);
  }, [quick, titled, playbackStops, pauseAtMarks, markAt, player.total, allChanges, histories, spans]);
  const clock = useQuickClock(review, n, quickSpeed, playing, pauseAtMarks ? markAt : null, playbackStops,
    setN, setPlaying, setStoppedAt);
  useEffect(() => {
    if (!playing || review) return;
    // The part is read to its end, rests for a moment and starts over.
    if (loop !== null && n >= loop.to) {
      if (loopStart >= loop.to) { setPlaying(false); return; }
      const again = setTimeout(() => startAt(loopStart, loopStart < loop.from), 900);
      return () => clearTimeout(again);
    }
    // A session that ran out lets go of its bound, so "Nastavi" and the large button play on through the whole work.
    if (playNext === null) { setPlaying(false); setOnly(null); return; }
    // Batch changes faster than a frame, stopping at the first required mark or repeat boundary. A tick moves on from the step at or
    // before the change shown (playFrom), so the first step is not skipped, and advance never moves past a mark.
    const size = compare || (popOpen && mode === "smart") ? touchedHistories.reduce((size, { history }) => {
      const row = history.find(e => e.entry === "change" && e.index === n);
      return row?.entry === "change" ? Math.max(size, row.inserted.length, row.removed.length) : size;
    }, 0) : 0;
    const beat = compare ? comparisonBeat(size) / comparisonSpeed : stepDelay(speed);
    const delay = popOpen ? beat / (mode === "brief" ? 6 : 1) : 320;
    // Before the first step of what plays (the empty sheet, or the work as the session found it) the replay holds a beat.
    const hold = playFrom(playSteps, n) < 0;
    const frame = Math.max(16, delay);
    // A reader who explicitly paused at this mark already had time to read it.
    const emphasis = popOpen && !compare && mode === "smart" && !(pauseAtMarks && markAt.has(n))
      ? readingBeat(size, !!(change?.studio === "insert" || change?.suggestion || change?.restore), speed) : 0;
    const tick = hold ? (popOpen ? 900 : 200) : Math.max(frame, emphasis,
      mode === "smart" && !pauseAtMarks && markAt.has(n) ? 420 : 0);
    const timer = setTimeout(() => {
      const reached = playSteps[advance(playSteps, playFrom(playSteps, n), hold ? 1 : Math.round(frame / delay), boundaries)]!;
      const candidate = loop === null ? reached : Math.min(reached, loop.to);
      const to = repeatEnd !== null && repeatEnd >= n ? Math.min(candidate, repeatEnd) : candidate;
      setN(to);
      if (repeatEnd !== null && to >= repeatEnd) { setPlaying(false); setRepeatEnd(null); return; }
      if (popOpen && pauseAtMarks && markAt.has(to)) { setPlaying(false); setStoppedAt(to); }
      else if (playbackStops.has(to)) setPlaying(false);
    }, tick);
    return () => clearTimeout(timer);
  }, [review, change, playing, popOpen, playNext, mode, speed, compare, comparisonSpeed, touchedHistories, playSteps, n, pauseAtMarks, markAt, repeatEnd, loop, loopStart, startAt, playbackStops, boundaries]);
  // ED-REPRODUKCIJA-VIDEO C: when playback stops on a mark by itself, "Nastavi" on the mark's card takes the focus.
  useEffect(() => {
    if (!playing || popOpen) return;
    const pause = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, [playing, popOpen]);
  const goRef = useRef<HTMLButtonElement>(null);
  // The card goes with the mark once playback moves on, so "Nastavi" hands the focus to the play button and the keys keep working.
  const playRef = useRef<HTMLButtonElement>(null);
  // While a dialog is open the focus stays in it: "Nastavi" is behind it, and Enter there would play instead of closing.
  useEffect(() => {
    if (stoppedAt !== null && stoppedAt === n && dialog === null && linkHref === null && !appearanceOpen() && paragraphId === null && without === null) goRef.current?.focus();
    // The dialogs are read, not followed: closing one gives the focus back to what opened it.
  }, [stoppedAt, n]);
  // The window's sheet follows the writing by itself (Daniel 11. 12.). The sheet's own region is the only thing
  // that scrolls; it moves only when the place written at leaves a calm band, so the page does not twitch at every key.
  const beforeRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLElement>(null);
  // How the window is shown (REP-5): the text size is kept in this browser; the sheet's paper is the shared sheet theme and the
  // frame follows the app's own theme.
  const { tint, setTint, zoom, setZoom, textOnly, setTextOnly, toggleTextOnly } = useReplayDisplay();
  const [paragraphId, setParagraphId] = useState<string | null>(null);
  const studio = useMemo(() => {
    if (!paragraphId) return null;
    const link = studioParagraph(record, paragraphId);
    if (!link) return null;
    const origin = shownOf(link.origin);
    const edit = link.edit && shownOf(link.edit.index);
    if (edit === origin) return null;
    return { origin, edit, anotherImport: link.edit?.anotherImport };
  }, [record, paragraphId, shownOf]);
  const [hunt, setHunt] = useState<string | null>(null);
  const [without, setWithout] = useState<{ change: number; at: number } | null>(null);
  const needsReports = paragraphId !== null || hunt !== null || without !== null;
  const reports = useMemo(() => needsReports ? reportsOf(allChanges) : [], [allChanges, needsReports]);
  const lineage = useMemo(() => (paragraphId !== null || without !== null ? lineageOf(histories, n) : null), [paragraphId, without, histories, n]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const drawerClose = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (drawerOpen) drawerClose.current?.focus(); }, [drawerOpen]);
  // The drawer becomes a persistent side panel above the mobile breakpoint.
  useEffect(() => {
    if (!drawerOpen) return;
    const narrow = window.matchMedia?.("(max-width: 900px)");
    const syncDrawer = () => {
      if (narrow?.matches === false) {
        setDrawerOpen(false);
        if (document.activeElement === drawerClose.current || document.activeElement === document.body) {
          (playRef.current?.disabled ? closeRef : playRef).current?.focus();
        }
      }
    };
    syncDrawer();
    narrow?.addEventListener?.("change", syncDrawer);
    return () => narrow?.removeEventListener?.("change", syncDrawer);
  }, [drawerOpen]);
  const closeDrawer = () => {
    setDrawerOpen(false);
    drawerButton.current?.focus();
  };
  // The sheet follows the change shown until the reader scrolls it away by hand while it plays; "Prati promjenu" brings it back.
  const [follow, setFollow] = useState(true);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  useEffect(() => { if (!playing) setFollow(true); }, [playing]);
  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return;
    const manualScroll = () => { if (playingRef.current) setFollow(false); };
    stage.addEventListener("wheel", manualScroll, { passive: true });
    stage.addEventListener("touchmove", manualScroll, { passive: true });
    return () => { stage.removeEventListener("wheel", manualScroll); stage.removeEventListener("touchmove", manualScroll); };
  }, [nodes === null, earlier]);
  // "Samo tekst" has no panel to open a drawer from.
  useEffect(() => { if (textOnly) setDrawerOpen(false); }, [textOnly]);
  // Run after a step and again once the pages of the sheet are cut, which moves the text the step stands in.
  const followRef = useRef(() => {});
  /** The heading a chapter was opened at; it stands first in view until the reader moves on. */
  const headingAt = useRef<string | null>(null);
  followRef.current = () => {
    const stage = stageRef.current;
    if (!popOpen || stage === null) return;
    if (headingAt.current !== null) { scrollToBlock(stage, headingAt.current, 24); return; }
    if (!follow || toDifference.current) return;
    const caret = stage.querySelector<HTMLElement>(`.${styles.caret}`);
    const paragraph = stage.querySelector<HTMLElement>('[data-focus="on"]');
    const target = caret ?? paragraph;
    if (target === null) { if (n === 0) stage.scrollTop = 0; return; }
    const box = stage.getBoundingClientRect();
    if (playing) {
      const at = target.getBoundingClientRect().bottom - box.top;
      if (at > box.height * 0.25 && at < box.height * 0.65) return;
      // The next change comes before a smooth scroll gets anywhere and would restart it each time, so the sheet moves at
      // once and only by a line or two.
      if (at >= box.height * 0.65) stage.scrollTop += at - box.height * 0.58;
      else stage.scrollTo({ top: stage.scrollTop + at - box.height * 0.45, behavior: "auto" });
      return;
    }
    // Moved by hand: a paragraph already in view stays where the reader sees it; another one comes to a third of the height.
    // One taller than the region is followed by its caret, or the change itself could stay out of sight.
    const whole = paragraph !== null && paragraph.getBoundingClientRect().height <= box.height - 60 ? paragraph : target;
    const place = whole.getBoundingClientRect();
    if (place.top >= box.top + 30 && place.bottom <= box.bottom - 30) return;
    stage.scrollTo({ top: stage.scrollTop + place.top - box.top - box.height * 0.3, behavior: reducedMotion() ? "auto" : "smooth" });
  };
  const followShown = useCallback(() => followRef.current(), []);
  useEffect(followShown, [popOpen, n, playing, follow, compare, earlier]);

  // Align by block identity rather than by a percentage of two different page lengths.
  useEffect(() => {
    const before = beforeRef.current;
    const after = stageRef.current;
    if (!compare || !before || !after || !(follow || readingAligned)) return;
    const align = () => {
      if (jumped.current !== null && Math.abs(after.scrollTop - jumped.current) < 2) return;
      jumped.current = null;
      if (readingAligned) {
        alignReading(before, after);
        return;
      }
      const active = after.querySelector<HTMLElement>('[data-focus="on"]') ?? before.querySelector<HTMLElement>('[data-focus="on"]');
      if (!active) { if (n === 0) before.scrollTop = 0; return; }
      const selector = '[data-node-id="' + CSS.escape(active.dataset.nodeId!) + '"]';
      const target = before.querySelector<HTMLElement>(selector);
      if (!target) { before.scrollTop = after.scrollTop; return; }
      const box = before.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      const offset = after.contains(active) ? active.getBoundingClientRect().top - after.getBoundingClientRect().top : box.height * 0.3;
      before.scrollTop += rect.top - box.top - Math.max(-rect.height + 24, Math.min(box.height * 0.65, offset));
    };
    if (toDifference.current) {
      toDifference.current = false;
      if (showFirstDifference(before, after)) jumped.current = after.scrollTop;
    }
    align();
    after.addEventListener("scroll", align);
    return () => after.removeEventListener("scroll", align);
  }, [compare, n, pinned, follow, zoom, peeking, readingAligned, omitted]);

  const shownId = scoped ?? change?.blockIds[0] ?? null;
  const shownHistory = useMemo(() => (shownId === null ? null : player.paragraphHistory(shownId)), [player, shownId]);

  // REP-3: the paragraph's number after change `index` (or before it, for a paragraph that change removed).
  // Stable across steps (it depends on the player only), so the panel's cache of numbers is not cleared on every step.
  const ordinalAt = useCallback(
    (index: number, id: string) => {
      const marked = displayTexts.get(index)?.marked;
      return marked?.id === id && marked.ordinal !== undefined ? marked.ordinal : ordinalIn(replayBlocks(player.documentAt(index)), id) ?? ordinalIn(replayBlocks(player.documentBefore(index)), id);
    },
    [player, displayTexts],
  );

  // Opening the paragraph scope also expands the disclosures. Only an explicit
  // explorer move may drive the session preview, never a change in the full player.
  const tabAnchor = useRef<{ step: number; y: number } | null>(null);
  const lastPreview = useRef<number | null>(null);
  const followSelection = useCallback((step: number) => {
    const anchor = tabAnchor.current;
    tabAnchor.current = null;
    if (anchor?.step === step && lanesRef.current) restoreHeight(lanesRef.current, anchor.y);
    const nextPreview = detailsOpen ? step : null;
    if (lastPreview.current === nextPreview) return;
    lastPreview.current = nextPreview;
    if (nextPreview === null || nextPreview < 1 || popOpen || scoped !== null) return;
    setOnly(null);
    setPlaying(false);
    setPositioned(true);
    setN(nextPreview);
  }, [detailsOpen, popOpen, scoped]);

  const searchIndex = useMemo(() => buildSearchIndex(histories, player.total), [histories, player.total]);
  // Focus the newly visible window before paint, so an immediate Escape
  // reaches its key handler even if the opening tap was on a touch screen.
  useLayoutEffect(() => {
    if (earlier !== null || !popOpen) return;
    if (returning.current) {
      returning.current = false;
      const button = earlierButton.current;
      button?.focus();
      if (button && document.activeElement === button) return;
    }
    (playRef.current?.disabled ? closeRef : playRef).current?.focus();
  }, [popOpen, earlier]);

  const chapterNames = useMemo(() => dialog === "search" ? searchChapters(chapters) : null, [chapters, dialog]);
  // The chosen query lives only while reading this record in this window.
  const owner = useMemo(() => ({ record, perspective, submitted, positionKey, positionSession }), [record, perspective, submitted, positionKey, positionSession]);
  const [lookup, setLookup] = useState<{ owner: typeof owner; query: string } | null>(null);
  const ownLookup = lookup?.owner === owner;
  useEffect(() => {
    if (lookup && !ownLookup) {
      setLookup(null);
      setDialog(open => open === "search" ? null : open);
    }
  }, [lookup, ownLookup]);
  const searchFrom = useRef<HTMLElement | null>(null);
  const theme = useSheetTheme();
  if (nodes === null) return <p className={replayStyles.state} role="alert">{t.unavailable}</p>;

  const ordinal = (id: string) => ordinalIn(nodes, id) ?? ordinalIn(priorNodes, id);
  const peek = peekAt === n;
  // The single-page replay groups consecutive typing. Here the two pages are
  // one verified step apart, so highlight only that step, even inside a run.
  const sheetEdits = () => {
    if (n === 0 || held || peek) return new Map<string, ParagraphEdit>();
    const shownTexts = new Map<string, string>(nodes.map((node) => [node.id, nodeText(node)]));
    // The mark covers whole words; what the change itself did stays as the record has it.
    const whole = (found: ReadonlyMap<string, ParagraphEdit>) =>
      new Map<string, ParagraphEdit>([...found].map(([id, edit]) => [id, wholeWords(shownTexts.get(id) ?? "", edit)] as const));
    if (!compare) return whole(paragraphEdits(touchedHistories, n, nodes));
    const edits = new Map<string, ParagraphEdit>();
    const touched = new Set(change?.blockIds);
    const prior = new Map(priorNodes?.map(node => [node.id, node]));
    for (const node of nodes) {
      if (!touched.has(node.id)) continue;
      const before = prior.get(node.id);
      const text = nodeText(node);
      const edit = editOf(before ? nodeText(before) : null, text, text);
      if (edit) edits.set(node.id, edit);
    }
    return whole(edits);
  };
  const referenceLabel = pinned?.label ?? (n === 0 || held || lastSent === null ? "Početak" : "Predana verzija " + lastSent[1]);
  const comparedLabel = peeking ? compareMessages.before(n) : pinned?.session != null && comparedSession !== null ? compareMessages.sessionState(comparedSession) : "Sada, promjena " + n;
  const referenceDocument = pinned !== null ? pinned.document : held || n === 0 ? currentDocument : sentDocument;
  // "Ponovi": a paste, delete or replace shows the sheet before it for a moment; typing plays again from before its first key.
  const repeatChange = (g: ChangeGroup) => {
    seek(g.first);
    // A grouped deletion (several keys in one paragraph) spans a range and plays that whole range, as typing does.
    if (g.kind === "studio" || g.kind === "paste" || g.kind === "replace" || (g.kind === "delete" && g.last === g.first)) {
      setPeekAt(g.first);
      setTimeout(() => setPeekAt((at) => (at === g.first ? null : at)), 1450);
      return;
    }
    setOnly(null);
    setScoped(null);
    setN(precedingStep(wholeSteps, g.first) ?? 0);
    setRepeatEnd(g.last);
    setPlaying(true);
  };
  const parts: ChangePart[] = touchedHistories.flatMap(({ id, history }) => {
    const entry = history.find((e) => e.entry === "change" && e.index === n);
    return entry?.entry === "change" ? [{ ordinal: ordinal(id), ...editText(entry) }] : [];
  });
  const shownNode = nodes.find((node) => node.id === shownId);
  const rows = shownHistory === null ? [] : historyRows(shownHistory, n, shownNode === undefined ? null : nodeText(shownNode));
  // A resumed snapshot has no event. A joined identifier step may share an index but not the source.
  const levelOf = (event: Pick<ReplayPlayerChange, "index" | "source"> | undefined) => {
    if (!event) return null;
    const step = allChanges[event.index - 1];
    return step?.index === event.index && step.source === event.source
      ? eventMessages.level(evidenceOf(step)) : null;
  };
  const comparedKind = compare && referenceAt !== comparedAt
    ? rowEvidence(allChanges, { first: Math.min(referenceAt, comparedAt) + 1, last: Math.max(referenceAt, comparedAt) }) : undefined;
  const comparedLevel = comparedKind && eventMessages.level(comparedKind);
  const historyLevel = (text: string | null) => text && <span>{text}</span>;
  const shownOrdinal = shownId === null ? null : ordinal(shownId);
  const here = gaps.filter((g) => g.beforeIndex === n || (g.beforeIndex === n + 1 && (g.gap === "not_resumed" || n === 0)));
  const moved = change === null || held || priorNodes === null ? null : movedSpan(priorNodes, nodes);
  const annotation = change === null || held ? null : annotationLabel(change) ?? (moved !== null ? messagesHr.replay.movedLabel : null);
  const tag = change === null || held ? null : annotation ?? sourceTag(change.source, change.pasteExternal).text;

  const listed = (id: string | undefined) => (id !== undefined && (finalNodes.some((node) => node.id === id) || deleted.includes(id)) ? id : undefined);
  const choose = (id: string | null) => {
    setOnly(null);
    setPeekAt(null);
    if (id !== null) setExpanded(true);
    setScoped(id);
    if (id === null) return;
    const own = playable(stepsOf(player.total, player.paragraphHistory(id)));
    if (own.length === 0) return;
    const to = own.reduce((p, s) => (s <= n ? s : p), own[0]!);
    setN(to);
    // The choice is made on the page, with the window closed: a move it makes is said there.
    if (to !== n) setSaid(m.sliderValue(to, player.total));
  };
  // A move made on the whole work's controls that leaves the session playing alone ends that session's turn.
  // REP-4: the search reads the record up to its last step, the submission cut, and finds what was taken out as well.
  // The control the search was opened from; the window opens from it when a result is chosen (the window's own opener is `fromRef`).
  const openSearch = (from: HTMLElement | null = document.activeElement instanceof HTMLElement ? document.activeElement : null, query = popOpen && ownLookup ? lookup.query : "") => {
    setLookup({ owner, query });
    setPlaying(false);
    searchFrom.current = from;
    setDialog("search");
  };
  const openHelp = () => { setPlaying(false); setDialog("help"); };
  const jumpFromSearch = (to: number, query: string) => {
    setLookup({ owner, query });
    setScoped(null);
    showPop(searchFrom.current);
    seek(to);
  };
  const seek = (to: number | null) => {
    clock.current = null;
    headingAt.current = null;
    setPeekAt(null);
    setPlaying(false);
    setRepeatEnd(null);
    setStoppedAt(null);
    if (to === null) return;
    if (loop !== null && (to < loopStart || to > loop.to)) setLoop(null);
    if (portion && !steps.includes(to)) setPortion(null);
    if (onlySpan !== null && (to < onlySpan.first || to > onlySpan.last)) setOnly(null);
    setN(to);
  };
  // The whole-work panel jumps anywhere in the record: a target outside the followed paragraph leaves that scope, so the
  // slider and the steps keep showing the revision that is on the sheet.
  const jumpFromPanel = (to: number | null) => {
    if (to !== null && scoped !== null && !steps.includes(to)) setScoped(null);
    seek(to);
  };
  // The jump to the start of a session leaves the work whole: it moves, it does not narrow.
  const jumpTo = (number: number) => {
    const span = spans.find((s) => s.number === number);
    if (span === undefined) return;
    setScoped(null);
    setOnly(null);
    seek(span.first);
  };
  const compareFrom = (span: SessionSpan) => {
    const document = player.documentAt(span.last);
    toDifference.current = true;
    setPlaying(false);
    setPinned({ label: compareMessages.sessionState(span.number), document, blocks: replayBlocks(document), at: span.last, session: span.number });
  };
  const compareTo = (span: SessionSpan) => {
    // Without this the earlier side would follow to the change just before the chosen end.
    if (pinned === null) setPinned({ label: referenceLabel, document: referenceDocument, blocks: referenceNodes, at: referenceAt, session: null });
    placeBefore.current ??= { n, scoped, only, reveal: held && onlySpan ? onlySpan.first : n };
    toDifference.current = true;
    setScoped(null);
    setOnly(null);
    seek(span.last);
  };
  const goToChapter = (chapter: ChapterDifference | null) => {
    setChapterKey(chapter?.key ?? "");
    const before = beforeRef.current;
    const after = stageRef.current;
    if (!before || !after) return;
    setPlaying(false);
    if (chapter === null) { before.scrollTop = 0; after.scrollTop = 0; }
    const height = chapter?.after[0] ? scrollToBlock(after, chapter.after[0].id) : undefined;
    if (chapter?.before[0]) scrollToBlock(before, chapter.before[0].id, height);
    jumped.current = after.scrollTop;
  };
  // A session's tab brings that session's row on the page and moves the replay with the window closed, so the move is
  // said on the page itself (WCAG 4.1.3).
  const tabTo = (number: number) => {
    const span = spans.find((s) => s.number === number);
    if (span === undefined) return;
    if (lanesRef.current && expanded && lastPreview.current !== span.first) {
      tabAnchor.current = { step: span.first, y: lanesRef.current.getBoundingClientRect().top };
    }
    jumpTo(number);
    revealStep(span.first);
    setSaid(`${m.markerLabel(number)}, ${m.sliderValue(span.first, player.total)}`);
  };
  // A session's own play button (Daniel 10. 12.): that session alone, from its start; pressed again it stops and goes on.
  const playSession = (number: number) => {
    setPeekAt(null);
    const span = spans.find((s) => s.number === number);
    if (span === undefined) return;
    setStoppedAt(null);
    if (only === number && scoped === null) {
      if (playing) { setPlaying(false); return; }
      if (playNext !== null && n >= span.first - 1) { setPlaying(true); return; }
    }
    setScoped(null);
    setRepeatEnd(null);
    setOnly(number);
    // After a gap inside the record the work before the session's first change is not the work the session found (the
    // record goes on from another checked state), so there is no beat held on it: the session starts at its first change,
    // where the gap is said. A record that only begins later is not that: the start shown is the record's own.
    const resumed = gaps.some(g => g.gap === "resumed" && g.beforeIndex === span.first);
    startAt(resumed ? span.first : span.first - 1, !resumed);
  };
  const startOver = () => {
    if (steps[0] === undefined) { setPlaying(false); return; }
    const at = quick ? 1 : !portion && scoped === null ? 0 : steps[0];
    startAt(at, at === portion?.baseline);
  };
  // The large button plays the whole work: it stops whatever plays, and from a stop it goes on through the work.
  const toggle = () => {
    setPeekAt(null);
    setStoppedAt(null);
    if (playing) { setPlaying(false); return; }
    if (typeof quick !== "number" && next === null && quick.gaps.has(1)) { seek(1); return; }
    // Normal playback replaces a group's "Ponovi": it no longer stops at the group's end.
    setRepeatEnd(null);
    setOnly(null);
    if (loop !== null) {
      if (n >= loop.to || n < loopStart) startAt(loopStart, loopStart < loop.from);
      else setPlaying(true);
      return;
    }
    // From the end the work plays again from the empty sheet, before the first change.
    if (next === null) startOver();
    else setPlaying(true);
  };
  const prev = precedingStep(steps, n);
  // From the very start again: the whole of what is chosen plays once more from before its first change.
  const restart = () => {
    if (typeof quick !== "number" && quick.gaps.has(1)) { seek(1); return; }
    setLoop(null);
    setPeekAt(null);
    setStoppedAt(null);
    setRepeatEnd(null);
    setOnly(null);
    clock.current = null;
    startOver();
  };
  // A control on the page that moves the replay opens the window, where the sheet and the status line are: a move is
  // never made behind a closed window, unseen and unsaid (WCAG 4.1.3).
  // The opened window takes the focus on its play button; with nothing to play that button is off, so its close button does.
  const showPop = (from: HTMLElement | null) => {
    if (popOpen) return;
    fromRef.current = from;
    setPopOpen(true);
  };
  const openSession = (button: HTMLElement, number: number) => {
    jumpOrigin.current = { button, anchorY: button.getBoundingClientRect().top };
    showPop(button);
    jumpTo(number);
    setOnly(number);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("[data-session-panel], [data-made] [role=grid]")) return;
    // Over a session's line of words the sideways arrows are the line's own: they slide it, as in any scrolling region
    // (WCAG 2.1.1). The replay stays where it is, and the line is no longer eased back by a glide under way.
    const line = (e.target as Element).closest<HTMLElement>("[data-lane]");
    if (line !== null && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { glide.current.cancel?.(); return; }
    const act = keyAction(e.key, e.target as Element, { ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, shift: e.shiftKey });
    if (act === null) return;
    // The keys that open a dialog or ask the page for something do not move the replay, so they do not open its window.
    if (act === "search") { e.preventDefault(); openSearch(e.target as HTMLElement); return; }
    if (act === "help") { e.preventDefault(); openHelp(); return; }
    // B marks the change on screen, F is "Samo tekst"; a caller may take either over.
    if (act === "bookmark") {
      if (onBookmark !== undefined) { e.preventDefault(); onBookmark(); }
      else if (n > 0 && !held) { e.preventDefault(); bookmarks.toggle(n); }
      return;
    }
    if (act === "textOnly") { e.preventDefault(); (onTextOnly ?? toggleTextOnly)(); return; }
    if (act === "paragraph") {
      const id = (e.target as Element).closest<HTMLElement>(PARAGRAPH_SELECTOR)?.dataset.nodeId;
      if (id !== undefined) { e.preventDefault(); (onParagraph ?? openParagraph)(id); }
      return;
    }
    e.preventDefault();
    showPop(e.target as HTMLElement);
    if (act === "toggle") toggle();
    else if (act === "restart") restart();
    else if (act === "previousMark") seek(precedingStep(markList, n));
    else if (act === "nextMark") seek(followingStep(markList, n));
    else if (act === "previous") seek(prev);
    else if (act === "next") seek(next);
    else if (act === "first") seek(steps[0] ?? null);
    else seek(steps[steps.length - 1] ?? null);
  };
  // With a length chosen only a key moment has a title; the captioned review titles every change.
  const caption = !titled || !change ? undefined : peeking ? (typeof quick === "number" ? undefined : compareMessages.before(n))
    : typeof quick === "number" ? sentences(titled.moments.get(n) ?? []) || undefined
    : [captionOf(quick, change, kinds.get(n), hereSession?.number, here.length > 0), eventMessages.level(evidenceOf(change))].filter(Boolean).join(" ");
  const breaks = useMemo(() => cellBreaks(allChanges, gaps), [allChanges, gaps]);
  const cell = useMemo(() => !change || held || peeking || without !== null ? null
    : cellChange(change, priorNodes, nodes, breaks),
    [change, held, peeking, without, priorNodes, nodes, breaks]);
  const formulas = useMemo(() => !change || held || peeking || without !== null ? null : formulaChange(priorNodes, nodes),
    [change, held, peeking, without, priorNodes, nodes]);
  const chart = !change || held || peeking || without !== null ? null : chartEvent(change, priorNodes, nodes);
  const marked = !change || held || peeking || without !== null ? undefined : displayTexts.get(n)?.marked;
  const spoken = change === null ? t.startLive : held ? "" : moved !== null ? describeMove(n, moved) : marked ? (marked.insert && chart ? chart.spoken : trackFocused ? "" : marked.read ?? marked.spoken) : chart?.spoken ?? describeChange(n, change.kind, parts, change);

  const percent = steps.length <= 1 ? 0 : Math.round((place / (steps.length - 1)) * 100);
  const shownMark = held ? null : marks.find((mark) => mark.index === n) ?? null;
  const facts = shownMark === null ? null : markFacts(shownMark, histories, finalNodes);
  // R-43: the sheet without one insertion. Any move in the record turns it off.
  const left = useMemo(() => (without !== null && lineage !== null && nodes !== null ? withoutChange(nodes, lineage, without.change, reports) : null), [without, lineage, nodes, reports]);
  const places = useMemo(() => (left !== null && lineage !== null && without !== null && nodes !== null ? placesOf(left, lineage, without.change, nodes) : null), [left, lineage, without, nodes]);
  if (hunt !== null && (scoped !== hunt || compare || peekAt !== null || !popOpen)) setHunt(null);
  if (without !== null && (without.at !== n || playing || compare || peekAt !== null || !popOpen || left === null)) setWithout(null);
  const closeDialog = useCallback(() => { setDialog(null); setLinkHref(null); setParagraphId(null); setWithout(null); }, []);
  const openDialog = (which: NonNullable<typeof dialog>) => { setPlaying(false); setDialog(which); };
  const repeatPart = (part: Loop | null) => {
    if (part !== null) {
      setScoped(null);
      setOnly(null);
      seek(null);
      const resumed = gaps.some(g => g.gap === "resumed" && g.beforeIndex === part.from);
      startAt(resumed ? part.from : part.from - 1, !resumed);
    }
    setLoop(part);
    closeDialog();
  };
  // The link is this page's own address with the change's number: whoever opens it goes through the same check as here.
  const copyLink = (from: HTMLElement) => {
    if (n < 1 || held) return;
    const href = changeLink(window.location, stepOf(n));
    // The answer comes later, and not every browser gives a clicked button the focus: the dialog goes back to where it was asked for.
    const byHand = () => { from.focus(); setPlaying(false); setLinkHref(href); };
    if (navigator.clipboard === undefined) { byHand(); return; }
    navigator.clipboard.writeText(href).then(() => setNote(tm.copied), byHand);
  };
  const openLook = () => { setPlaying(false); openAppearance(); };
  // A click or Enter on a paragraph of the sheet: its changes (a plain function, so a key map can call it as well).
  const openParagraph = (id: string) => {
    setPlaying(false);
    setParagraphId(id);
  };
  const paragraphNode = paragraphId === null ? null : (peeking ? priorNodes : nodes)?.find((node) => node.id === paragraphId);
  const paragraphHistory = paragraphId === null ? [] : histories.get(paragraphId) ?? [];
  const paragraphChanges = paragraphId === null ? [] : paragraphHistory.flatMap((e) => {
    if (e.entry !== "change") return [];
    const words = groupWords({ first: e.index, last: e.index, ...(e.footnotes && { footnotes: e.footnotes }) }, e.index, changedParagraphs(new Map([[paragraphId, [e]]])));
    const studioNote = studio?.origin === e.index ? dm.studioOrigin : studio?.edit === e.index
      ? studio.anotherImport ? dm.studioNextImport : dm.studioTextChange : null;
    const level = [levelOf(e), studioNote].filter(Boolean).join(" ") || null;
    return [{ index: e.index, kind: kinds.get(e.index) ?? "type" as const, removed: words.removed, inserted: words.inserted, annotation: annotationLabel(e), level }];
  });
  // Tab stays in the open window (WCAG 2.4.3): from its last control it goes to the first, and back.
  const keepFocusIn = (e: KeyboardEvent<HTMLElement>) => {
    const within = [...e.currentTarget.querySelectorAll<HTMLElement>("button, input, select, summary, a[href], [tabindex]:not([tabindex='-1'])")]
      .filter((el) => !el.hasAttribute("disabled") && el.closest("[hidden]") === null)
      .filter(el => !el.closest("details:not([open])") || el.matches("details:not([open]) > summary"));
    // While the drawer is open only its own controls take focus. A dialog keeps Tab by itself (ReplayDialog).
    const drawer = drawerOpen && drawerClose.current?.getClientRects().length ? e.currentTarget.querySelector("[data-rp-drawer]") : null;
    const scope = drawer !== null ? within.filter((el) => drawer.contains(el)) : within;
    const first = scope[0];
    const last = scope[scope.length - 1];
    if (first === undefined || last === undefined) return;
    const at = document.activeElement;
    if (e.shiftKey ? at === first || !scope.includes(at as HTMLElement) : at === last || !scope.includes(at as HTMLElement)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  };
  // Closing gives focus back to the button that opened the window; a session's button may be gone by then.
  const resetComparison = () => {
    setPinned(null);
    setChapterKey("");
    setOnlyChanged(false);
    jumped.current = null;
    toDifference.current = false;
    placeBefore.current = null;
  };
  const exitAnalysis = () => {
    if (hunt !== null) { setHunt(null); choose(null); }
    setWithout(null);
    playRef.current?.focus({ preventScroll: true });
  };
  const closePop = () => {
    setLookup(null);
    if (hunt !== null) { setHunt(null); choose(null); }
    const place = placeBefore.current;
    setQuick(0);
    setLoop(null);
    setCompare(false);
    resetComparison();
    if (place) seek(place.n);
    setPortion(null);
    setOnly(null);
    revealStep((place?.reveal ?? (held && onlySpan ? onlySpan.first : n)) || spans[0]?.first || 1);
    // Drawn at once: the session panel catches up here, so the focus below finds what is still on the page.
    flushSync(() => { setPlaying(false); closeDialog(); setDrawerOpen(false); setPopOpen(false); setEntered(false); });
    const from = fromRef.current;
    fromRef.current = null;
    const origin = jumpOrigin.current;
    jumpOrigin.current = null;
    if (origin && origin.button.isConnected) {
      const { button, anchorY } = origin;
      button.focus({ preventScroll: true });
      // The history above the list can change height when a different session is selected.
      const restore = () => {
        if (!button.isConnected || document.activeElement !== button) return;
        restoreHeight(button, anchorY);
      };
      requestAnimationFrame(() => { restore(); requestAnimationFrame(restore); });
      return;
    }
    // A button that opened the window may be gone or disabled by now (the last "Sljedeća promjena").
    (from?.isConnected && !from.matches(":disabled") ? from : openRef.current)?.focus();
  };

  // On a phone the drawer covers most of the sheet. Reveal the target after a jump.
  const reveal = <T,>(move: (value: T) => void) => (value: T) => {
    move(value);
    if (drawerOpen) closeDrawer();
  };
  /** Narrows the replay to these changes. A selection plays at once; a chapter chosen from the list waits where the reader was. */
  const beginPortion = (value: string, label: string, indices: number[], play = true) => {
    const first = indices[0];
    const baseline = first === undefined || gaps.some(g => g.gap === "resumed" && g.beforeIndex === first) ? null : first - 1;
    seek(null);
    setLoop(null);
    setOnly(null);
    setQuick(0);
    setParagraphScope(null);
    setPortion({ value, label, baseline, steps: baseline === null ? indices : [baseline, ...indices] });
    if (play && first !== undefined) startAt(baseline ?? first, baseline !== null);
    else setN(indices.find((index) => index >= n) ?? first ?? player.total);
    setSaid(first === undefined ? "Nema zabilježenih izmjena poglavlja" : label);
    if (play) playRef.current?.focus({ preventScroll: true });
  };
  // The quick review and the comparison have a speed of their own, so neither changes the reader's usual one.
  const shownSpeed = quick ? quickSpeed : compare ? comparisonSpeed : speed;
  const pickSpeed = quick ? setQuickSpeed : compare ? setComparisonSpeed : setSpeed;
  const scopeChip = portion ? portion.label : onlySpan ? m.markerLabel(onlySpan.number) : scoped === null ? m.scopeChipWhole : m.scopeChip(shownOrdinal);
  const previousMark = precedingStep(markList, n);
  const nextMark = followingStep(markList, n);
  // documentBefore is the verified starting state of this step, including a resume checkpoint.
  const canPeek = !held && priorNodes !== null;
  const showBefore = (on: boolean) => {
    setPlaying(false);
    setPeekAt(on && canPeek ? n : null);
  };
  // The changes that are replayed: the track, its slider and the rows of the sessions run over these.
  const trackSteps = portion ? portion.steps.filter((s) => s !== portion.baseline) : steps;
  const toSession = (number: number) => {
    const to = trackSteps.find((s) => sessionAt(spans, s)?.number === number);
    if (to === undefined) return;
    setOnly(null);
    jumpFromPanel(to);
  };
  // The timeline stands on the page: what moves there is said there, and the row of the session follows.
  const seekOnPage = (to: number | null) => {
    if (to !== null) {
      setOnly(null);
      revealStep(to);
      // A focused native range already announces its value. Other controls still need the live region.
      setSaid(document.activeElement?.id === "rp-r" ? "" : m.sliderValue(to, player.total));
    }
    jumpFromPanel(to);
  };
  const rail = (
    <Rail steps={steps} place={place} n={n} total={player.total} held={held} baseline={portion?.baseline} spans={portion ? [] : spans} histories={histories} changes={allChanges} percent={percent}
      session={hereSession?.number ?? null} onSeek={seekOnPage} />
  );
  const placeOf = (id: string) => pm.place(chapterOf?.(id) ?? null, ordinalIn(finalNodes, id));
  // What can be replayed, as in the prototype: the whole work, its chapters and the paragraph shown. A narrowing chosen
  // elsewhere (a selection, a session, another paragraph) is named as well, so the list always says what is on.
  const ownParagraph = listed(shownId ?? undefined);
  const scopeValue = portion ? portion.value : onlySpan ? `s:${onlySpan.number}` : scoped === null ? "" : `p:${scoped}`;
  const scopeChoices: ScopeChoice[] = [
    { value: "", label: m.scopeChipWhole, icon: "work" },
    ...fates,
    ...chapters.map((c) => ({ value: c.value, label: c.label, icon: "tree" as const })),
    ...(ownParagraph === undefined ? [] : [{ value: `p:${ownParagraph}`, label: tm.scopeParagraph, note: placeOf(ownParagraph), icon: "tree" as const }]),
  ];
  if (!scopeChoices.some((c) => c.value === scopeValue)) scopeChoices.push({ value: scopeValue, label: scopeChip, icon: "tree" });
  const pickScope = (value: string) => {
    closeDialog();
    if (value === scopeValue) return;
    const fate = fates.find((f) => f.value === value);
    if (fate) { beginPortion(value, fate.label, [...fate.steps], false); return; }
    const chapter = chapters.find((c) => c.value === value);
    if (chapter) {
      beginPortion(value, chapter.label, chapterSteps(chapter), false);
      return;
    }
    seek(null);
    choose(value === "" ? null : value.slice(2));
  };
  const currentGroup = held || n < 1 ? undefined : groups[groupIndexAt(groups, n)];
  const hereGroup = currentGroup === undefined ? null : { from: currentGroup.first, to: currentGroup.last };
  const sheetStyle = { "--tz": zoom } as CSSProperties;
  const pageFormat = format ? { format } : {};
  const shownLane = hereSession?.number ?? spans[0]?.number ?? null;
  // The session the panel shows: the one the page stands in, or the first before any is chosen.
  const panelPlace = Math.max(0, positioned ? spans.findIndex((s) => s.number === shownLane) : 0);
  // The player covers the whole screen, so the session panel behind it stays as it was until the player closes: following every
  // jump would cut its own sheet into pages unseen.
  const panelNow = { current: positioned ? n : 0, place: panelPlace };
  if (!popOpen && (panel.current !== panelNow.current || panel.place !== panelNow.place)) setPanel(panelNow);
  // A session chosen by name is shown at once; only what the player itself steps through waits.
  const chooseSession = (place: number) => { const first = spans[place]!.first; setPlaying(false); seekOnPage(first); setPanel({ current: first, place }); };
  const keysBlock = (
          <p className={styles.keys}>
            <span className="visually-hidden">{m.lanesLegend}: </span>
            {(marks.length > 0 || spans.length > 0) && (
              <span className={styles.keyItem}>
                {marks.length > 0 && <i aria-hidden="true" className={styles.keyPaste} />}
                {spans.length > 0 && <mark className={`${styles.keySample} ${styles.piecePaste}`} aria-hidden="true">{LEGEND_SAMPLE}</mark>}
                {m.legendPaste}
              </span>
            )}
            {spans.length > 0 && pasteAbove !== null && <span className={styles.keyItem} data-key="paste-big"><mark className={`${styles.keySample} ${styles.piecePaste} ${styles.piecePasteBig}`} aria-hidden="true">{LEGEND_SAMPLE}</mark>{m.lanesPastedBig(pasteAbove)}</span>}
            {spans.length > 0 && <span className={styles.keyItem}><del className={`${styles.keySample} ${styles.pieceDelete}`} aria-hidden="true">{LEGEND_SAMPLE}</del>{m.lanesDeleted}</span>}
            {marks.some((mark) => mark.kind === "delete") && <span className={styles.keyItem}><i aria-hidden="true" className={styles.keyDelete} />{m.legendDelete}</span>}
            {spans.length > 1 && <span className={styles.keyItem}><i aria-hidden="true" className={styles.keySession} />{m.legendSession}</span>}
          </p>
  );
  const sessionsCard = spans.length === 0 ? null : (
        <div className={styles.summary}>
          {/* The sessions as words only (Daniel 10. 12.): one row a session, its words in change order, what was taken out
              struck through, what the record logs as pasted marked, and the record's gaps where they fall. No time inside a
              session (D-239): the breaks shown are the sessions themselves and the gaps of the record. */}
          <section className={`${styles.sideCard} ${styles.lanesCard}`} aria-labelledby="rp-side-sessions">
            <div className={styles.lanesTop}>
              <div>
                <h2 id="rp-side-sessions" className={styles.sideTitle}>{m.sideSessionsTitle}</h2>
              </div>
              {/* One session at a time (Daniel 10. 12.): the row shown is the session the replay is in; a tab moves the replay. */}
              {spans.length > 1 && (
                <div className={styles.tabs} role="group" aria-label={m.sideSessionsTitle}>
                  {spans.map((s) => (
                    <button key={s.number} type="button" className={styles.tab} style={{ "--tone": sessionColors[(s.number - 1) % sessionColors.length] } as CSSProperties} aria-current={s.number === shownLane ? "true" : undefined} onClick={() => tabTo(s.number)}>
                      {m.markerLabel(s.number)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* The marks' motion is for a change the eye can follow: off at the speeds where a change lasts less than it. */}
            <ol ref={lanesRef} className={styles.laneList} data-motion={!playing || stepDelay(speed) >= 120 ? "full" : "fast"} data-playing={playing ? "true" : "false"}>{spans.filter((s) => s.number === shownLane).map((s) => {
              const pieces = laneWords.get(s.number) ?? [];
              const share = sessionShare(s.first, s.last, n);
              return (
              <li key={s.number} className={styles.lane} data-here={hereSession?.number === s.number ? "" : undefined}
                style={{ "--lane-hue": sessionColors[(s.number - 1) % sessionColors.length] } as CSSProperties}>
                <div className={styles.laneTop}>
                <button type="button" className={styles.laneHead} aria-current={hereSession?.number === s.number ? "step" : undefined} onClick={() => tabTo(s.number)}>
                  {/* How far the replay is through the session, as a ring round its number. */}
                  <span className={styles.laneRing} aria-hidden="true">
                    <svg viewBox="0 0 34 34" focusable="false">
                      <circle className={styles.ringTrack} cx="17" cy="17" r="14.5" />
                      <circle className={styles.ringFill} cx="17" cy="17" r="14.5" pathLength={100} strokeDasharray="100 100"
                        style={{ strokeDashoffset: 100 - share * 100, opacity: share > 0 ? 1 : 0 }} />
                    </svg>
                    <span>{s.number}</span>
                  </span>
                  <span className={styles.laneLabel}>
                    <span className={styles.laneName}>{m.markerLabel(s.number)}</span>
                    <small>{sessionDate(s.startedAt)}, {m.sessionLength(sessionMinutes(s))}</small>
                    <span className="visually-hidden">, {m.laneJump}</span>
                  </span>
                </button>
                {(() => {
                  const on = playing && only === s.number;
                  const label = on ? m.laneStop(s.number) : m.lanePlay(s.number);
                  return (
                    <button type="button" className={styles.lanePlay} data-on={on ? "" : undefined} aria-label={label} title={label} onClick={() => playSession(s.number)}>
                      <svg aria-hidden="true" viewBox="0 0 256 256" width="16" height="16" fill="currentColor"><path d={on ? PAUSE_PATH : PLAY_PATH} /></svg>
                    </button>
                  );
                })()}
                </div>
                {/* A session's words stay on one line that slides with the replay; the teacher slides it by dragging, by a
                    sideways wheel or, after Tab, by the arrow keys. */}
                <div className={styles.laneText} role="group" aria-label={m.laneWords(s.number)} tabIndex={0}
                  data-lane="" data-first={s.first} data-last={s.last} onPointerDown={dragLine} onScroll={(e) => lineScrolled(e.currentTarget)}>
                  <span className={styles.written} data-written="">
                  {pieces.map((p, index) => {
                    const prior = pieces[index - 1];
                    const lead = p.apart || (prior && prior.kind !== p.kind) ? " " : "";
                    if (p.kind === "gap") {
                      return <span key={`g${p.first}`} hidden={p.first > n}>{" "}<span className={`${styles.pieceGap}${p.first > n ? ` ${styles.pieceAhead}` : ""}`}>{t.gapTitle}. {m.gapCause}</span>{" "}</span>;
                    }
                    // The prefix ends at the recorded step, including a deletion or a paste as one edit.
                    const c = cutAt(p, n);
                    const Tag = p.kind === "delete" ? "del" : p.kind === "paste" ? "mark" : "span";
                    const big = p.kind === "paste" && bigPiece(p.ends, bigPaste);
                    const kind = p.kind === "delete" ? styles.pieceDelete
                      : p.kind === "paste" ? (big ? `${styles.piecePaste} ${styles.piecePasteBig}` : styles.piecePaste) : undefined;
                    const cls = (extra?: string) => [kind, extra].filter(Boolean).join(" ") || undefined;
                    return (
                      <span key={index} hidden={p.first > n} data-big={big ? "" : undefined}>{lead}
                        {c.done !== "" && <Tag className={cls()}>{c.done}</Tag>}
                        {c.now !== "" && <Tag data-new="" className={cls(styles.pieceNow)}>{c.now}</Tag>}
                        {c.ahead !== "" && <Tag hidden className={cls(styles.pieceAhead)}>{c.ahead}</Tag>}
                      </span>
                    );
                  })}
                  {!pieces.length && <span className={styles.noWords}>U ovoj sesiji nema promjena teksta.</span>}
                  </span>
                  <span className={styles.playhead} aria-hidden="true" data-here="" />
                  <span className={styles.laneTail} data-tail="" aria-hidden="true" />
                </div>
              </li>
              );
            })}</ol>
            {hereSession && <div className={styles.sessionScrub}>
              <span>{held ? "Početak" : `Promjena ${n}`}</span>
              <span className={styles.bounds}>{hereSession.first}–{hereSession.last}</span>
              <input aria-label="Promjena u sesiji" type="range" min={hereSession.first} max={hereSession.last} value={held ? hereSession.first : n}
                disabled={hereSession.first === hereSession.last} onChange={(e) => {
                  setOnly(null);
                  setScoped(null);
                  revealStep(Number(e.currentTarget.value));
                  seek(Number(e.currentTarget.value));
                }} />

            </div>}
            {keysBlock}
          </section>
        </div>
  );
  // Keep the current position in this owner. Unmount even collapsed controls, portals
  // and the student's access history. Never discard drafts held by the expanded view.
  const readable = replayCurrent && perspective && continuousRecord && popOpen && change !== null && n > 0 && n < player.total
    && !held && !compare && !peek && without === null && !preview && !expanded && !hunt && dialog === null;
  if (earlier) {
    if (!readable || !replayCurrent || !replayCurrent() || earlier.record !== record || earlier.n !== n || earlier.role !== perspective)
      return <p role="alert">{t.unavailable}</p>;
    return <EarlierReading n={n} text={practiceText(nodes, replaySources(currentDocument))} current={replayCurrent}
      onClose={() => { returning.current = true; setEarlier(null); }} />;
  }
  const fromMore = (to: number) => { closeDialog(); seek(to); };
  // Use the very same documentAt(n) projection as the displayed sheet, including grouped steps.
  const practice = perspective === "student" && submitted !== null && practiceCurrent && record.end === "complete"
    && popOpen && change !== null && !held && !compare && !peek && without === null && !preview && !here.length && nodes !== null;
  // Build examples only on request, from the visible part of this receipt-bound record.
  const examples = () => dialog === "practice" && practice
    ? practiceMoments(player, spans, sent, trackSteps.filter(step => {
        if (step > n || (onlySpan && (step < onlySpan.first || step > onlySpan.last))) return false;
        if (!filter.size) return true;
        const group = groups[groupIndexAt(groups, step)];
        return !!group && filter.has(kinds.get(group.first) ?? lookOfPin(group));
      }))
    : [];
  const readPractice = (step: number) => {
    const document_ = player.documentAt(step), blocks = replayBlocks(document_);
    return blocks && { nodes: blocks, sources: replaySources(document_) };
  };
  const dialogs = (
    <>
      {dialog === "practice" && practice && (
        <PracticeDialog key={n} step={n} sheet={{ nodes, sources: replaySources(currentDocument) }} format={pageFormat} moments={examples}
          readStep={readPractice} onClose={closeDialog} />
      )}
      {dialog === "search" && ownLookup && <Search initialQuery={lookup.query} index={searchIndex} kinds={kinds}
        placeOf={id => pm.place(chapterNames?.get(id) ?? chapterOf?.(id) ?? null, ordinalIn(finalNodes, id))}
        onJump={jumpFromSearch} onClose={() => { setLookup(null); closeDialog(); }} />}
      {dialog === "help" && <Help onClose={closeDialog} />}
      {dialog === "legend" && <Legend onClose={closeDialog} />}
      {dialog === "scope" && <ScopeDialog value={scopeValue} choices={scopeChoices} onPick={pickScope} onClose={closeDialog} />}
      {dialog === "repeat" && <RepeatDialog loop={loop} here={hereGroup} session={hereSession} total={player.total} onSet={repeatPart} onClose={closeDialog} />}
      {dialog === "settings" && (
        <SettingsDialog work={work} speed={shownSpeed} onSpeed={pickSpeed} mode={mode} onMode={quick ? null : setMode} pauseAtMarks={pauseAtMarks} onPauseAtMarks={setPauseAtMarks}
          alone={spans.length === 0 ? null : alone} onAlone={setAlone}
          repeat={loop === null ? tm.repeatOff : tm.repeatOn(loop.from, loop.to)} onRepeat={quick || player.total === 0 ? null : () => setDialog("repeat")}
          lanesOpen={spans.length === 0 ? null : lanesOpen} onLanes={() => { setLanesOpen(!lanesOpen); closeDialog(); }}
          onLook={() => { closeDialog(); openLook(); }} onMore={() => setDialog("more")} onClose={closeDialog} />
      )}
      {dialog === "more" && (
        <MoreDialog speed={shownSpeed} onSpeed={pickSpeed} pauseBetween={spans.length > 1 ? pauseBetweenSessions : null} onPauseBetween={setPauseBetweenSessions}
          sheet={theme} onSheet={setSheetTheme} zoom={zoom} onZoom={setZoom} tint={tint} onTint={setTint}
          session={hereSession === null ? null : { number: hereSession.number, playing: playing && only === hereSession.number }}
          onSession={() => { closeDialog(); if (hereSession !== null) playSession(hereSession.number); }}
          pin={compare ? { held: pinned !== null } : null}
          onPin={() => { setPinned(pinned ? null : { label: referenceLabel, document: referenceDocument, blocks: referenceNodes, at: referenceAt, session: null }); setPlaying(false); closeDialog(); }}
          onPrevious={previousMark === null ? null : () => fromMore(previousMark)} onNext={nextMark === null ? null : () => fromMore(nextMark)}
          onRestart={steps.length === 0 ? null : () => { closeDialog(); restart(); }}
          onLegend={() => setDialog("legend")} onHelp={() => setDialog("help")} onClose={closeDialog} />
      )}
      {linkHref !== null && <LinkDialog href={linkHref} onClose={closeDialog} />}
      {paragraphId !== null && (
        <ParagraphDialog key={paragraphId} reports={reports} ordinal={peeking ? ordinalIn(priorNodes, paragraphId) : ordinal(paragraphId)} changes={paragraphChanges}
          transfers={documentId !== undefined ? { documentId, current: replayCurrent ?? PLAYER_OPEN,
            places: transferPlaces(paragraphHistory.flatMap((e) => e.entry === "change" ? [allChanges[e.index - 1] ?? { index: e.index }] : [])) } : undefined}
          links={{ nodes: comparedNodes, id: paragraphId, complete: player.end === "complete" && gaps.length === 0, onOpen: openParagraph, at: peeking ? n - 1 : n,
            sources: replaySources(peeking ? priorDocument : currentDocument),
            revision: !sample && continuousRecord && replayCurrent?.()
              ? paragraphRevision(record.entries, peeking ? stepOf(n) - 1 : n === player.total ? record.total : stepOf(n + 1) - 1) : null }}
          moments={!compare && !peeking && !without && hunt === null && player.end === "complete" && paragraphNode?.type === "paragraph"
            ? { player, id: paragraphId, text: nodeText(paragraphNode), at: n } : undefined}
          trail={{ history: paragraphHistory, at: peeking ? n - 1 : n, text: paragraphNode ? nodeText(paragraphNode) : "", levelOf }}
          without={lineage !== null && nodes !== null && !compare && !peeking && !gaps.length && player.end === "complete" && <WithoutChoice reports={reports} nodes={nodes} lineage={lineage} id={paragraphId} onPick={(index) => { closeDialog(); setHunt(null); setPlaying(false); setWithout({ change: index, at: n }); }} />}
          huntTotal={player.total} onHunt={() => { setPlaying(false); setCompare(false); setHunt(paragraphId); choose(paragraphId); closeDialog(); }}
          isScoped={scoped === paragraphId} narrowed={scoped !== null}
          onOnly={() => { choose(paragraphId); closeDialog(); }} onWhole={() => { choose(null); closeDialog(); }}
          onJump={(index) => { setPeekAt(null); setScoped(paragraphId); setExpanded(true); seek(index); closeDialog(); }} onClose={closeDialog} />
      )}
    </>
  );
  // ED-REPRODUKCIJA-RED: the page opens the replay; the sheet and the bar are in the window below.
  const brief = <Essentials player={player} spans={spans} texts={texts} sent={sent} submissions={submissions} sources={sourceLog}
    work={submitted === null && record.end === "complete" ? currentWork : undefined}
    onOpen={(from, change) => { setDrawingsOpen(true); showPop(from); setScoped(null); setOnly(null); seek(change); }} />;
  const opening = (
    <section className={spans.length === 0 ? styles.popCard : styles.popIn} aria-label={m.popTitle}>
      <div>
        {spans.length === 0 && <><h2 className={styles.sideTitle}>{m.popTitle}</h2><p className={styles.lanesNote}>{m.popNote}</p></>}
        {saved !== null && <button type="button" className={styles.resumePosition} onClick={(event) => {
          showPop(event.currentTarget);
          setScoped(null);
          setOnly(null);
          seek(saved);
        }}>{m.resumePosition(saved)}<LinkArrow /></button>}
      </div>
      {player.total > 0 && <QuickReview compact={spans.length > 0} start={(seconds, from) => {
        showPop(from);
        setScoped(null);
        setOnly(null);
        seek(null);
        setQuickSpeed(1);
        setQuick(seconds);
        startAt(1);
      }} />}
      {/* The sheet is only in the window, so the window opens even when there is nothing to play. */}
      <button ref={openRef} type="button" className="btn"
        onClick={() => {
          setPopOpen(true);
          // Resume has its own action. Full playback always starts before the first change.
          setScoped(null);
          setOnly(null);
          setPeekAt(null);
          setStoppedAt(null);
          setRepeatEnd(null);
          setN(0);
          setPlaying(wholeSteps.length > 0);
        }}>
        {spans.length > 0 && <KindIcon name="play" size={14} />}{m.popOpen}
      </button>
    </section>
  );
  const sourceHistory = <SourceHistory record={record} events={sourceLog}
          onOpen={(from, change) => { setDrawingsOpen(true); showPop(from); setScoped(null); setOnly(null); seek(change); }} />;
  // A record that breaks off is said on the page itself; a whole one is part of the introduction in the limits at the foot.
  const received = sessions.at(-1)?.endedAt;
  const complete = received && !recordNotice ? completeUntil(player.entries, received) : null;
  const damaged = checked !== null && (player.end === "stopped" || player.entries.some((e) => e.entry === "gap"));
  const boundary = !recordNotice && !damaged && checked && <span data-replay-boundary="">{checked}</span>;
  const tabs = (views || perspective) && <div className={styles.caps}>
    {views}
    {perspective && <ProcessPerspective into={limits} initial={perspective} captions={{
      student: `${t.intro} ${t.purpose}`,
      teacher: sessions.length > 0 ? m.introSessions : m.intro,
    }}>
      {boundary}
      {format === null && <> {m.shapeUnavailable}</>} {m.noHidden}
    </ProcessPerspective>}
    {perspective && submitted !== null && replayCurrent &&
      <ReceiptFacts record={record} revision={submitted} current={replayCurrent} role={perspective} onDenied={denyReceipt} />}
  </div>;
  return (<>
    <div className={`${replayStyles.player} ${styles.video} ${palettes.palette}`} data-overview={spans.length ? "" : undefined} onKeyDown={onKeyDown}>
      {/* A dialog asked for by a key on the page, with the window closed, stands outside the window. */}
      {!popOpen && <div className="rp-izvan">{dialogs}</div>}
      {(target !== null && start === null || damaged) && <div className={styles.head}>
        {target !== null && start === null && <p role="note" className={replayStyles.meta}>{m.targetMissing}</p>}
        {damaged && <p className={replayStyles.meta}><span data-replay-boundary="">{checked}</span></p>}
      </div>}
      {replayCurrent && replayCurrent() && <ReplayContents record={record} />}
      {spans.length === 0 ? <>{tabs}{opening}{brief}{sourceHistory}</> : (
        <div className={styles.top}>
        {tabs}
        <Made sourceHistory={sourceHistory}
          readings={replayCurrent ? { current: replayCurrent, events: sourceLog, record } : undefined}
          showPhases={continuousRecord}
          sourceCounts={sourceCounts} changes={allChanges} spans={spans} kinds={kinds} histories={histories} sent={sent} nodes={finalNodes} blocksBefore={blocksBefore} blocksAt={blocksAt} total={player.total}
          chosen={panelPlace} onChoose={chooseSession}
          onPlaySession={(from, place) => { showPop(from); playSession(spans[place]!.number); }}
          onPlay={(from, row, label) => { showPop(from); beginPortion(row.value, label, [...row.steps]); }}
          onOpen={(from, change, row) => {
            showPop(from);
            if (row) beginPortion(row.value, chapterLabel(row), [...row.steps], false);
            else { setScoped(null); setOnly(null); }
            seek(change);
          }}
          onText={(from, heading) => { showPop(from); setScoped(null); setOnly(null); seek(player.total); headingAt.current = heading; }}
          toolbar={<RecordTools search={openSearch} compare={spans.length < 2 ? null : (from) => {
            const right = Math.max(1, panelPlace);
            showPop(from);
            setCompare(true);
            compareTo(spans[right]!);
            compareFrom(spans[right - 1]!);
          }} />}
          actions={<>{opening}{brief}</>} />
        </div>
      )}
      {/* Focusable from a click only: after a click on the paper's margin the keys of the replay still work. */}
      <div tabIndex={-1} className={`rp-uzor ${styles.pop} ${palettes.palette}`} hidden={!popOpen} role="dialog" aria-modal={appearance ? undefined : "true"} aria-label={m.popTitle} data-rp-window="" data-compare={compare ? "on" : undefined} data-tint={tint ? "on" : undefined}
        data-text-only={textOnly ? "on" : undefined} data-look={held ? undefined : kinds.get(n)}
        onKeyDown={(e) => {
          // The app's "Postavke izgleda" lies over the window: Escape closes it, and Tab may reach it.
          if (appearanceOpen() && (e.key === "Tab" || e.key === "Escape")) return;
          if (e.key === "Tab") { keepFocusIn(e); return; }
          const typing = (e.target as Element).closest("input, select, textarea, [contenteditable]") !== null;
          // F, as the "Samo tekst" button: the sheet alone, and back. It is a plain function, so a key map can call it too.
          if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.altKey && !e.metaKey && !typing) { e.preventDefault(); e.stopPropagation(); (onTextOnly ?? toggleTextOnly)(); return; }
          if (e.key !== "Escape") return;
          // Escape closes a dialog first (its own key, ReplayDialog), then the drawer, then "Samo tekst", and only then the window.
          if (drawerOpen) closeDrawer();
          else if (without !== null || hunt !== null) { e.preventDefault(); e.stopPropagation(); exitAnalysis(); }
          else if (textOnly) setTextOnly(false);
          else closePop();
        }}>
        <TopBar work={work} review={review && <ReviewStatus caption={caption} seconds={typeof quick === "number" ? quick : null} count={review.length} total={player.total}
          onFull={() => {
            setQuick(0);
            setStoppedAt(null);
            setPeekAt(null);
            setPlaying(n < player.total);
            playRef.current?.focus({ preventScroll: true });
          }} />} compare={compare} onCompare={() => {
          const place = placeBefore.current;
          setCompare(!compare);
          resetComparison();
          if (place) {
            seek(place.n);
            setScoped(place.scoped);
            setOnly(place.only);
          }
          setPeekAt(null);
          setPlaying(false);
        }} note={[recordNotice, sample && quickReviewMessages.sample, target?.kind === "place" && start?.index === n && m.sessionApproximation].filter(Boolean).join(" ")}
          closeRef={closeRef} onClose={closePop} {...(leave === undefined ? {} : { exit: leave })} textOnly={textOnly} onTextOnly={toggleTextOnly}
          onPrevious={canReturn && !compare && !preview ? returnToPrevious : undefined}
          onSearch={() => openSearch()}
          onLook={openLook} />
      <div className={`${panelStyles.main} ${display.main}`}>
      <div className={compare ? display.pair : display.stageWrap}>
      {compare && <CompareControls spans={spans} first={pinned?.session ?? null} second={comparedSession}
        firstLabel={referenceLabel} secondLabel={atCheckpoint ? compareMessages.before(n) : compareMessages.change(comparedAt)} onFirst={compareFrom} onSecond={compareTo}
        chapters={comparedChapters} chapter={chosenChapter} onChapter={goToChapter}
        onlyChanged={onlyChanged} onOnlyChanged={(on) => {
          toDifference.current = on;
          jumped.current = null;
          setOnlyChanged(on);
          if (on && chosenChapter && !chosenChapter.changed) setChapterKey("");
        }}
        coverChanged={coverChanged} firstLater={referenceAt > comparedAt}
        gap={comparisonGap} reported={reported} level={comparedLevel} />}
      {compare && <section className={display.version} aria-label="Referentna verzija">
        <Stage stageRef={beforeRef} style={sheetStyle} previewLabel={referenceLabel}>
          {referenceNodes ? <Text whole zoom={zoom} {...pageFormat} omitted={omitted} caption={referenceLabel} hidden="Na lijevoj stranici je uklonjeno precrtano, a na desnoj je novo označeno bojom vrste promjene." highlights={differences?.left} onChange={jumpFromPanel} nodes={referenceNodes} touched={new Set(held ? [] : change?.blockIds ?? [])}
            sources={replaySources(referenceDocument)} notesAtFoot origins={new Map()} pasteNow={false} edits={new Map()} />
            : <p role="status">{t.unavailable}</p>}
        </Stage>
      </section>}
      <div className={compare ? display.version : display.single}>
      <Stage stageRef={stageRef} style={sheetStyle} {...(compare ? { previewLabel: comparedLabel } : left && without ? { previewLabel: withoutMessages.imagined(without.change) } : {})}>
          <Text whole={compare} zoom={zoom} {...pageFormat} playing={playing} onPaged={followShown} omitted={omitted} {...(compare ? { caption: comparedLabel } : {})} highlights={differences?.right} onChange={jumpFromPanel} nodes={peek && priorNodes !== null ? priorNodes : nodes} touched={new Set(n > 0 && !held && !peek ? change?.blockIds ?? [] : [])} sources={replaySources(peeking ? priorDocument : currentDocument)} origins={origins}
            notesAtFoot
            {...(marksShown && !compare && !peek && left === null ? { commented: comments.ranges } : {})}
            onOpenParagraph={openParagraph} openHint={(id) => dm.paragraphTitle(ordinal(id))}
            pasteNow={n > 0 && !held && !peek && change !== null && pasted(change.source)}
            edits={sheetEdits()}
            record={{ history: id => histories.get(id) ?? [], step: peek ? n - 1 : n }}
            {...(left !== null && places !== null ? { nodes: left, highlights: places, touched: new Set<string>(), origins: new Map<string, never>(), edits: new Map<string, never>(), pasteNow: false, onChange: undefined, onOpenParagraph: undefined, onPaged: undefined, record: undefined } : {})} />
      </Stage>
      {popOpen && without === null && !peek && <SelectionReplay key={n} stage={stageRef} nodes={nodes} histories={histories} at={n} pause={setPlaying}
        play={(indices, partial) => beginPortion("selection", partial ? "Odabir (djelomično)" : "Označeni tekst", indices)} />}
      {popOpen && playing && !follow && (
        <button type="button" className={display.follow} onClick={() => setFollow(true)}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
          {dm.follow}
        </button>
      )}
      </div>
      </div>
      <div id="tijek" className={display.aside} data-rp-drawer="" data-open={drawerOpen ? "" : undefined}>
        <Panel cell={cell} formulas={formulas} chart={chart} inserted={marked?.insert} facts={facts} here={here} goRef={goRef} canContinue={next !== null}
          onContinue={() => { setStoppedAt(null); if (playNext === null) setOnly(null); setPlaying(true); playRef.current?.focus(); }}
          current={held || n < 1 ? null : n} changes={allChanges} histories={histories} gaps={gaps} spans={spans}
          session={hereSession?.number ?? null} onlySession={only} playing={playing} ordinalAt={ordinalAt}
          peek={peeking} onPeek={showBefore} onJump={reveal(jumpFromPanel)} onRepeat={reveal(repeatChange)}
          onJumpSession={reveal(jumpTo)} onPlaySession={reveal(playSession)} bookmarks={bookmarks}
          texts={texts} groups={groups} kinds={kinds} filter={filter} onFilter={toggleKind} sent={sent} {...(chapterOf === undefined ? {} : { chapterOf })}
          onCopyLink={copyLink}
          close={drawerOpen && <button ref={drawerClose} type="button" className={panelStyles.icon} title={dm.drawerClose} onClick={closeDrawer}>
            <KindIcon name="close" /><span className="visually-hidden">{dm.drawerClose}</span></button>}>
          {placedDrawings.length > 0 && <DrawingsNow versions={placedDrawings} n={n} open={drawingsOpen} onToggle={setDrawingsOpen} />}
          {readable && replayCurrent && <button ref={earlierButton} type="button" className={panelStyles.small}
            aria-haspopup="dialog" onClick={() => {
              if (!replayCurrent()) return;
              setPlaying(false);
              setStoppedAt(null);
              setEarlier({ record, n, role: perspective });
            }}>{earlierMessages.open}</button>}
          {practice && <button type="button" className={panelStyles.small} aria-haspopup="dialog"
            onClick={() => { if (practiceCurrent()) openDialog("practice"); }}>{practiceMessages.open}</button>}
        </Panel>
      </div>
      {drawerOpen && <div className={display.drawerVeil} onClick={closeDrawer} />}
      </div>
      {hunt !== null && popOpen && (
        <Hunt key={hunt} reports={reports} history={histories.get(hunt) ?? []} ordinal={ordinal(hunt)} at={n} total={player.total}
          timeOf={(index) => {
            const span = spans.find((s) => index >= s.first && index <= s.last);
            const at = sessions.find((s) => s.number === span?.number);
            return at ? `${formatDateTimeHr(at.startedAt)}` : null;
          }}
          onShow={seek} onClose={exitAnalysis} />
      )}
      {left !== null && without !== null && popOpen && <WithoutBar key={without.change} hasText={left.some(node => nodeText(node).trim().length > 0)} change={without.change} onBack={exitAnalysis} />}
      <Deck row={(
          <MobileRow buttonRef={drawerButton} annotation={marked?.label ?? annotation} look={change === null || held ? null : kinds.get(n) ?? null} ordinal={marked?.ordinal ?? shownOrdinal} at={`${n} od ${player.total}`}
            chapter={marked ? chapterOf?.(marked.id) ?? null : shownId === null ? null : chapterOf?.(shownId) ?? null} open={drawerOpen} onOpen={() => setDrawerOpen(true)} />
        )} scope={scopeChip} onScope={() => openDialog("scope")} n={n} total={player.total} playing={playing} noSteps={steps.length === 0} playRef={playRef} onToggle={toggle}
        atFirst={n === steps[0]} atLast={n === steps[steps.length - 1]} canStepBack={prev !== null} canStepForward={next !== null}
        onFirst={() => seek(steps[0] ?? null)} onBack={() => seek(prev)} onForward={() => seek(next)} onLast={() => seek(steps[steps.length - 1] ?? null)}
        speed={shownSpeed} onSpeed={pickSpeed} onSettings={() => openDialog("settings")}
        repeating={loop !== null} {...(quick || player.total === 0 ? {} : { onRepeat: () => openDialog("repeat") })}
        track={<SessionBar marked={marked?.spoken} onTrackFocus={setTrackFocused} steps={trackSteps} kinds={kinds} spans={spans} n={n} total={player.total} held={held} session={hereSession} alone={alone}
          filter={filter} bookmarks={bookmarks.items} sent={sent} loop={loop} onSeek={jumpFromPanel} />}
        {...(spans.length === 0 ? {} : { lanesOpen, onLanes: () => setLanesOpen(!lanesOpen),
          lanes: <SessionRows steps={trackSteps} spans={spans} n={held ? 0 : n} session={hereSession} onPick={toSession} /> })} />
      {popOpen && dialogs}
      <p aria-live={marked && !marked.insert && trackFocused ? "off" : "polite"} role="status" className={styles.status}>
        <b>{m.sliderValue(n, player.total)}</b>
        {caption ? <> {caption}</> : <>
        {tag !== null && <>, {m.sourceLead} <span className={replayStyles.srcTag}>{tag}</span></>}
        {tag !== null && change && <> {eventMessages.level(evidenceOf(change))}</>}
        {here.length > 0 && <> <span className={replayStyles.srcTag}>{m.sourceGap}</span></>}
        <span className="visually-hidden"> {spoken}</span>
        </>}
      </p>
      <p aria-live="polite" className={note === "" ? "visually-hidden" : display.toast} data-rp-note="">{note}</p>
      </div>
      <RemovedFromWork record={record} shownOf={shownOf}
        onOpen={(button, index) => { showPop(button); setOnly(null); setScoped(null); seek(index); }} />
      {spans.length > 0 && <SessionPanel {...pageFormat} player={player} changes={allChanges} spans={spans} place={panel.place} onChoose={chooseSession} current={panel.current} groups={groups} kinds={kinds} histories={histories} texts={texts}
        paragraphs={paragraphTexts} chapterOf={chapterOf} onLocalPlay={() => setPlaying(false)} blocked={popOpen || dialog !== null || playing}
        exploring={expanded} onExplore={() => {
          const first = spans[0]?.first ?? 0;
          setPlaying(false);
          setOnly(null);
          setScoped(null);
          lastPreview.current = null;
          setCursor(null);
          setExploreAt(first);
          setDetailsOpen(false);
          setExpanded(!expanded);
          if (!expanded) requestAnimationFrame(() => {
            const heading = document.getElementById("rp-explore-title");
            heading?.focus({ preventScroll: true });
            heading?.scrollIntoView?.({ block: "start" });
          });
        }}
        onPlaySession={(from, place) => { showPop(from); playSession(spans[place]!.number); }}
        onOpen={(from, change) => { setDrawingsOpen(true); showPop(from); setScoped(null); setOnly(null); seek(change); }}
        onParagraph={(from, id, change) => { showPop(from); setScoped(null); setOnly(null); seek(change); openParagraph(id); }} />}
      {player.total > 0 && <Milestones player={player} spans={spans} texts={texts} sent={sent} submissions={submissions} sources={sourceLog}
        onOpen={(from, change) => { setDrawingsOpen(true); showPop(from); setScoped(null); setOnly(null); seek(change); }} />}
      {replayCurrent && <StepComparison record={record} current={replayCurrent} shownOf={shownOf}
        onOpen={(button, index) => { showPop(button); setOnly(null); setScoped(null); seek(index); }} />}
      <div id="rp-details" hidden={spans.length > 0 && !expanded}>
      {expanded && <StepNotes record={record} stepOf={stepOf} pinned={submitted !== null}><Explore anchors={currentWork ? { items: anchors, current: currentWork.current, list: reviewList, sheet: { total: comments.rows.length, unplaced: comments.rows.filter(row => !row.placed).length } } : undefined} changes={allChanges} histories={histories} gaps={gaps} spans={spans} bookmarks={bookmarks} initial={exploreAt} cursor={cursor} searchIndex={searchIndex} work={finishedWork} onSelection={followSelection}
        onClose={() => {
          setPlaying(false);
          setExpanded(false);
          document.querySelector<HTMLButtonElement>('[aria-controls="rp-details"]')?.focus();
        }}
        layerIndex={layers}
        onOpen={(button, index) => { showPop(button); setOnly(null); setScoped(null); seek(index); }} /></StepNotes>}
      <details className={`${exploreCss.more} ${styles.journal}`} open={spans.length === 0 || scoped !== null || detailsOpen}
        onToggle={(e) => { if (e.target !== e.currentTarget) return;
          setDetailsOpen(e.currentTarget.open);
          if (!e.currentTarget.open && !popOpen) setPlaying(false); }}>
      <summary>Detalji sesija i povijest odlomaka</summary>
      {sessionsCard}
      {/* The rest of the controls and notes, closed until asked for (Daniel 10. 12.: fewer frames). */}
      <div className={styles.folds}>
      {shownId !== null && !held && (
        // A paragraph the reader chose asks for its history, so the card comes open; otherwise it stays closed.
        <Fold id="replay-history" open={scoped !== null || detailsOpen} title={shownOrdinal === null ? t.historyTitleDeleted : fill(t.historyTitle, { k: shownOrdinal })}>
          {rows.length === 0 ? <p className={replayStyles.meta}>{t.historyNone}</p> : (
            <ol className={styles.versions} aria-labelledby="replay-history">
              {rows.map((row, i) => row.row === "gap"
                ? <li key={i} className={styles.breakNote}>{row.text}</li>
                : <li key={i}>
                  <div className={styles.stamp}>
                    <strong>{row.label}</strong>
                    <span><span className="visually-hidden">{t.historyOrigin} </span>{row.source}</span>
                    {historyLevel(levelOf(row.event))}
                  </div>
                  <div>
                    <p>{row.text}</p>
                    <small>{row.replacedBy === t.historyNotYet || row.replacedBy === t.historyInGap ? row.replacedBy : <>Zamjenjuje je {row.replacedBy}</>}</small>
                  </div>
                </li>)}
            </ol>
          )}
          <p className={replayStyles.meta}>{t.historyNote}</p>
        </Fold>
      )}
      <Fold id="rp-more" title={m.moreTitle}>
      <div className={stack.stack}>
      {player.total > 0 && <div className={styles.ctl}>
        <button type="button" className="btn secondary" aria-describedby="rp-caption-hint" onClick={event => {
          showPop(event.currentTarget);
          setScoped(null);
          setOnly(null);
          seek(1);
          setQuickSpeed(1);
          setQuick("captions");
          setPlaying(!gaps.some(gap => gap.beforeIndex === 1));
        }}>{quickReviewMessages.captions}</button>
        <span id="rp-caption-hint" className={replayStyles.meta}>{quickReviewMessages.captionHint}</span>
      </div>}
      <div className={styles.ctl}>
        <button type="button" className={"btn secondary"} disabled={prev === null} onClick={(e) => { showPop(e.currentTarget); seek(prev); }}>{m.previous}</button>
        <button type="button" className={"btn secondary"} disabled={next === null} onClick={(e) => { showPop(e.currentTarget); seek(next); }}>{m.next}</button>
        <label className={page.inline}><span className="lbl">{m.jump}</span>
          {spans.length === 0 ? (
            <select className="input" disabled aria-describedby="rp-jump-note" value="">
              <option value="">{m.jumpUnavailable}</option>
            </select>
          ) : (
            <select className="input" value="" onChange={(e) => { if (e.currentTarget.value !== "") { openSession(e.currentTarget, Number(e.currentTarget.value)); } }}>
              <option value="">{m.jumpChoose}</option>
              {spans.map((s) => <option key={s.number} value={s.number}>{m.jumpOption(s.number, sessionDate(s.startedAt))}</option>)}
            </select>
          )}
        </label>
      </div>
      {spans.length === 0 && <p id="rp-jump-note" className={replayStyles.meta}>{m.jumpNote}</p>}
      <p className={replayStyles.meta}>{m.keys}</p>
      {spans.length > 0 && <p className={replayStyles.meta}>{m.markersNote(spans.map((s) => `${m.markerLabel(s.number)} (${s.first})`).join(", "))}</p>}
      </div>
      </Fold>

      <Fold id="replay-scope" title={t.scopeTitle}>
        <div className={replayStyles.row}>
          <SegmentedControl slide label={t.scopeTitle} value={scoped === null ? "whole" : "one"}
            options={[{ value: "whole", label: t.scopeWhole }, { value: "one", label: t.scopeOne }]}
            onChange={(v) => { if (v === "whole") choose(null); else choose(listed(change?.blockIds[0]) ?? finalNodes[0]?.id ?? null); }} />
          <label className={replayStyles.meta} htmlFor="replay-paragraph">{t.paragraph}</label>
          <select id="replay-paragraph" className={replayStyles.select} value={scoped ?? ""} disabled={scoped === null} onChange={(e) => choose(e.currentTarget.value)}>
            {finalNodes.map((node, i) => <option key={node.id} value={node.id}>{paragraphOption(i + 1, node)}</option>)}
            {deleted.map((id) => <option key={id} value={id}>{deletedOption(player.paragraphHistory(id))}</option>)}
          </select>
        </div>
        <p className={replayStyles.meta}>{t.scopeNote}</p>
        {steps.length === 0 && <p className={replayStyles.meta}>{t.scopeNone}</p>}
      </Fold>
      {spans.length > 0 && (
        <Fold id="replay-sessions" title={m.sessionsTitle}>
          <p className={replayStyles.meta}>{m.sessionsIntro}</p>
          <ul className={replayStyles.gapList}>{spans.map((s) => (
            <li key={s.number}>
              <span>{m.sessionRow(s.number, sessionDate(s.startedAt), `${m.sessionLength(sessionMinutes(s))}, ${m.sessionChanges(s.first, s.last)}`)}</span>
              <button type="button" className="btn secondary" aria-current={hereSession?.number === s.number ? "true" : undefined}
                onClick={(e) => openSession(e.currentTarget, s.number)}>{m.sessionGo(s.number)}</button>
            </li>
          ))}</ul>
          <p className={replayStyles.meta}>{m.timeNote}</p>
        </Fold>
      )}
      {gaps.length > 0 && (
        <Fold id="replay-gaps" title={gaps.length === 1 ? t.gapTitle : t.gapsTitle}>
          <ul className={replayStyles.gapList}>{gaps.map((g) => {
            const words = gapWords(g.gap, g.beforeIndex);
            return (
              <li key={`${g.gap}-${g.beforeIndex}`}><span>{words.text}</span>
                {words.target !== null && words.target >= 1 && (
                  <button type="button" className={"btn secondary"} onClick={(e) => { showPop(e.currentTarget); setScoped(null); seek(words.target); }}>{fill(t.goTo, { n: words.target })}</button>
                )}
              </li>
            );
          })}</ul>
        </Fold>
      )}
      </div>
      </details>
      </div>
      {/* Announce changes even when the record and its timeline are collapsed. */}
      <p aria-live="polite" className="visually-hidden" data-said="">{popOpen ? "" : said}</p>
      <div className={styles.folds}>
        <Story player={record} sessions={sessions} work={work}
          chronology={!sample && replayCurrent ? { entries: player.entries, sources: sourceLog, shownOf, submissions, sent,
            documentId: currentWork?.target.role === perspective ? currentWork?.target.documentId : undefined, current: replayCurrent } : undefined}
          onOpen={(from, change) => { setDrawingsOpen(true); showPop(from); setScoped(null); setOnly(null); seek(change); }}>
          <Fold id="rp-timeline" title={tm.timeline}>
            {rail}
            {n > 0 && <button type="button" className={styles.openChange} onClick={(e) => showPop(e.currentTarget)}>{tm.timelineOpen(n)}<LinkArrow /></button>}
          </Fold>
        </Story>
        {drawings.read !== null && (drawings.read.kind === "failed" || placedDrawings.length > 0) && (
          <Fold id="rp-drawings" title={drawingVersionsMessages.title}>
            <DrawingVersions read={drawings.read} versions={placedDrawings} n={n} onRetry={drawings.retry}
              onOpen={(from, change) => { setDrawingsOpen(true); showPop(from); setScoped(null); setOnly(null); seek(change); }} />
          </Fold>
        )}
        <RecordLimits>
          <div ref={setLimits} />
          {received && <p>{complete ? m.completeUntil(formatDateTimeHr(complete)) : m.received(formatDateTimeHr(received))}</p>}
          {!perspective && (intro !== undefined || boundary) && <p>{intro}{intro && boundary && " "}{boundary}</p>}
          {spans.length > 0 && <p>{madeMessages.derived}</p>}
        </RecordLimits>
      </div>
    </div>
    {openings}
  </>);
}

/** N-09 page: the shared page frame, the state of the reading, the player (controls card, sheet, history, scope) and the foot line. */
type ReplayPageProps = { documentId: string; session: SessionMark | null; workHref: string };

export default function ReplayPage(props: ReplayPageProps) {
  // R-153: the player and the separately read work heading belong to one session only.
  return <TeacherReplay key={JSON.stringify([props.documentId, props.session?.tag])} {...props} />;
}

function TeacherReplay({ documentId, session, workHref }: ReplayPageProps) {
  const entry = useReplayEntry(workHref, "teacher");
  const scope = positionScope(session?.tag, "teacher", documentId, entry.submittedRevision);
  const { outcome, retry: reload, current, denyReceipt } = useReplay(documentId, session, entry.submittedRevision === undefined
    ? undefined : { role: "teacher", revision: entry.submittedRevision });
  const format = usePageShape(documentId, entry.submittedRevision, current);
  const pasteAbove = usePasteThreshold(documentId, outcome.kind === "ok", current);
  const withheld = useRecordWithheld(documentId, outcome.kind === "notFound");
  // F4-NAS-R12: the student, the kind of work and the assignment's title under the heading.
  const { readCrumb, readHistory } = useWorkReading();
  const heading = useTaskCrumb(documentId, readCrumb);
  const crumb = outcome.kind === "ok" ? heading : undefined;
  const submissions = useSubmissions(readHistory, documentId, outcome.kind === "ok", current);
  const { record, retry } = useReplayRecordState(documentId, current, reload);
  const state = outcome.kind === "signedOut" ? null : recordStateText(record);
  let body: ReactNode;
  // R-203: neither the first page nor the player may flash before an unreadable verdict.
  if ((outcome.kind === "loading" || outcome.kind === "ok") && record === undefined) body = <ReplayLoading label={m.loading} />;
  else if ((outcome.kind === "loading" || outcome.kind === "ok") && record === null) body = <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={retry} />;
  else if (outcome.kind === "loading") body = <ReplayLoading label={m.loading} beginning={outcome.beginning} checking={outcome.checking} {...(format && { format })} />;
  else if (outcome.kind === "ok") {
    const { player, sessions } = outcome;
    body = player.total === 0 && !player.entries.some((e) => e.entry === "gap")
      ? <EmptyReplay {...(format && { format })} />
      : (
        <>
          <SessionContext key={JSON.stringify([documentId, scope])} documentId={documentId} sessions={sessions} own={false} current={current}
            later={player.entries.some(e => e.entry === "gap" && e.gap === "starts_later")}>
            <N09Player recordNotice={state} documentId={documentId} replayCurrent={current} denyReceipt={denyReceipt} currentWork={{ target: { role: "teacher", documentId }, current }} key={JSON.stringify([documentId, entry.target, scope, player.total])} positionKey={scope} positionSession={session} target={entry.target} player={player} sessions={sessions} perspective="teacher" format={format}
            pasteAbove={pasteAbove} submitted={entry.submittedRevision ?? null} submissions={submissions} work={crumb ?? null}
            exit={{ href: entry.backHref, label: entry.label ?? m.backToWork }}
              views={<nav className={styles.views} aria-label="Prikazi rada">
                <a href="#rp-title" aria-current="page">{m.title}</a>
                <a href={workHref + "?prikaz=mentorski&alat=kriteriji"}>Kriteriji rada</a>
              </nav>} />
          </SessionContext>
          <p className="meta">{m.foot}</p>
        </>
      );
  } else if (outcome.kind === "unavailable" || outcome.kind === "damaged") body = <PageState kind="error" text={noReplayWords(outcome, m.error)} retryLabel={m.retry} onRetry={retry} />;
  else if (outcome.kind === "signedOut") body = <PageState kind="empty" text={t.signedOut} />;
  else if (withheld === null) body = <ReplayLoading label={m.loading} />;
  else body = <PageState kind="empty" text={withheld ? m.withheld : t.notFound} />;
  // R-203: said above the record, in the words the student reads. Nothing of an unreadable record is shown.
  if (state) body = <><p role="status" data-record-state="">{state}</p>{holdReplay(record, outcome) ? null : body}</>;
  if (outcome.kind === "ok" && ((outcome.sessions.length && outcome.player.total > 0) || (outcome.player.total === 0 && !outcome.player.entries.some(e => e.entry === "gap")))) {
    return <div className={styles.overviewPage}>
      <header>
        <a className={styles.crumb} href={entry.backHref}><LinkArrow />{entry.label ?? crumb ?? m.backToWork}</a>
        <h1 id="rp-title">{m.title}</h1>
        {crumb && entry.label && <p className="visually-hidden">{crumb}</p>}
      </header>
      {body}
    </div>;
  }
  return <PageFrame title={m.title} lede={crumb} back={{ href: entry.backHref, label: entry.label ?? m.backToWork }}>{body}</PageFrame>;
}
