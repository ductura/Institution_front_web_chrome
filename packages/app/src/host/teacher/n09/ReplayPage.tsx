"use client";

import { PageFrame, PageState, reducedMotion, SegmentedControl } from "@ductura/ui";
// The editor's serif, so the sheet's text is the editor's (Daniel 10. 12.).
import "@ductura/ui/editor-fonts.css";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { positionScope, useReplayPosition } from "./useReplayPosition";
import type { SessionMark } from "@/client/session-marks";
import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";
import { displayMessages as dm } from "./display.messages.hr";
import { appearanceOpen, openAppearance, useAppearanceOpen, useReplayDisplay } from "./display";
import { changesBetween, numberHighlights } from "./compare-numbers";
import { changeLink } from "./copy-link";
import { shownRecord } from "./shown-record";
import { kindRuns, lookKinds, type LookKind } from "./kinds";
import { KindIcon } from "./KindIcon";
import { LinkDialog, RepeatDialog } from "./PartDialogs";
import type { PaperFormat } from "./paper-format";
import { SessionBar, SessionRows, type Loop } from "./SessionBar";
import { Settings } from "./Settings";
import { Explore } from "./Explore";
import exploreCss from "./Explore.module.css";
import { sessionColors } from "../session-colors";
import { Tracks } from "./Tracks";
import { MobileRow } from "./MobileRow";
import { ParagraphDialog } from "./ParagraphDialog";
import display from "./Display.module.css";
import palettes from "./Palette.module.css";
import { useReplay } from "@/components/replay/ReplayView";
import replayStyles from "@/components/replay/ReplayView.module.css";
import {
  annotationLabel, editOf, deletedOption, deletedParagraphs, describeChange, fill, gapWords, historyRows, nodeText, paragraphEdits, paragraphOption, replayBlocks,
  replaySources, stepsOf, type ChangePart, type ParagraphEdit,
} from "@/components/replay/replay-view";
import type { DocumentNode, DocumentNodeV3 } from "@/domain/document";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { replayStart } from "./start";
import type { ReplayTarget } from "./entry";
import { useReplayEntry } from "./useReplayEntry";
import { usePasteThreshold } from "./usePasteThreshold";
import { comparePages, comparisonBeat } from "./comparison";
import { QuickReview, ReviewStatus } from "./QuickReview";
import { useQuickClock } from "./quick-clock";
import { readingBeat, schedule } from "./quick-timing";
import { quickEvents } from "./quick-events";
import { SelectionReplay } from "./SelectionReplay";
import { chaptersOf, type Portion } from "./portions";
import { kindMessages as km, n09Messages as m, trackMessages as tm } from "./messages.hr";
import type { ReplaySession } from "@/client/replay";

import {
  type PlaybackMode, DEFAULT_SPEED, followingStep, keyAction, playable, precedingStep, sessionAt, sessionDate, sessionMinutes, sessionSpans, sourceTag, stepDelay, stepsIn,
  type Speed,
  PARAGRAPH_SELECTOR,
} from "./model";
import { Help } from "./Help";
import { Search } from "./SearchDialog";
import { buildSearchIndex } from "./search";
import { advance, bigPastes, bigPiece, cutAt, historiesOf, markPercent, marksOf, railMarksOf, pasted, playFrom, sessionPieces, sessionShare } from "./video";
import { newParagraphs } from "./new-paragraph";
import { originsAt, originsBefore } from "./sheet";
import { ReplayLoading } from "./ReplayBeginning";
import { Stage, Text } from "./Stage";
import { Deck } from "./Deck";
import { V5Timeline } from "./V5Timeline";
import { Rail } from "./Rail";
import { Panel } from "./Panel";
import { TopBar } from "./TopBar";
import { useBookmarks } from "./bookmarks";
import { changeTexts, groupChanges, groupIndexAt, type ChangeGroup } from "./panel-model";
import { PAUSE_PATH, PLAY_PATH } from "./icons";
import panelStyles from "./Panel.module.css";
import { markFacts } from "./summary";
import { wholeWords } from "./whole-word";
import styles from "./Replay.module.css";
import "./uzor/stil.ograden.css";
import { workPageStyles as page } from "../n07/WorkPage";
import stack from "../work/card-stack.module.css";
import { useTaskCrumb } from "../n06/task-context";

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

const ordinalIn =(nodes: readonly DocumentNodeV3[] | null, id: string): number | null => {
  const i = nodes?.findIndex((node) => node.id === id) ?? -1;
  return i < 0 ? null : i + 1;
};

/**
 * The player over one verified record; `n` is the change shown (from 1; 0 only for a record with gaps and no change).
 * `pasteAbove` is the faculty's threshold of a large paste as the process summary gives it, or null when it was not read.
 */
export function N09Player({ player: record, positionKey = null, positionSession = null, sessions = NO_SESSIONS, target = null, intro, pasteAbove = null, submitted = null, paper = null, work = null, onBookmark, onTextOnly, onParagraph }: {
  positionSession?: SessionMark | null; positionKey?: string | null; player: Player; sessions?: readonly ReplaySession[]; target?: ReplayTarget | null; intro?: string; pasteAbove?: number | null;
  /** The number of the submitted version the record is pinned to and ends with; null for a work still being written. */
  submitted?: number | null;
  /** The work the page names under its own heading; the window says it in its bar. */
  work?: string | null;
  /** The font, size and line spacing of the assignment's format rules, when the page read them. */
  paper?: PaperFormat | null;
  /** REP-4: the keys B and F and Enter on a paragraph ask the page for these; with none given the key does nothing. */
  onBookmark?: () => void; onTextOnly?: () => void; onParagraph?: (blockId: string) => void;}) {
  // From here on every number is a shown change; only the link, the place kept for this tab and what opened the page name the
  // record's own steps.
  const { player, shownOf, stepOf } = useMemo(() => shownRecord(record, sessions), [record, sessions]);
  const allChanges = useMemo(() => player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : [])), [player]);
  const spans = useMemo(() => sessionSpans(sessions, allChanges), [sessions, allChanges]);
  // One initial seek per entry. A subsequent summary read or manual navigation must never rewind playback.
  const [start] = useState(() => {
    const steps = record.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
    const found = replayStart(target, steps, sessionSpans(sessions, steps));
    return found === null ? null : { ...found, index: shownOf(found.index) };
  });
  const [n, setN] = useState(start?.index ?? player.total);
  const [portion, setPortion] = useState<Portion | null>(null);
  const [quick, setQuick] = useState(0);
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
  const savedStep = useReplayPosition(positionKey, record.total, popOpen && !quick, n === player.total ? record.total : stepOf(n), positionSession);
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
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [linkHref, setLinkHref] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const dialogFrom = useRef<HTMLElement | null>(null);
  const repeatRef = useRef<HTMLButtonElement>(null);
  const appearance = useAppearanceOpen();
  useEffect(() => {
    if (note === "") return;
    const timer = setTimeout(() => setNote(""), 4000);
    return () => clearTimeout(timer);
  }, [note]);
  // REP-4: the search and the help are dialogs of their own over the window; one at a time.
  const [dialog, setDialog] = useState<"search" | "help" | null>(null);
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
  const deleted = useMemo(() => deletedParagraphs(
    allChanges, new Set(finalNodes.map((node) => node.id)),
  ), [allChanges, finalNodes]);
  const chapters = useMemo(() => chaptersOf(finalNodes), [finalNodes]);
  const scopeOptions = useMemo(() => (
    <>
      <option value="">{m.scopeChipWhole}</option>
      {chapters.length > 0 && <optgroup label="Poglavlja">
        {chapters.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
      </optgroup>}
      {spans.map((s) => <option key={s.number} value={`s:${s.number}`}>{m.lanePlay(s.number)}</option>)}
      {finalNodes.map((node, i) => <option key={`p:${node.id}`} value={`p:${node.id}`}>{paragraphOption(i + 1, node)}</option>)}
      {deleted.map((id) => <option key={`p:${id}`} value={`p:${id}`}>{deletedOption(player.paragraphHistory(id))}</option>)}
    </>
  ), [chapters, spans, finalNodes, deleted, player]);
  const onlySpan = useMemo(() => spans.find((s) => s.number === only) ?? null, [spans, only]);
  const wholeSteps = useMemo(() => playable(stepsOf(player.total, null)), [player]);
  const steps = useMemo(
    () => portion?.steps ?? (scoped === null ? wholeSteps : playable(stepsOf(player.total, player.paragraphHistory(scoped)))),
    [portion, player, scoped, wholeSteps],
  );
  const playSteps = useMemo(() => stepsIn(steps, onlySpan), [steps, onlySpan]);
  // A session played alone waits one step before its first change. For a later session that step is the last change of
  // the session before it: the sheet is then shown as that session found it, with no change marked on it and none said,
  // so a change of the session before is never shown as the session's own.
  const held = portion?.baseline === n || (onlySpan !== null && n === onlySpan.first - 1);
  // The cards name that session already, not the one before it.
  const hereSession = held ? onlySpan : sessionAt(spans, n);
  const place = Math.max(0, steps.reduce((p, s, i) => (s <= n ? i : p), 0));

  // ED-REPRODUKCIJA-VIDEO: the paragraph histories are read once; the marks are the pastes and the larger deletions.
  const histories = useMemo(() => historiesOf(allChanges, player.paragraphHistory), [allChanges, player]);
  const marks = useMemo(() => marksOf(histories), [histories]);
  // One reading of the kinds for the list, the track, the phone's row and the paper, so they can never differ.
  const texts = useMemo(() => changeTexts(histories), [histories]);
  const paragraphs = useMemo(() => newParagraphs(allChanges, texts, player), [allChanges, texts, player]);
  const groups = useMemo(() => groupChanges(allChanges, texts, spans, paragraphs), [allChanges, texts, spans, paragraphs]);
  const kinds = useMemo(() => lookKinds(allChanges, texts, paragraphs), [allChanges, texts, paragraphs]);
  const runs = useMemo(() => kindRuns(kinds), [kinds]);
  const chapterOf = useMemo(() => {
    if (chapters.length === 0) return undefined;
    // The chapters come in the order of the document, so the last one that holds a paragraph is the nearest heading above it.
    const names = new Map<string, string>(finalNodes.map((node) => [node.id, km.beforeChapters]));
    for (const chapter of chapters) for (const id of chapter.ids) names.set(id, chapter.label);
    return (id: string) => names.get(id) ?? null;
  }, [chapters, finalNodes]);
  // Pause and jump on the same marks the reader sees (including replacements).
  const markList = useMemo(() => {
    const visible = new Set(steps);
    return railMarksOf(histories, allChanges).map((mark) => mark.index).filter((index) => visible.has(index));
  }, [histories, allChanges, steps]);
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
  const [expanded, setExpanded] = useState(start?.paragraph != null);
  const [laneWidth, setLaneWidth] = useState(0);
  useEffect(() => {
    const resized = () => setLaneWidth(window.innerWidth);
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  }, []);
  useEffect(() => () => { dragStop.current?.(); }, []);
  // Follow the actual end of the written prefix. Short lines start at the left
  // margin, then the paper travels left under the caret as the record grows.
  useLayoutEffect(() => {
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
  }, [n, laneWords, laneWidth, expanded, detailsOpen, held, popOpen]);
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
  const [pinned, setPinned] = useState<{
    label: string; document: typeof priorDocument; blocks: typeof priorNodes; at: number;
  } | null>(null);
  const [comparisonSpeed, setComparisonSpeed] = useState<Speed>(1);
  const referenceNodes = pinned !== null ? pinned.blocks : held || n === 0 ? nodes : priorNodes;
  const comparedNodes = peeking ? priorNodes : nodes;
  // The step each page of the comparison stands at; the numbers in the text come from the changes between the two.
  const referenceAt = pinned?.at ?? (held || n === 0 ? n : n - 1);
  const comparedAt = peeking ? n - 1 : n;
  const differences = useMemo(() => {
    if (!compare || !referenceNodes || !comparedNodes) return null;
    const pages = comparePages(referenceNodes, comparedNodes);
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
  }, [compare, referenceNodes, comparedNodes, histories, groups, kinds, referenceAt, comparedAt]);
  const next = followingStep(steps, n);
  // Where playback goes on to: inside the session that plays alone, or through the whole work.
  const playNext = followingStep(playSteps, n);
  // Only the whole work can pause between sessions. A gap isn't a session:
  // show the checkpoint even in a fast batch, then keep playing.
  const sessionStops = useMemo(() => {
    if (portion || !pauseBetweenSessions || !popOpen || scoped !== null || onlySpan || repeatEnd !== null || loop !== null) return null;
    return new Set(spans.slice(0, -1).map(s => s.last));
  }, [portion, pauseBetweenSessions, popOpen, scoped, onlySpan, repeatEnd, loop, spans]);
  // Where a part starts over: before its first change, or on it when the record resumes there from another checked state.
  const loopStart = loop === null ? 0 : gaps.some((g) => g.gap === "resumed" && g.beforeIndex === loop.from) ? loop.from : loop.from - 1;
  const boundaries = useMemo(() => {
    const indices = new Set(gaps.map(g => g.beforeIndex));
    if (pauseAtMarks || mode !== "steady") for (const index of markAt) indices.add(index);
    sessionStops?.forEach(index => indices.add(index));
    return indices;
  }, [gaps, pauseAtMarks, mode, markAt, sessionStops]);
  const review = useMemo(() => {
    if (!quick) return null;
    const required = new Set(gaps.map(g => g.beforeIndex));
    sessionStops?.forEach(index => required.add(index));
    if (pauseAtMarks) markAt.forEach(index => required.add(index));
    return schedule(player.total, quick, quickEvents(allChanges, histories), spans.map(s => s.last), required);
  }, [quick, gaps, sessionStops, pauseAtMarks, markAt, player.total, allChanges, histories, spans]);
  const clock = useQuickClock(review, n, quickSpeed, playing, pauseAtMarks ? markAt : null, sessionStops,
    setN, setPlaying, setStoppedAt);
  useEffect(() => {
    if (!playing || review) return;
    // The part is read to its end, rests for a moment and starts over.
    if (loop !== null && n >= loop.to) {
      if (loopStart >= loop.to) { setPlaying(false); return; }
      const again = setTimeout(() => setN(loopStart), 900);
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
      else if (sessionStops?.has(to)) setPlaying(false);
    }, tick);
    return () => clearTimeout(timer);
  }, [review, change, playing, popOpen, playNext, mode, speed, compare, comparisonSpeed, touchedHistories, playSteps, n, pauseAtMarks, markAt, repeatEnd, loop, loopStart, sessionStops, boundaries]);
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
  const [legendOpen, setLegendOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const settingsRef = useRef<HTMLButtonElement>(null);
  const closeLegend = () => {
    setLegendOpen(false);
    // The key opened from the settings has no button in sight to go back to.
    const key = legendRef.current;
    (settings || key === null || key.closest("[hidden]") !== null ? settingsRef.current : key)?.focus();
  };
  // While the key is open the focus stays in it: "Nastavi" is behind it, and Enter there would play instead of closing.
  useEffect(() => {
    // No open dialog (a paragraph's changes, the settings, the key) has its focus taken.
    if (stoppedAt !== null && stoppedAt === n && !legendOpen && !repeatOpen && linkHref === null && !appearanceOpen() && paragraphId === null) goRef.current?.focus();
    // The dialogs are read, not followed: closing one gives the focus back to what opened it.
  }, [stoppedAt, n]);
  // The window's sheet follows the writing by itself (Daniel 11. 12.). The sheet's own region is the only thing
  // that scrolls; it moves only when the place written at leaves a calm band, so the page does not twitch at every key.
  const beforeRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const legendRef = useRef<HTMLButtonElement>(null);
  const [popEl, setPopEl] = useState<HTMLDivElement | null>(null);
  // How the window is shown (REP-5): the text size is kept in this browser; the sheet's paper is the shared sheet theme and the
  // frame follows the app's own theme.
  const { tint, setTint, zoom, setZoom, textOnly, setTextOnly, toggleTextOnly } = useReplayDisplay();
  const [paragraphId, setParagraphId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const drawerFrom = useRef<HTMLButtonElement | null>(null);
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
    const from = drawerFrom.current;
    drawerFrom.current = null;
    (from?.isConnected ? from : drawerButton.current)?.focus();
  };
  const paragraphFrom = useRef<HTMLElement | null>(null);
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
  }, [nodes === null]);
  // "Samo tekst" has no panel to open a drawer from.
  useEffect(() => { if (textOnly) setDrawerOpen(false); }, [textOnly]);
  useEffect(() => {
    if (!popOpen) return;
    const stage = stageRef.current;
    if (stage === null) return;
    if (!follow) return;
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
  }, [popOpen, n, playing, follow, compare]);

  // Align by block identity rather than by a percentage of two different page lengths.
  useEffect(() => {
    const before = beforeRef.current;
    const after = stageRef.current;
    if (!compare || !before || !after || !follow) return;
    const align = () => {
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
    align();
    after.addEventListener("scroll", align);
    return () => after.removeEventListener("scroll", align);
  }, [compare, n, pinned, follow, zoom, peeking]);

  const shownId = scoped ?? change?.blockIds[0] ?? null;
  const shownHistory = useMemo(() => (shownId === null ? null : player.paragraphHistory(shownId)), [player, shownId]);

  // REP-3: the paragraph's number after change `index` (or before it, for a paragraph that change removed).
  // Stable across steps (it depends on the player only), so the panel's cache of numbers is not cleared on every step.
  const ordinalAt = useCallback(
    (index: number, id: string) => ordinalIn(replayBlocks(player.documentAt(index)), id) ?? ordinalIn(replayBlocks(player.documentBefore(index)), id),
    [player],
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
    if (popOpen) (playRef.current?.disabled ? closeRef : playRef).current?.focus();
  }, [popOpen]);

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
  const referenceLabel = pinned?.label ?? (n === 0 || held ? "Početno stanje" : "Prije promjene " + n);
  const referenceDocument = pinned !== null ? pinned.document : held || n === 0 ? currentDocument : priorDocument;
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
    return entry?.entry === "change" ? [{ ordinal: ordinal(id), removed: entry.removed, inserted: entry.inserted }] : [];
  });
  const shownNode = nodes.find((node) => node.id === shownId);
  const rows = shownHistory === null ? [] : historyRows(shownHistory, n, shownNode === undefined ? null : nodeText(shownNode));
  const shownOrdinal = shownId === null ? null : ordinal(shownId);
  const here = gaps.filter((g) => g.beforeIndex === n || (g.beforeIndex === n + 1 && (g.gap === "not_resumed" || n === 0)));
  const annotation = change === null || held ? null : annotationLabel(change);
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
  const openSearch = (from: HTMLElement | null = document.activeElement instanceof HTMLElement ? document.activeElement : null) => { setPlaying(false); searchFrom.current = from; setDialog("search"); };
  const openHelp = () => { setPlaying(false); setDialog("help"); };
  const jumpFromSearch = (to: number) => { setScoped(null); showPop(searchFrom.current); seek(to); };
  const seek = (to: number | null) => {
    clock.current = null;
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
    setN(gaps.some((g) => g.gap === "resumed" && g.beforeIndex === span.first) ? span.first : span.first - 1);
    setPlaying(true);
  };
  // The large button plays the whole work: it stops whatever plays, and from a stop it goes on through the work.
  const toggle = () => {
    setPeekAt(null);
    setStoppedAt(null);
    if (playing) { setPlaying(false); return; }
    // Normal playback replaces a group's "Ponovi": it no longer stops at the group's end.
    setRepeatEnd(null);
    setOnly(null);
    if (loop !== null) {
      if (n >= loop.to || n < loopStart) setN(loopStart);
      setPlaying(true);
      return;
    }
    // From the end the work plays again from the empty sheet, before the first change.
    if (next === null && steps[0] !== undefined) setN(quick ? 1 : !portion && scoped === null ? 0 : steps[0]);
    setPlaying(true);
  };
  const prev = precedingStep(steps, n);
  // From the very start again: the whole of what is chosen plays once more from before its first change.
  const restart = () => {
    setLoop(null);
    setPeekAt(null);
    setStoppedAt(null);
    setRepeatEnd(null);
    setOnly(null);
    clock.current = null;
    setN(quick ? 1 : !portion && scoped === null ? 0 : steps[0] ?? 0);
    setPlaying(steps.length > 0);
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
    if ((e.target as Element).closest("[data-tracks]")) return;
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
  const spoken = change === null ? t.startLive : held ? "" : describeChange(n, change.kind, parts, change);

  const percent = steps.length <= 1 ? 0 : Math.round((place / (steps.length - 1)) * 100);
  const shownMark = held ? null : marks.find((mark) => mark.index === n) ?? null;
  const facts = shownMark === null ? null : markFacts(shownMark, histories, finalNodes);
  const dialogOpen = legendOpen || repeatOpen || linkHref !== null || paragraphId !== null;
  // A dialog gives the focus back to what opened it: a paragraph's to the paragraph, the repeat and the link to their buttons.
  const closePart = () => { setRepeatOpen(false); setLinkHref(null); dialogFrom.current?.focus(); };
  const openRepeat = (from: HTMLElement | null) => { setPlaying(false); dialogFrom.current = from; setRepeatOpen(true); };
  const repeatPart = (part: Loop | null) => {
    if (part !== null) {
      setScoped(null);
      setOnly(null);
      seek(gaps.some((g) => g.gap === "resumed" && g.beforeIndex === part.from) ? part.from : part.from - 1);
      setPlaying(true);
    }
    setLoop(part);
    closePart();
  };
  // The link is this page's own address with the change's number: whoever opens it goes through the same check as here.
  const copyLink = (from: HTMLElement) => {
    if (n < 1 || held) return;
    const href = changeLink(window.location, stepOf(n));
    const byHand = () => { setPlaying(false); dialogFrom.current = from; setLinkHref(href); };
    if (navigator.clipboard === undefined) { byHand(); return; }
    navigator.clipboard.writeText(href).then(() => setNote(tm.copied), byHand);
  };
  const openLook = () => { setPlaying(false); openAppearance(); };
  const closeParagraph = () => { setParagraphId(null); paragraphFrom.current?.focus(); };
  // A click or Enter on a paragraph of the sheet: its changes (a plain function, so a key map can call it as well).
  const openParagraph = (id: string) => {
    setPlaying(false);
    paragraphFrom.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setParagraphId(id);
  };
  const paragraphNode = paragraphId === null ? null : (peeking ? priorNodes : nodes)?.find((node) => node.id === paragraphId);
  const paragraphHistory = paragraphId === null ? [] : histories.get(paragraphId) ?? [];
  const paragraphChanges = paragraphHistory.flatMap((e) =>
    e.entry === "change" ? [{ index: e.index, removed: e.removed, inserted: e.inserted, pasted: pasted(e.source), annotation: annotationLabel(e) }] : []);
  // Tab stays in the open window (WCAG 2.4.3): from its last control it goes to the first, and back.
  const keepFocusIn = (e: KeyboardEvent<HTMLElement>) => {
    const within = [...e.currentTarget.querySelectorAll<HTMLElement>("button, input, select, [tabindex]:not([tabindex='-1'])")]
      .filter((el) => !el.hasAttribute("disabled") && el.closest("[hidden]") === null);
    // While a dialog is open (the key, "Aa", "Prati promjene"), only its own controls take focus.
    const dialog = e.currentTarget.querySelector("[data-rp-dialog]") ??
      (drawerOpen && drawerClose.current?.getClientRects().length ? e.currentTarget.querySelector("[data-rp-drawer]") : null);
    const scope = dialog !== null ? within.filter((el) => dialog.contains(el)) : within;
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
  const closePop = () => {
    setQuick(0);
    setLoop(null);
    setCompare(false);
    setPinned(null);
    setPortion(null);
    setOnly(null);
    revealStep(held && onlySpan ? onlySpan.first : n || spans[0]?.first || 1);
    setPlaying(false); setLegendOpen(false); setDrawerOpen(false); setPopOpen(false);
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
  const beginPortion = (value: string, label: string, indices: number[]) => {
    const first = indices[0];
    const baseline = first === undefined || gaps.some(g => g.gap === "resumed" && g.beforeIndex === first) ? null : first - 1;
    seek(null);
    setLoop(null);
    setOnly(null);
    setQuick(0);
    setParagraphScope(null);
    setPortion({ value, label, baseline, steps: baseline === null ? indices : [baseline, ...indices] });
    setN(baseline ?? first ?? player.total);
    setPlaying(first !== undefined);
    setSaid(first === undefined ? "Nema zabilježenih izmjena poglavlja" : label);
    playRef.current?.focus({ preventScroll: true });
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
  // The whole work has the track of its sessions; one paragraph, a chapter, a selection or a record without sessions keeps the
  // rail over its own steps.
  const wholeTrack = !portion && scoped === null && spans.length > 0;
  const rail = (
    <Rail steps={steps} place={place} n={n} total={player.total} held={held} spans={portion ? [] : spans} histories={histories} changes={allChanges} percent={percent}
      session={hereSession?.number ?? null} onSeek={seek} />
  );
  const currentGroup = held || n < 1 ? undefined : groups[groupIndexAt(groups, n)];
  const hereGroup = currentGroup === undefined ? null : { from: currentGroup.first, to: currentGroup.last };
  const sheetStyle = { "--tz": zoom, ...(paper === null ? {} : { "--rp-paper-font": paper.font, "--rp-paper-size": paper.size, "--rp-paper-line": paper.line }) } as CSSProperties;
  const shownLane = hereSession?.number ?? spans[0]?.number ?? null;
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
                      return <span key={`g${p.first}`} hidden={p.first > n}>{" "}<span className={`${styles.pieceGap}${p.first > n ? ` ${styles.pieceAhead}` : ""}`}>{t.gapTitle}</span>{" "}</span>;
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
  return (
    <div className={`${replayStyles.player} ${styles.video} ${palettes.palette}`} onKeyDown={onKeyDown}>
      {dialog === "search" && <Search index={searchIndex} ordinalOf={(id) => ordinalIn(finalNodes, id)} onJump={jumpFromSearch} onClose={() => setDialog(null)} />}
      {dialog === "help" && <Help onClose={() => setDialog(null)} />}
      <div className={styles.head}>
        {target !== null && start === null && <p role="note" className={replayStyles.meta}>{m.targetMissing}</p>}
        {intro !== undefined && <p className={replayStyles.meta}>{intro}</p>}
      </div>
      {/* ED-REPRODUKCIJA-RED: the page opens the replay; the sheet and the bar are in the window below. */}
      <section className={styles.popCard} aria-labelledby="rp-pop-open">
        <div>
          <h2 id="rp-pop-open" className={styles.sideTitle}>{m.popTitle}</h2>
          <p className={styles.lanesNote}>{m.popNote}</p>
          {saved !== null && <button type="button" className={styles.resumePosition} onClick={(event) => {
            showPop(event.currentTarget);
            setScoped(null);
            setOnly(null);
            seek(saved);
          }}>{m.resumePosition(saved)}</button>}
        </div>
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
          {m.popOpen}
        </button>
        {player.total > 0 && <QuickReview start={(seconds, from) => {
          showPop(from);
          setScoped(null);
          setOnly(null);
          seek(null);
          setQuickSpeed(1);
          setQuick(seconds);
          setN(1);
          setPlaying(true);
        }} />}
      </section>
      {/* Focusable from a click only: after a click on the paper's margin the keys of the replay still work. */}
      <div ref={setPopEl} tabIndex={-1} className={`rp-uzor ${styles.pop} ${palettes.palette}`} hidden={!popOpen} role="dialog" aria-modal={appearance ? undefined : "true"} aria-label={m.popTitle} data-rp-window="" data-compare={compare ? "on" : undefined} data-tint={tint ? "on" : undefined}
        data-text-only={textOnly ? "on" : undefined} data-look={held ? undefined : kinds.get(n)}
        onKeyDown={(e) => {
          // The app's "Postavke izgleda" lies over the window: Escape closes it, and Tab may reach it.
          if (appearanceOpen() && (e.key === "Tab" || e.key === "Escape")) return;
          if (e.key === "Tab") { keepFocusIn(e); return; }
          // While a dialog is open its keys are its own: Home, End and the arrows scroll it and never move the replay behind it.
          if (dialogOpen && e.key !== "Escape") { e.stopPropagation(); return; }
          const typing = (e.target as Element).closest("input, select, textarea") !== null;
          // F, as the "Samo tekst" button: the sheet alone, and back. It is a plain function, so a key map can call it too.
          if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.altKey && !e.metaKey && !typing) { e.preventDefault(); e.stopPropagation(); (onTextOnly ?? toggleTextOnly)(); return; }
          if (e.key !== "Escape") return;
          // Escape closes the dialog first, then the drawer, then "Samo tekst", and only then the window.
          if (legendOpen) { closeLegend(); }
          else if (repeatOpen || linkHref !== null) closePart();
          else if (paragraphId !== null) closeParagraph();
          else if (drawerOpen) closeDrawer();
          else if (textOnly) setTextOnly(false);
          else closePop();
        }}>
        <TopBar work={work} review={review && <ReviewStatus seconds={quick} count={review.length} total={player.total}
          onFull={() => {
            setQuick(0);
            setStoppedAt(null);
            setPeekAt(null);
            setPlaying(n < player.total);
            playRef.current?.focus({ preventScroll: true });
          }} />} compare={compare} onCompare={() => {
          setCompare(!compare);
          setPinned(null);
          setPeekAt(null);
          setPlaying(false);
        }} note={target?.kind === "place" && start?.index === n ? m.sessionApproximation : null}
          closeRef={closeRef} onClose={closePop} textOnly={textOnly} onTextOnly={toggleTextOnly}
          onSearch={() => openSearch()} onHelp={openHelp}
          onLook={openLook} />
      <div className={`${panelStyles.main} ${display.main}`}>
      <div className={compare ? display.pair : display.stageWrap}>
      {compare && <section className={display.version} aria-label="Referentna verzija">
        <div className={display.versionBar}>
          <span>{referenceLabel}</span>
          <button type="button" aria-pressed={pinned !== null} disabled={!referenceNodes}
            onClick={() => {
              setPinned(pinned ? null : { label: referenceLabel, document: referenceDocument, blocks: referenceNodes, at: referenceAt });
              setPlaying(false);
            }}>
            {pinned === null ? "Zadrži ovu verziju" : "Otpusti verziju"}
          </button>
        </div>
        <Stage stageRef={beforeRef} style={sheetStyle}>
          {referenceNodes ? <Text highlights={differences?.left} onChange={jumpFromPanel} nodes={referenceNodes} touched={new Set(held ? [] : change?.blockIds ?? [])}
            sources={replaySources(referenceDocument)} notesAtFoot origins={new Map()} pasteNow={false} edits={new Map()} />
            : <p role="status">{t.unavailable}</p>}
        </Stage>
      </section>}
      <div className={compare ? display.version : display.single}>
      {compare && <div className={display.versionBar}><strong>{peeking ? "Pregled prije promjene " + n : n === 0 || held ? "Početno stanje" : "Nakon promjene " + n}</strong>
        <span className={display.key} role="group" aria-label="Oznake razlika"><span>Isto</span><span data-diff="removed">Uklonjeno</span><span data-diff="added">Novo</span></span>
      </div>}
      <Stage stageRef={stageRef} style={sheetStyle}>
          <Text highlights={differences?.right} onChange={jumpFromPanel} nodes={peek && priorNodes !== null ? priorNodes : nodes} touched={new Set(n > 0 && !held && !peek ? change?.blockIds ?? [] : [])} sources={replaySources(peeking ? priorDocument : currentDocument)} origins={origins}
            notesAtFoot
            onOpenParagraph={openParagraph} openHint={(id) => dm.paragraphTitle(ordinal(id))}
            pasteNow={n > 0 && !held && !peek && change !== null && pasted(change.source)}
            edits={sheetEdits()} />
      </Stage>
      {popOpen && !peek && <SelectionReplay key={n} stage={stageRef} nodes={nodes} histories={histories} at={n} pause={setPlaying}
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
        <Panel facts={facts} here={here} goRef={goRef} canContinue={next !== null}
          onContinue={() => { setStoppedAt(null); if (playNext === null) setOnly(null); setPlaying(true); playRef.current?.focus(); }}
          current={held || n < 1 ? null : n} changes={allChanges} histories={histories} gaps={gaps} spans={spans}
          session={hereSession?.number ?? null} onlySession={only} playing={playing} ordinalAt={ordinalAt}
          peek={peeking} onPeek={showBefore} onJump={reveal(jumpFromPanel)} onRepeat={reveal(repeatChange)}
          onJumpSession={reveal(jumpTo)} onPlaySession={reveal(playSession)} bookmarks={bookmarks}
          texts={texts} groups={groups} kinds={kinds} filter={filter} onFilter={toggleKind} submitted={submitted} {...(chapterOf === undefined ? {} : { chapterOf })}
          onCopyLink={copyLink}
          close={drawerOpen && <button ref={drawerClose} type="button" className={panelStyles.icon} title={dm.drawerClose} onClick={closeDrawer}>
            <KindIcon name="close" /><span className="visually-hidden">{dm.drawerClose}</span></button>} />
      </div>
      {drawerOpen && <div className={display.drawerVeil} onClick={closeDrawer} />}
      </div>
      <Deck row={(
          <MobileRow buttonRef={drawerButton} annotation={annotation} look={change === null || held ? null : kinds.get(n) ?? null} ordinal={shownOrdinal} at={`${n} od ${player.total}`}
            chapter={shownId === null ? null : chapterOf?.(shownId) ?? null}
            peek={peeking} {...(canPeek ? { onPeek: () => showBefore(!peeking) } : {})} open={drawerOpen} onOpen={(from) => { drawerFrom.current = from; setDrawerOpen(true); }} />
        )} scope={scopeChip} n={n} total={player.total} playing={playing} noSteps={steps.length === 0} playRef={playRef} onToggle={toggle}
        scopePicker={(
          <select aria-label={m.scopeChoice} data-rp-scope=""
            value={portion ? portion.value : onlySpan ? `s:${onlySpan.number}` : scoped === null ? "" : `p:${scoped}`}
            onChange={(e) => {
              const value = e.currentTarget.value;
              const chapter = chapters.find(c => c.value === value);
              if (chapter) {
                beginPortion(value, chapter.label, allChanges.filter(c => c.blockIds.some(id => chapter.ids.has(id))).map(c => c.index));
                return;
              }
              if (value.startsWith("s:")) { playSession(Number(value.slice(2))); return; }
              seek(null);
              choose(value === "" ? null : value.slice(2));
            }}>
            {portion?.value === "selection" && <option value="selection">{portion.label}</option>}
            {scopeOptions}
          </select>
        )}
        settings={(
          <button ref={settingsRef} type="button" className="q" aria-label={m.options} title={m.options} aria-haspopup="dialog"
            onClick={() => { setPlaying(false); setSettings(true); setLegendOpen(true); }}>
            <KindIcon name="settings" />
          </button>
        )}
        atFirst={n === steps[0]} atLast={n === steps[steps.length - 1]} canStepBack={prev !== null} canStepForward={next !== null}
        onFirst={() => seek(steps[0] ?? null)} onBack={() => seek(prev)} onForward={() => seek(next)} onLast={() => seek(steps[steps.length - 1] ?? null)}
        speed={shownSpeed} onSpeed={pickSpeed}
        repeating={loop !== null} repeatRef={repeatRef} {...(quick || player.total === 0 ? {} : { onRepeat: () => openRepeat(repeatRef.current) })}
        {...(wholeTrack ? { lanesOpen, onLanes: () => setLanesOpen(!lanesOpen) } : {})}
        track={wholeTrack ? <SessionBar spans={spans} runs={runs} n={n} total={player.total} held={held} session={hereSession} alone={alone}
          kind={kinds.get(n) ?? null} filter={filter} bookmarks={bookmarks.items} submitted={submitted} loop={loop} onSeek={jumpFromPanel} /> : rail}
        lanes={(
        <>
        {wholeTrack && <SessionRows spans={spans} n={held ? 0 : n} total={player.total} session={hereSession} onPick={jumpTo} />}
        {wholeTrack && <V5Timeline pause={() => setPlaying(false)} spans={spans} pieces={laneWords} large={bigPaste} n={n}
          total={player.total} session={hereSession?.number ?? null} seek={seek}>{rail}</V5Timeline>}
        <div className={styles.legend}>
          {/* The work's totals sit in the deck with the rail (Daniel 10. 12.). No count of characters by origin (D-127,
              Rječnik): only the count of sessions and of changes. */}
          {spans.length > 0 && (
            <p className={styles.barTotals}>
              <span className="visually-hidden">{m.totalsTitle}: </span>
              {/* The spaces are in the text, not only in the layout, so a screen reader reads words and not "2sesije". */}
              <span><b>{spans.length}</b> {m.totalsSessions(spans.length)}</span>{" "}
              <span><b>{player.total}</b> {m.totalsChanges(player.total)}</span>
            </p>
          )}
          <button ref={legendRef} type="button" className={styles.legendOpen} aria-expanded={legendOpen && !settings} aria-controls="rp-legend" aria-label={m.popLegend} title={m.popLegend}
            onClick={() => { setSettings(false); setLegendOpen(true); }}>
            {m.popLegend}
          </button>
        </div>
        </>
        )} />
        {legendOpen && popEl !== null && createPortal(
          <div className={styles.legendVeil} onClick={(e) => { if (e.target === e.currentTarget) { closeLegend(); } }}>
          <section id="rp-legend" data-rp-dialog="" role="dialog" aria-modal="true" className={styles.legendCard} aria-labelledby="rp-legend-title">
            <div className={styles.legendHead}>
              <h2 id="rp-legend-title" className={styles.sideTitle}>{settings ? m.options : m.popLegend}</h2>
              {/* The key takes the focus when it opens, so the keyboard is not left behind the veil. */}
              <button ref={(el) => { if (el !== null && !el.closest("#rp-legend")!.contains(document.activeElement)) el.focus(); }}
                type="button" className={styles.legendClose} onClick={() => { closeLegend(); }}>{m.popClose}</button>
            </div>
            {settings ? (
              <Settings speed={shownSpeed} onSpeed={pickSpeed} mode={mode} onMode={quick ? null : setMode} pauseAtMarks={pauseAtMarks} onPauseAtMarks={setPauseAtMarks}
                pauseBetween={spans.length > 1 ? pauseBetweenSessions : null} onPauseBetween={setPauseBetweenSessions}
                alone={wholeTrack ? alone : null} onAlone={setAlone}
                repeat={loop === null ? tm.repeatChoose : tm.repeatOn(loop.from, loop.to)}
                onRepeat={quick || player.total === 0 ? null : () => { setLegendOpen(false); openRepeat(settingsRef.current); }}
                lanesOpen={wholeTrack ? lanesOpen : null} onLanes={() => { setLanesOpen(!lanesOpen); closeLegend(); }}
                sheet={theme} onSheet={setSheetTheme} zoom={zoom} onZoom={setZoom} tint={tint} onTint={setTint}
                onPrevious={previousMark === null ? null : () => { seek(previousMark); closeLegend(); }}
                onNext={nextMark === null ? null : () => { seek(nextMark); closeLegend(); }}
                onRestart={steps.length === 0 ? null : () => { restart(); closeLegend(); }}
                onLook={() => { closeLegend(); openLook(); }} onLegend={() => setSettings(false)} onHelp={() => { closeLegend(); openHelp(); }} />
            ) : (
            <>
            {spans.length > 0 && (
              <p>{spans.length} {m.totalsSessions(spans.length)}, {player.total} {m.totalsChanges(player.total)}</p>
            )}
            <p>{m.timing}</p>
            <dl className={styles.legendList}>
              <div><dt><ins className={`${styles.keySample} ${styles.replaced}`} aria-hidden="true">{LEGEND_SAMPLE}</ins></dt><dd><b>{m.replacement}</b>{m.replacementNote}</dd></div>
              <div><dt><i aria-hidden="true" className={styles.keyPaste} /></dt><dd><b>{m.popKeyPaste}</b>{m.popKeyPasteNote}</dd></div>
              <div><dt><i aria-hidden="true" className={styles.keyDelete} /></dt><dd><b>{m.popKeyDelete}</b>{m.popKeyDeleteNote}</dd></div>
              <div><dt><i aria-hidden="true" className={styles.keySession} /></dt><dd><b>{m.popKeySession}</b>{m.popKeySessionNote}</dd></div>
              <div><dt><mark className={`${styles.keySample} ${styles.pasted}`} aria-hidden="true">{LEGEND_SAMPLE}</mark></dt><dd><b>{m.popKeyPasted}</b>{m.popKeyPastedNote}</dd></div>
              <div><dt><del className={`${styles.keySample} ${styles.gone}`} aria-hidden="true">{LEGEND_SAMPLE}</del></dt><dd><b>{m.popKeyGone}</b>{m.popKeyGoneNote}</dd></div>
              <div><dt><sup className={styles.noteRef} aria-hidden="true">1</sup></dt><dd><b>{m.popKeyNote}</b>{m.popKeyNoteNote}</dd></div>
            </dl>
            </>
            )}
          </section>
          </div>,
          popEl,
        )}
        {repeatOpen && popEl !== null && createPortal(
          <RepeatDialog loop={loop} here={hereGroup} session={hereSession} total={player.total} onSet={repeatPart} onClose={closePart} />,
          popEl,
        )}
        {linkHref !== null && popEl !== null && createPortal(<LinkDialog href={linkHref} onClose={closePart} />, popEl)}
        {paragraphId !== null && popEl !== null && createPortal(
          <ParagraphDialog ordinal={ordinal(paragraphId)} changes={paragraphChanges}
            trail={{ history: paragraphHistory, at: peeking ? n - 1 : n, text: paragraphNode ? nodeText(paragraphNode) : "" }}
            isScoped={scoped === paragraphId} narrowed={scoped !== null}
            onOnly={() => { choose(paragraphId); closeParagraph(); }} onWhole={() => { choose(null); closeParagraph(); }}
            onJump={(index) => { setPeekAt(null); setScoped(paragraphId); setExpanded(true); seek(index); closeParagraph(); }} onClose={closeParagraph} />,
          popEl,
        )}
      <p aria-live="polite" role="status" className={styles.status}>
        <b>{m.sliderValue(n, player.total)}</b>
        {tag !== null && <>, {m.sourceLead} <span className={replayStyles.srcTag}>{tag}</span></>}
        {here.length > 0 && <>, <span className={replayStyles.srcTag}>{m.sourceGap}</span></>}
        <span className="visually-hidden"> {spoken}</span>
      </p>
      <p aria-live="polite" className={note === "" ? "visually-hidden" : display.toast} data-rp-note="">{note}</p>
      </div>
      {spans.length > 0 && <Tracks spans={spans} histories={histories} current={positioned ? n : 0} session={positioned ? shownLane : spans[0]!.number}
        onPick={revealStep} onLocalPlay={() => setPlaying(false)} blocked={popOpen || dialog !== null || playing}
        expanded={expanded} onExpand={() => {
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
        onOpen={(from, number, change) => {
          showPop(from);
          if (change === undefined) playSession(number);
          else { setScoped(null); setOnly(null); seek(change); }
        }} />}
      <div id="rp-details" hidden={spans.length > 0 && !expanded}>
      {expanded && <Explore changes={allChanges} histories={histories} spans={spans} bookmarks={bookmarks} initial={exploreAt} cursor={cursor} searchIndex={searchIndex} onSelection={followSelection}
        onClose={() => {
          setPlaying(false);
          setExpanded(false);
          document.querySelector<HTMLButtonElement>('[aria-controls="rp-details"]')?.focus();
        }}
        onOpen={(button, index) => { showPop(button); setOnly(null); setScoped(null); seek(index); }} />}
      <details className={`${exploreCss.more} ${styles.journal}`} open={spans.length === 0 || scoped !== null || detailsOpen}
        onToggle={(e) => { if (e.target !== e.currentTarget) return;
          setDetailsOpen(e.currentTarget.open);
          if (!e.currentTarget.open && !popOpen) setPlaying(false); }}>
      <summary>Detalji sesija i povijest odlomaka</summary>
      {sessionsCard}
      <p aria-live="polite" className="visually-hidden" data-said="">{popOpen ? "" : said}</p>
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
    </div>
  );
}

/** N-09 page: the shared page frame, the state of the reading, the player (controls card, sheet, history, scope) and the foot line. */
export default function ReplayPage({ documentId, session, workHref }: { documentId: string; session: SessionMark | null; workHref: string }) {
  const entry = useReplayEntry(workHref, "teacher");
  const scope = positionScope(session?.tag, "teacher", documentId, entry.submittedRevision);
  const { outcome, retry, current } = useReplay(documentId, session, entry.submittedRevision === undefined
    ? undefined : { role: "teacher", revision: entry.submittedRevision });
  const pasteAbove = usePasteThreshold(documentId, outcome.kind === "ok", current);
  // F4-NAS-R12: the student, the kind of work and the assignment's title under the heading.
  const crumb = useTaskCrumb(documentId);
  let body: ReactNode;
  if (outcome.kind === "loading") body = <ReplayLoading label={m.loading} beginning={outcome.beginning} />;
  else if (outcome.kind === "ok") {
    const { player, sessions } = outcome;
    body = player.total === 0 && !player.entries.some((e) => e.entry === "gap")
      ? <PageState kind="empty" text={m.empty} />
      : (
        <>
          <N09Player key={JSON.stringify([documentId, entry.target, scope, player.total])} positionKey={scope} positionSession={session} target={entry.target} player={player} sessions={sessions} intro={sessions.length > 0 ? m.introSessions : m.intro}
            pasteAbove={pasteAbove} submitted={entry.submittedRevision ?? null} work={crumb ?? null} />
          <p className="meta">{m.foot}</p>
        </>
      );
  } else if (outcome.kind === "unavailable") body = <PageState kind="error" text={m.error} retryLabel={m.retry} onRetry={retry} />;
  else body = <PageState kind="empty" text={outcome.kind === "notFound" ? t.notFound : t.signedOut} />;
  return <PageFrame title={m.title} lede={crumb} back={{ href: entry.backHref, label: entry.label ?? m.backToWork }}>{body}</PageFrame>;
}
