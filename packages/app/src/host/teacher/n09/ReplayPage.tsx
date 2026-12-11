"use client";

import { cssZoomOf, PageFrame, PageState, SegmentedControl } from "@ductura/ui";
// The editor's serif, so the sheet's text is the editor's (Daniel 10. 12.).
import "@ductura/ui/editor-fonts.css";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { fetchProcessSummary } from "@/client/process-summary";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import type { SessionMark } from "@/client/session-marks";
import { blockRuns } from "@/components/shell/manuscript-blocks";
import SheetFrame from "@/components/shell/SheetFrame";
import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";
import { useReplay } from "@/components/replay/ReplayView";
import replayStyles from "@/components/replay/ReplayView.module.css";
import {
  deletedOption, deletedParagraphs, describeChange, fill, gapWords, historyRows, nodeText, paragraphEdits, paragraphOption, replayBlocks,
  replaySources, stepsOf, type ChangePart, type ParagraphEdit,
} from "@/components/replay/replay-view";
import type { DocumentNode, DocumentNodeV3 } from "@/domain/document";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { n09Messages as m } from "./messages.hr";
import type { ReplaySession } from "@/client/replay";

import {
  DEFAULT_SPEED, followingStep, keyAction, parseSpeed, playable, precedingStep, sessionAt, sessionDate, sessionMinutes, sessionSpans, sourceTag, stepDelay, stepsIn, SPEEDS,
  type Speed,
} from "./model";
import { advance, bigPastes, bigPiece, cutAt, historiesOf, markPercent, marksOf, pasted, playFrom, sessionPieces, sessionShare } from "./video";
import { originsAt, type Origin } from "./sheet";
import { SheetBlock } from "./SheetBlock";
import { markFacts } from "./summary";
import styles from "./Replay.module.css";
import { workPageStyles as page } from "../n07/WorkPage";
import stack from "../work/card-stack.module.css";
import { useTaskCrumb } from "../n06/task-context";

const t = messagesHr.replay;
const sw = messagesHr.workspace;
/** Each session's region colour, in turn (as GarageBand's regions); none is the marks' amber, blue or red. */
const LANE_HUES = ["#6f9f86", "#8b7fd0", "#4a9db0", "#b07a9c"];
/** The letters a mark is shown on in the key: a type specimen, not a word (hidden from assistive technology). */
const LEGEND_SAMPLE = "Abc";
type Player = Extract<ReplayPlayer, { ok: true }>;

function Text({ nodes, touched, edits, origins, pasteNow, sources, notesAtFoot = false }: {
  nodes: readonly DocumentNodeV3[]; touched: ReadonlySet<string>; edits: ReadonlyMap<string, ParagraphEdit>;
  origins: ReadonlyMap<string, readonly Origin[] | null>; pasteNow: boolean; sources: readonly unknown[];
  /** Footnotes as on the editor's sheet: a raised number in the text and the note's words at the foot of the sheet. */
  notesAtFoot?: boolean;
}) {
  // Numbered once, in document order, so the number in the text and the one at the foot are the same.
  const numbers = new Map<string, Map<number, number>>();
  const notes: { number: number; text: string }[] = [];
  if (notesAtFoot) {
    for (const node of nodes) {
      node.children.forEach((child, i) => {
        if (child.type !== "footnote") return;
        const number = notes.length + 1;
        notes.push({ number, text: child.text });
        numbers.set(node.id, (numbers.get(node.id) ?? new Map<number, number>()).set(i, number));
      });
    }
  }
  // As in the replay prototype, no paragraph steps back; the touched one is marked for assistive technology only.
  const block = (node: DocumentNodeV3) => (
    <SheetBlock key={node.id} node={node} sources={sources} edit={edits.get(node.id) ?? null} origins={origins.get(node.id) ?? null} pasteNow={pasteNow}
      focus={touched.has(node.id) ? "on" : "off"} {...(notesAtFoot ? { noteNumbers: numbers.get(node.id) ?? new Map<number, number>() } : {})} />
  );
  return (
    // The theme switch stands above the replay, not on the sheet (Daniel 10. 12.).
    <SheetFrame showThemeSwitch={false}>
      <div className={`manuscript ${replayStyles.text} ${styles.sheet}${notesAtFoot ? ` ${styles.sheetNotes}` : ""}`} role="document" aria-label={t.sheetLabel}>
        {/* blockRuns reads only the block types, which v3 shares with v1. */}
        {((blocks: ReactNode) => (notesAtFoot ? <div className={styles.sheetBody}>{blocks}</div> : blocks))(
          blockRuns([...nodes] as DocumentNode[]).map((run) => run.kind === "list" ? <ul key={run.items[0]!.id}>{run.items.map(block)}</ul>
            : run.kind === "quote" ? <blockquote key={run.items[0]!.id}>{run.items.map(block)}</blockquote> : block(run.node)))}
        {notes.length > 0 && (
          <div className={styles.footNotes} role="group" aria-label={m.footNotesLabel} data-sheet-footnotes="">
            {notes.map((note) => <p key={note.number}><sup>{note.number}</sup> {note.text}</p>)}
          </div>
        )}
      </div>
    </SheetFrame>
  );
}

const PLAY_PATH = "M240,128a15.74,15.74,0,0,1-7.6,13.51L88.32,229.65a16,16,0,0,1-16.2.3A15.86,15.86,0,0,1,64,216.13V39.87a15.86,15.86,0,0,1,8.12-13.82,16,16,0,0,1,16.2.3L232.4,114.49A15.74,15.74,0,0,1,240,128Z";
const PAUSE_PATH ="M216,48V208a16,16,0,0,1-16,16H160a16,16,0,0,1-16-16V48a16,16,0,0,1,16-16h40A16,16,0,0,1,216,48ZM96,32H56A16,16,0,0,0,40,48V208a16,16,0,0,0,16,16H96a16,16,0,0,0,16-16V48A16,16,0,0,0,96,32Z";

/** A card closed until its title is clicked (Daniel 10. 12.: the controls and notes under the sessions take no room until asked for). */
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

const ordinalIn =(nodes: readonly DocumentNodeV3[] | null, id: string): number | null => {
  const i = nodes?.findIndex((node) => node.id === id) ?? -1;
  return i < 0 ? null : i + 1;
};

/**
 * The player over one verified record; `n` is the change shown (from 1; 0 only for a record with gaps and no change).
 * `pasteAbove` is the faculty's threshold of a large paste as the process summary gives it, or null when it was not read.
 */
export function N09Player({ player, sessions = [], intro, pasteAbove = null }: {
  player: Player; sessions?: readonly ReplaySession[]; intro?: string; pasteAbove?: number | null;
}) {
  const [n, setN] = useState(player.total);
  const [scoped, setScoped] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(DEFAULT_SPEED);
  const [pauseAtMarks, setPauseAtMarks] = useState(true);
  // The number of the one session that plays alone, from its own row, or null. The slider and the bar are always the whole
  // work's (Daniel 10. 12.): a session alone only bounds where playback runs, it never narrows the slider.
  const [only, setOnly] = useState<number | null>(null);
  // ED-REPRODUKCIJA-RED (Daniel 11. 12.): the sheet and the bar live in a window over the whole screen, opened by a button
  // on the page; the page itself keeps the sessions, one at a time.
  const [popOpen, setPopOpen] = useState(false);
  const openRef = useRef<HTMLButtonElement>(null);
  const fromRef = useRef<HTMLElement | null>(null);
  // What a move made on the page with the window closed is said as; the open window says its own moves.
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (!popOpen) return;
    setSaid("");
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, [popOpen]);

  const finalNodes = useMemo(() => replayBlocks(player.documentAt(player.total)) ?? [], [player]);
  const nodes = useMemo(() => replayBlocks(player.documentAt(n)), [player, n]);
  const priorNodes = useMemo(() => (n > 0 ? replayBlocks(player.documentAt(n - 1)) : null), [player, n]);
  const change = useMemo(() => player.entries.flatMap((e) => (e.entry === "change" && e.change.index === n ? [e.change] : []))[0] ?? null, [player, n]);
  const gaps = useMemo(() => player.entries.flatMap((e) => (e.entry === "gap" ? [e] : [])), [player]);
  const deleted = useMemo(() => deletedParagraphs(
    player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : [])), new Set(finalNodes.map((node) => node.id)),
  ), [player, finalNodes]);
  const spans = useMemo(() => sessionSpans(sessions, player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []))), [sessions, player]);
  const onlySpan = useMemo(() => spans.find((s) => s.number === only) ?? null, [spans, only]);
  const wholeSteps = useMemo(() => playable(stepsOf(player.total, null)), [player]);
  const steps = useMemo(
    () => (scoped === null ? wholeSteps : playable(stepsOf(player.total, player.paragraphHistory(scoped)))),
    [player, scoped, wholeSteps],
  );
  const playSteps = useMemo(() => stepsIn(steps, onlySpan), [steps, onlySpan]);
  // A session played alone waits one step before its first change. For a later session that step is the last change of
  // the session before it: the sheet is then shown as that session found it, with no change marked on it and none said,
  // so a change of the session before is never shown as the session's own.
  const held = onlySpan !== null && n === onlySpan.first - 1;
  // The cards name that session already, not the one before it.
  const hereSession = held ? onlySpan : sessionAt(spans, n);
  const place = Math.max(0, steps.reduce((p, s, i) => (s <= n ? i : p), 0));

  // ED-REPRODUKCIJA-VIDEO: the paragraph histories are read once; the marks are the pastes and the larger deletions.
  const histories = useMemo(() => historiesOf(player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : [])), player.paragraphHistory), [player]);
  const marks = useMemo(() => marksOf(histories), [histories]);
  const markAt = useMemo(() => new Set(marks.map((mark) => mark.index)), [marks]);
  const laneWords = useMemo(() => new Map(spans.map((s) => [s.number, sessionPieces(histories, gaps, s.first, s.last)] as const)), [spans, histories, gaps]);
  // Daniel 10. 12.: a large paste is set apart in the sessions' words; only its size, no word on it. "Large" is the
  // summary's own line (more characters at once than the faculty's threshold); with no threshold read nothing is set apart.
  const bigPaste = useMemo(() => bigPastes(marks, pasteAbove), [marks, pasteAbove]);

  // The sessions' words run on one line each, like karaoke: the line slides by itself so the change shown stays in view
  // (a session passed shows its end, one ahead its start). The teacher can still slide a line by hand; it has no scrollbar.
  const lanesRef = useRef<HTMLOListElement>(null);
  // Which ends of a line have words out of view, so only those edges fade.
  // The empty run before and after a line's words: it lets the first and the last word reach the playhead's place.
  const laneEnds = (line: HTMLElement) => {
    const lead = line.querySelector<HTMLElement>("[data-lead]")?.offsetWidth ?? 0;
    const tail = line.querySelector<HTMLElement>("[data-tail]")?.offsetWidth ?? 0;
    // The words' start at the line's left edge, and their end at its right one (a short line just stays at its start).
    return { lead, start: lead, end: Math.max(lead, line.scrollWidth - line.clientWidth - tail) };
  };
  const markEdges = (line: HTMLElement) => {
    const { start, end } = laneEnds(line);
    const atStart = line.scrollLeft <= start + 1;
    const atEnd = line.scrollLeft >= end - 1;
    line.dataset.edge = atStart && atEnd ? "none" : atStart ? "start" : atEnd ? "end" : "middle";
  };
  // A line slid by hand no longer follows the replay, so its playhead goes back into the words, where the change shown is.
  const lineScrolled = (line: HTMLElement) => {
    markEdges(line);
    if (!glide.current.aims.has(line) && Math.abs(line.scrollLeft - Number(line.dataset.aim ?? line.scrollLeft)) > 2) delete line.closest("li")?.dataset.follow;
  };
  // The playhead stands still and the words run through it: each line eases toward where the change shown sits under the
  // playhead's place, frame by frame, so a new step only moves the aim (a smooth scroll started anew each step would stutter).
  const glide = useRef<{ aims: Map<HTMLElement, number>; frame: number }>({ aims: new Map(), frame: 0 });
  // The lines are aimed again when the window's width changes, since the playhead's place is a share of the line's width.
  // The end of a drag under way, so a drag the browser cancels or the page leaves still lets go of the window.
  const dragStop = useRef<(() => void) | null>(null);
  const [laneWidth, setLaneWidth] = useState(0);
  useEffect(() => {
    const resized = () => setLaneWidth(window.innerWidth);
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  }, []);
  useEffect(() => {
    const g = glide.current;
    return () => { if (g.frame !== 0) cancelAnimationFrame(g.frame); g.frame = 0; g.aims.clear(); dragStop.current?.(); };
  }, []);
  useEffect(() => {
    const list = lanesRef.current;
    if (list === null) return;
    const g = glide.current;
    const eased = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === false && typeof requestAnimationFrame === "function";
    const step = () => {
      for (const [line, aim] of g.aims) {
        // A row taken off the page (another session is shown now) never reaches its aim: it is let go of.
        if (!line.isConnected) { g.aims.delete(line); continue; }
        const d = aim - line.scrollLeft;
        if (Math.abs(d) <= 1) { line.scrollLeft = aim; g.aims.delete(line); }
        else line.scrollLeft += Math.sign(d) * Math.max(1, Math.abs(d) * 0.2);
        markEdges(line);
      }
      g.frame = g.aims.size > 0 ? requestAnimationFrame(step) : 0;
    };
    for (const line of list.querySelectorAll<HTMLElement>("[data-lane]")) {
      const first = Number(line.dataset.first);
      const last = Number(line.dataset.last);
      const here = line.querySelector<HTMLElement>("[data-here]");
      const { lead, start, end } = laneEnds(line);
      // How far the playhead is into the line's own words; slid by that much, it stands where the words began.
      // Rects are viewport px; scroll offsets are the line's own px (the shell may be zoomed).
      const into = here === null ? 0 : (here.getBoundingClientRect().left - line.getBoundingClientRect().left) / cssZoomOf(line) + line.scrollLeft - lead
        - (Number.parseFloat(getComputedStyle(line).paddingLeft) || 0);
      let left = n < first ? start : n > last || here === null ? end : into;
      left = Math.max(0, Math.min(left, line.scrollWidth - line.clientWidth));
      // While a line follows the replay its playhead is drawn standing still over it (data-follow), not in the moving words.
      line.dataset.aim = String(left);
      const lane = line.closest("li");
      if (lane !== null) lane.dataset.follow = "";
      if (eased) g.aims.set(line, left);
      else { line.scrollLeft = left; markEdges(line); }
    }
    if (eased && g.frame === 0 && g.aims.size > 0) g.frame = requestAnimationFrame(step);
  }, [n, laneWords, laneWidth]);
  // Dragging a line slides it by hand; the next step of the replay brings the change shown back into view.
  const dragLine = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const line = e.currentTarget;
    const x = e.clientX;
    const left = line.scrollLeft;
    const zoom = cssZoomOf(line);
    glide.current.aims.delete(line);
    const move = (ev: PointerEvent) => { line.scrollLeft = left - (ev.clientX - x) / zoom; };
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
  const origins = useMemo(
    () => new Map((nodes ?? []).map((node) => [node.id, originsAt(histories.get(node.id) ?? [], n, nodeText(node))] as const)),
    [nodes, histories, n],
  );

  const next = followingStep(steps, n);
  // Where playback goes on to: inside the session that plays alone, or through the whole work.
  const playNext = followingStep(playSteps, n);
  useEffect(() => {
    if (!playing) return;
    // A session that ran out lets go of its bound, so "Nastavi" and the large button play on through the whole work.
    if (playNext === null) { setPlaying(false); setOnly(null); return; }
    // One key a tick: the fastest speed is 15 ms a key, about one frame of the browser. A tick moves on from the step at or
    // before the change shown (playFrom), so the first step is not skipped, and advance never moves past a mark.
    const delay = stepDelay(speed);
    // Before the first step of what plays (the empty sheet, or the work as the session found it) the replay holds a beat.
    const hold = playFrom(playSteps, n) < 0;
    const tick = hold ? 900 : Math.max(16, delay);
    const timer = setTimeout(() => {
      const to = playSteps[advance(playSteps, playFrom(playSteps, n), hold ? 1 : Math.round(tick / delay), pauseAtMarks ? markAt : null)]!;
      setN(to);
      if (pauseAtMarks && markAt.has(to)) { setPlaying(false); setStoppedAt(to); }
    }, tick);
    return () => clearTimeout(timer);
  }, [playing, playNext, speed, playSteps, n, pauseAtMarks, markAt]);
  // ED-REPRODUKCIJA-VIDEO C: when playback stops on a mark by itself, "Nastavi" on the mark's card takes the focus.
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  // The card goes with the mark once playback moves on, so "Nastavi" hands the focus to the play button and the keys keep working.
  const playRef = useRef<HTMLButtonElement>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  // While the key is open the focus stays in it: "Nastavi" is behind it, and Enter there would play instead of closing.
  useEffect(() => {
    if (stoppedAt !== null && stoppedAt === n && !legendOpen) goRef.current?.focus();
    // legendOpen is read, not followed: closing the key gives the focus back to the key's own button.
  }, [stoppedAt, n]);
  // The window's sheet follows the writing by itself (Daniel 11. 12.). The sheet's own region is the only thing
  // that scrolls; it moves only when the place written at leaves a calm band, so the page does not twitch at every key.
  const stageRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const legendRef = useRef<HTMLButtonElement>(null);
  const [popEl, setPopEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!popOpen) return;
    const stage = stageRef.current;
    if (stage === null) return;
    const target = stage.querySelector<HTMLElement>(`.${styles.caret}`) ?? stage.querySelector<HTMLElement>('[data-focus="on"]');
    if (target === null) { if (n === 0) stage.scrollTop = 0; return; }
    const box = stage.getBoundingClientRect();
    const at = target.getBoundingClientRect().bottom - box.top;
    if (at > box.height * 0.25 && at < box.height * 0.65) return;
    // While it plays the next change comes before a smooth scroll gets anywhere and would restart it each time, so the
    // sheet then moves at once and only by a line or two; a jump made by hand glides, unless motion is to be reduced.
    // Measured in viewport px, scrolled in the stage's own px (the shell may be zoomed).
    const zoom = cssZoomOf(stage);
    if (playing && at >= box.height * 0.65) { stage.scrollTop += (at - box.height * 0.58) / zoom; return; }
    const calm = playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    stage.scrollTo({ top: stage.scrollTop + (at - box.height * 0.45) / zoom, behavior: calm ? "auto" : "smooth" });
  }, [popOpen, n, playing]);

  const shownId = scoped ?? change?.blockIds[0] ?? null;
  const shownHistory = useMemo(() => (shownId === null ? null : player.paragraphHistory(shownId)), [player, shownId]);
  const touchedHistories = useMemo(() => (change?.blockIds ?? []).map((id) => ({ id, history: player.paragraphHistory(id) })), [player, change]);

  if (nodes === null) return <p className={replayStyles.state} role="alert">{t.unavailable}</p>;

  const ordinal = (id: string) => ordinalIn(nodes, id) ?? ordinalIn(priorNodes, id);
  const parts: ChangePart[] = touchedHistories.flatMap(({ id, history }) => {
    const entry = history.find((e) => e.entry === "change" && e.index === n);
    return entry?.entry === "change" ? [{ ordinal: ordinal(id), removed: entry.removed, inserted: entry.inserted }] : [];
  });
  const shownNode = nodes.find((node) => node.id === shownId);
  const rows = shownHistory === null ? [] : historyRows(shownHistory, n, shownNode === undefined ? null : nodeText(shownNode));
  const shownOrdinal = shownId === null ? null : ordinal(shownId);
  const here = gaps.filter((g) => g.beforeIndex === n || (g.beforeIndex === n + 1 && (g.gap === "not_resumed" || n === 0)));
  const tag = change === null || held ? null : sourceTag(change.source);

  const listed = (id: string | undefined) => (id !== undefined && (finalNodes.some((node) => node.id === id) || deleted.includes(id)) ? id : undefined);
  const choose = (id: string | null) => {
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
  const seek = (to: number | null) => {
    setPlaying(false);
    setStoppedAt(null);
    if (to === null) return;
    if (onlySpan !== null && (to < onlySpan.first || to > onlySpan.last)) setOnly(null);
    setN(to);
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
    jumpTo(number);
    setSaid(`${m.markerLabel(number)}, ${m.sliderValue(span.first, player.total)}`);
  };
  // A session's own play button (Daniel 10. 12.): that session alone, from its start; pressed again it stops and goes on.
  const playSession = (number: number) => {
    const span = spans.find((s) => s.number === number);
    if (span === undefined) return;
    setStoppedAt(null);
    if (only === number && scoped === null) {
      if (playing) { setPlaying(false); return; }
      if (playNext !== null && n >= span.first - 1) { setPlaying(true); return; }
    }
    setScoped(null);
    setOnly(number);
    // After a gap inside the record the work before the session's first change is not the work the session found (the
    // record goes on from another checked state), so there is no beat held on it: the session starts at its first change,
    // where the gap is said. A record that only begins later is not that: the start shown is the record's own.
    setN(gaps.some((g) => g.gap === "resumed" && g.beforeIndex === span.first) ? span.first : span.first - 1);
    setPlaying(true);
  };
  // The large button plays the whole work: it stops whatever plays, and from a stop it goes on through the work.
  const toggle = () => {
    setStoppedAt(null);
    if (playing) { setPlaying(false); return; }
    setOnly(null);
    // From the end the work plays again from the empty sheet, before the first change.
    if (next === null && steps[0] !== undefined) setN(scoped === null ? 0 : steps[0]);
    setPlaying(true);
  };
  const prev = precedingStep(steps, n);
  // A control on the page that moves the replay opens the window, where the sheet and the status line are: a move is
  // never made behind a closed window, unseen and unsaid (WCAG 4.1.3).
  // The opened window takes the focus on its play button; with nothing to play that button is off, so its close button does.
  const focusPop = () => requestAnimationFrame(() => (steps.length > 0 ? playRef : closeRef).current?.focus());
  const showPop = (from: HTMLElement | null) => {
    if (popOpen) return;
    fromRef.current = from;
    setPopOpen(true);
    focusPop();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Over a session's line of words the sideways arrows are the line's own: they slide it, as in any scrolling region
    // (WCAG 2.1.1). The replay stays where it is, and the line is no longer eased back by a glide under way.
    const line = (e.target as Element).closest<HTMLElement>("[data-lane]");
    if (line !== null && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { glide.current.aims.delete(line); return; }
    const act = keyAction(e.key, e.target as Element, { ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, shift: e.shiftKey });
    if (act === null) return;
    e.preventDefault();
    showPop(e.target as HTMLElement);
    if (act === "toggle") toggle();
    else if (act === "previous") seek(prev);
    else if (act === "next") seek(next);
    else if (act === "first") seek(steps[0] ?? null);
    else seek(steps[steps.length - 1] ?? null);
  };
  const spoken = change === null ? t.startLive : held ? "" : describeChange(n, change.kind, parts);

  const percent = steps.length <= 1 ? 0 : Math.round((place / (steps.length - 1)) * 100);
  const shownMark = held ? null : marks.find((mark) => mark.index === n) ?? null;
  const facts = shownMark === null ? null : markFacts(shownMark, histories, finalNodes);
  const theme = useSheetTheme();
  const themeSwitch = (
    <SegmentedControl slide label={sw.sheetTheme} value={theme}
      options={[{ value: "dark", label: sw.sheetThemeDark }, { value: "light", label: sw.sheetThemeLight }]}
      onChange={(v) => setSheetTheme(v === "light" ? "light" : "dark")} />
  );
  // Tab stays in the open window (WCAG 2.4.3): from its last control it goes to the first, and back.
  const keepFocusIn = (e: KeyboardEvent<HTMLElement>) => {
    const within = [...e.currentTarget.querySelectorAll<HTMLElement>("button, input, select, [tabindex]:not([tabindex='-1'])")]
      .filter((el) => !el.hasAttribute("disabled") && el.closest("[hidden]") === null);
    // While the key is open, only the key's own controls take focus.
    const scope = legendOpen ? within.filter((el) => el.closest("#rp-legend") !== null) : within;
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
    setPlaying(false); setLegendOpen(false); setPopOpen(false);
    const from = fromRef.current;
    fromRef.current = null;
    // A button that opened the window may be gone or disabled by now (the last "Sljedeća promjena").
    (from?.isConnected && !from.matches(":disabled") ? from : openRef.current)?.focus();
  };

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
                    <button key={s.number} type="button" className={styles.tab} aria-current={s.number === shownLane ? "true" : undefined} onClick={() => tabTo(s.number)}>
                      {m.markerLabel(s.number)}
                    </button>
                  ))}
                </div>
              )}
              {keysBlock}
            </div>
            {/* The marks' motion is for a change the eye can follow: off at the speeds where a change lasts less than it. */}
            <ol ref={lanesRef} className={styles.laneList} data-motion={!playing || stepDelay(speed) >= 120 ? "full" : "fast"} data-playing={playing ? "true" : "false"}>{spans.filter((s) => s.number === shownLane).map((s) => {
              const share = sessionShare(s.first, s.last, n);
              return (
              <li key={s.number} className={styles.lane} data-here={hereSession?.number === s.number ? "" : undefined}
                style={{ "--lane-hue": LANE_HUES[(s.number - 1) % LANE_HUES.length] } as CSSProperties}>
                <div className={styles.laneTop}>
                <button type="button" className={styles.laneHead} aria-current={hereSession?.number === s.number ? "step" : undefined} onClick={(e) => { showPop(e.currentTarget); jumpTo(s.number); }}>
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
                    <button type="button" className={styles.lanePlay} data-on={on ? "" : undefined} aria-label={label} title={label} onClick={(e) => {
                      // The session plays in the window, where the sheet and the mark's card with "Nastavi" are.
                      playSession(s.number);
                      if (!popOpen) { fromRef.current = e.currentTarget; setPopOpen(true); focusPop(); }
                    }}>
                      <svg aria-hidden="true" viewBox="0 0 256 256" width="16" height="16" fill="currentColor"><path d={on ? PAUSE_PATH : PLAY_PATH} /></svg>
                    </button>
                  );
                })()}
                </div>
                {/* A session's words stay on one line that slides with the replay; the teacher slides it by dragging, by a
                    sideways wheel or, after Tab, by the arrow keys. */}
                <div className={styles.laneText} role="group" aria-label={m.laneWords(s.number)} tabIndex={0}
                  data-lane="" data-first={s.first} data-last={s.last} onPointerDown={dragLine} onScroll={(e) => lineScrolled(e.currentTarget)}>
                  <span className={styles.laneLead} data-lead="" aria-hidden="true" />
                  {(laneWords.get(s.number) ?? []).map((p) => {
                    const lead = p.apart ? " " : "";
                    if (p.kind === "gap") {
                      return <span key={`g${p.first}`}>{" "}<span className={`${styles.pieceGap}${p.first > n ? ` ${styles.pieceAhead}` : ""}`}>{t.gapTitle}</span>{" "}</span>;
                    }
                    // Read along like karaoke: the words passed full, the change shown lit with the caret after it, the rest faint.
                    const c = cutAt(p, n);
                    const Tag = p.kind === "delete" ? "del" : p.kind === "paste" ? "mark" : "span";
                    const big = p.kind === "paste" && bigPiece(p.ends, bigPaste);
                    const kind = p.kind === "delete" ? styles.pieceDelete
                      : p.kind === "paste" ? (big ? `${styles.piecePaste} ${styles.piecePasteBig}` : styles.piecePaste) : undefined;
                    const cls = (extra?: string) => [kind, extra].filter(Boolean).join(" ") || undefined;
                    return (
                      <span key={`${p.kind}${p.first}`} data-big={big ? "" : undefined}>{lead}
                        {c.done !== "" && <Tag className={cls()}>{c.done}</Tag>}
                        {c.now !== "" && <><Tag key={n} className={cls(styles.pieceNow)}>{c.now}</Tag><span className={styles.playhead} aria-hidden="true" data-here="" /></>}
                        {c.ahead !== "" && <Tag className={cls(styles.pieceAhead)}>{c.ahead}</Tag>}
                      </span>
                    );
                  })}
                  <span className={styles.laneTail} data-tail="" aria-hidden="true" />
                </div>
              </li>
              );
            })}</ol>
          </section>
        </div>
  );
  return (
    <div className={`${replayStyles.player} ${styles.video}`} onKeyDown={onKeyDown}>
      <div className={styles.head}>
        {intro !== undefined && <p className={replayStyles.meta}>{intro}</p>}
      </div>
      {/* ED-REPRODUKCIJA-RED: the page opens the replay; the sheet and the bar are in the window below. */}
      <section className={styles.popCard} aria-labelledby="rp-pop-open">
        <div>
          <h2 id="rp-pop-open" className={styles.sideTitle}>{m.popTitle}</h2>
          <p className={styles.lanesNote}>{m.popNote}</p>
        </div>
        {/* The sheet is only in the window, so the window opens even when there is nothing to play. */}
        <button ref={openRef} type="button" className="btn"
          onClick={() => {
            setPopOpen(true);
            // The button names the whole work, so a chosen paragraph is let go and the whole work's steps are played.
            const narrowed = scoped !== null;
            if (narrowed) setScoped(null);
            if (!playing && wholeSteps.length > 0) {
              setStoppedAt(null);
              setOnly(null);
              if (narrowed || followingStep(wholeSteps, n) === null) setN(0);
              setPlaying(true);
            }
            requestAnimationFrame(() => (wholeSteps.length > 0 ? playRef : closeRef).current?.focus());
          }}>
          {m.popOpen}
        </button>
      </section>
      <div ref={setPopEl} className={styles.pop} hidden={!popOpen} role="dialog" aria-modal="true" aria-label={m.popTitle}
        onKeyDown={(e) => {
          if (e.key === "Tab") { keepFocusIn(e); return; }
          // While the key is open its keys are its own: Home, End and the arrows scroll it and never move the replay behind it.
          if (legendOpen && e.key !== "Escape") { e.stopPropagation(); return; }
          if (e.key !== "Escape") return;
          // Escape closes the key first, and only then the window.
          if (legendOpen) { setLegendOpen(false); legendRef.current?.focus(); } else closePop();
        }}>
        <div className={styles.popHead}>
          <span className={styles.sideTitle}>{m.popTitle}</span>
          {themeSwitch}
          <button ref={closeRef} type="button" className="btn secondary" onClick={closePop}>{m.popClose}</button>
        </div>
      <div className={styles.stage} ref={stageRef}>
        <div className={styles.sheetCol}>
          <Text nodes={nodes} touched={new Set(n > 0 && !held ? change?.blockIds ?? [] : [])} sources={replaySources(player.documentAt(n))} origins={origins}
            notesAtFoot
            pasteNow={n > 0 && !held && change !== null && pasted(change.source)}
            edits={n > 0 && !held ? paragraphEdits(touchedHistories, n, nodes) : new Map<string, ParagraphEdit>()} />
        </div>
      </div>
      <div className={styles.bar} role="group" aria-label={m.controlsLabel}>
        {/* The mark's card is a row of the bar over the controls, so it never covers the sheet and the sheet never moves. */}
        <aside className={styles.side} aria-label={m.sideLabel}>
          {facts !== null && (
            <section className={`${styles.event} ${facts.kind === "delete" ? styles.eventDelete : ""}`} aria-labelledby="rp-event">
              <h2 id="rp-event" className={styles.eventKind}>{facts.kind === "delete" ? m.eventDelete : facts.kind === "drop" ? m.eventDrop : m.eventPaste}</h2>
              <p className={styles.eventFact}>{m.eventChars(m.chars(facts.chars))}</p>
              {facts.kind !== "delete" && <p className={styles.eventNote}>{`${m.eventCited(facts.cited, facts.paragraphs > 1)} ${m.eventLater(facts.later, facts.paragraphs > 1)}`}</p>}
              {/* "Nastavi" only plays on; on the last step there is nothing to play, so it is not shown. */}
              {next !== null && <button ref={goRef} type="button" className="btn" onClick={() => { setStoppedAt(null); if (playNext === null) setOnly(null); setPlaying(true); playRef.current?.focus(); }}>{m.eventGo}</button>}
            </section>
          )}
        </aside>
        {/* A gap of the record is said in the window, where the replay is watched: a gap is shown as a gap (PRODUCT §5). */}
        {here.length > 0 && (
          <div className={styles.barGaps}>
            {here.map((g) => {
              const words = gapWords(g.gap, g.beforeIndex);
              return <div key={`${g.gap}-${g.beforeIndex}`} className={replayStyles.gap} role="note"><strong>{t.gapTitle}</strong><span>{words.text}</span>{words.note !== null && <span>{words.note}</span>}</div>;
            })}
          </div>
        )}
        <div className={styles.barIn}>
          <button ref={playRef} type="button" className={styles.play} data-play aria-pressed={playing} aria-label={playing ? m.stop : m.play} disabled={steps.length === 0} onClick={toggle}>
            {/* Phosphor play and pause (fill, MIT), drawn in the button's colour. */}
            <svg aria-hidden="true" viewBox="0 0 256 256" width="22" height="22" fill="currentColor">
              <path d={playing ? PAUSE_PATH : PLAY_PATH} />
            </svg>
          </button>
          {steps.length > 0 && (
            <div className={styles.track} style={{ "--pct": `${percent}%` } as CSSProperties}>
              <label htmlFor="rp-r" className="visually-hidden">{m.slider}</label>
              <input type="range" id="rp-r" min={0} max={steps.length - 1} value={place} aria-valuetext={m.sliderValue(steps[place]!, player.total)}
                list={spans.length > 0 ? "rp-marks" : undefined} onChange={(e) => seek(steps[e.currentTarget.valueAsNumber] ?? null)} />
              <div className={styles.overlay}>
                {spans.map((s) => {
                  const at = markPercent(steps, steps.find((step) => step >= s.first && step <= s.last) ?? -1);
                  return at === null || at === 0 ? null : <span key={`s${s.number}`} aria-hidden="true" className={styles.tick} style={{ left: `${at}%` }} />;
                })}
                {marks.length > 0 && (
                  <ul className={styles.markList} aria-label={m.marksLabel}>
                    {marks.map((mark) => {
                      const at = markPercent(steps, mark.index);
                      if (at === null) return null;
                      const label = (mark.kind === "paste" ? m.markPaste : m.markDelete)(mark.index, m.chars(mark.chars));
                      return (
                        // In the window every mark is the same size (Daniel 11. 12.).
                        <li key={mark.index} style={{ left: `${at}%` }}>
                          <button type="button" className={mark.kind === "paste" ? styles.markPaste : styles.markDelete} aria-label={label} title={label}
                            aria-current={mark.index === n && !held ? "step" : undefined} onClick={() => seek(mark.index)} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              {spans.length > 0 && (
                <datalist id="rp-marks" aria-label={m.markersLabel}>
                  {spans.flatMap((s) => {
                    const at = steps.findIndex((step) => step >= s.first && step <= s.last);
                    return at < 0 ? [] : [<option key={s.number} value={at} label={m.markerLabel(s.number)} />];
                  })}
                </datalist>
              )}
            </div>
          )}
          <span className={styles.time}>{m.position(hereSession?.number ?? null, percent)}</span>
          <select className={styles.speed} aria-label={m.speed} value={speed} onChange={(e) => setSpeed(parseSpeed(e.currentTarget.value))}>
            {SPEEDS.map((s) => <option key={s} value={s}>{`${s}x`}</option>)}
          </select>
        </div>
        <div className={styles.legend}>
          {/* The work's totals sit in the bar with the slider (Daniel 10. 12.). No count of characters by origin (D-127,
              Rječnik): only the count of sessions and of changes. */}
          {spans.length > 0 && (
            <p className={styles.barTotals}>
              <span className="visually-hidden">{m.totalsTitle}: </span>
              {/* The spaces are in the text, not only in the layout, so a screen reader reads words and not "2sesije". */}
              <span><b>{spans.length}</b> {m.totalsSessions(spans.length)}</span>{" "}
              <span><b>{player.total}</b> {m.totalsChanges(player.total)}</span>
            </p>
          )}
          <label className={styles.pause}>
            <input type="checkbox" checked={pauseAtMarks} onChange={(e) => setPauseAtMarks(e.currentTarget.checked)} />
            {m.pauseAtMarks}
          </label>
          <button ref={legendRef} type="button" className={styles.legendOpen} aria-expanded={legendOpen} aria-controls="rp-legend"
            onClick={() => setLegendOpen((open) => !open)}>
            {m.popLegend}
          </button>
        </div>
        {legendOpen && popEl !== null && createPortal(
          <div className={styles.legendVeil} onClick={(e) => { if (e.target === e.currentTarget) { setLegendOpen(false); legendRef.current?.focus(); } }}>
          <section id="rp-legend" role="dialog" aria-modal="true" className={styles.legendCard} aria-labelledby="rp-legend-title">
            <div className={styles.legendHead}>
              <h2 id="rp-legend-title" className={styles.sideTitle}>{m.popLegend}</h2>
              {/* The key takes the focus when it opens, so the keyboard is not left behind the veil. */}
              <button ref={(el) => { if (el !== null && !el.closest("#rp-legend")!.contains(document.activeElement)) el.focus(); }}
                type="button" className="btn secondary" onClick={() => { setLegendOpen(false); legendRef.current?.focus(); }}>{m.popClose}</button>
            </div>
            <dl className={styles.legendList}>
              <div><dt><i aria-hidden="true" className={styles.keyPaste} /></dt><dd><b>{m.popKeyPaste}</b>{m.popKeyPasteNote}</dd></div>
              <div><dt><i aria-hidden="true" className={styles.keyDelete} /></dt><dd><b>{m.popKeyDelete}</b>{m.popKeyDeleteNote}</dd></div>
              <div><dt><i aria-hidden="true" className={styles.keySession} /></dt><dd><b>{m.popKeySession}</b>{m.popKeySessionNote}</dd></div>
              <div><dt><mark className={`${styles.keySample} ${styles.pasted}`} aria-hidden="true">{LEGEND_SAMPLE}</mark></dt><dd><b>{m.popKeyPasted}</b>{m.popKeyPastedNote}</dd></div>
              <div><dt><del className={`${styles.keySample} ${styles.gone}`} aria-hidden="true">{LEGEND_SAMPLE}</del></dt><dd><b>{m.popKeyGone}</b>{m.popKeyGoneNote}</dd></div>
              <div><dt><sup className={styles.noteRef} aria-hidden="true">1</sup></dt><dd><b>{m.popKeyNote}</b>{m.popKeyNoteNote}</dd></div>
            </dl>
          </section>
          </div>,
          popEl,
        )}
      </div>
      <p aria-live="polite" role="status" className={styles.status}>
        <b>{m.sliderValue(n, player.total)}</b>
        {tag !== null && <>, {m.sourceLead} <span className={replayStyles.srcTag}>{tag.text}</span></>}
        {here.length > 0 && <>, <span className={replayStyles.srcTag}>{m.sourceGap}</span></>}
        <span className="visually-hidden"> {spoken}</span>
      </p>
      </div>
      {sessionsCard}
      <p aria-live="polite" className="visually-hidden" data-said="">{popOpen ? "" : said}</p>
      {/* The rest of the controls and notes, closed until asked for (Daniel 10. 12.: fewer frames). */}
      <div className={styles.folds}>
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
            <select className="input" value="" onChange={(e) => { if (e.currentTarget.value !== "") { showPop(e.currentTarget); jumpTo(Number(e.currentTarget.value)); } }}>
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

      {shownId !== null && (
        // A paragraph the reader chose asks for its history, so the card comes open; otherwise it stays closed.
        <Fold id="replay-history" open={scoped !== null} title={shownOrdinal === null ? t.historyTitleDeleted : fill(t.historyTitle, { k: shownOrdinal })}>
          {rows.length === 0 ? <p className={replayStyles.meta}>{t.historyNone}</p> : (
            // Scrolls sideways on a narrow screen, so it takes keyboard focus (WCAG 2.1.1).
            <div className={replayStyles.tableWrap} tabIndex={0} role="region" aria-labelledby="replay-history">
              <table className={replayStyles.table}>
                <thead><tr><th scope="col">{t.historyVersion}</th><th scope="col">{t.historyReplaced}</th><th scope="col">{t.historyOrigin}</th></tr></thead>
                <tbody>{rows.map((row, i) => row.row === "gap"
                  ? <tr key={i}><td colSpan={3} className={replayStyles.gapRow}>{row.text}</td></tr>
                  : <tr key={i}><td>{`${row.label}: ${row.text}`}</td><td>{row.replacedBy}</td><td><span className={replayStyles.srcTag}>{row.source}</span></td></tr>)}</tbody>
              </table>
            </div>
          )}
          <p className={replayStyles.meta}>{t.historyNote}</p>
        </Fold>
      )}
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
              {hereSession?.number === s.number
                ? <span className={replayStyles.meta}>{m.sessionNow}</span>
                : <button type="button" className={"btn secondary"} onClick={(e) => { showPop(e.currentTarget); jumpTo(s.number); }}>{m.sessionGo(s.number)}</button>}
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
    </div>
  );
}

/** N-09 page: the shared page frame, the state of the reading, the player (controls card, sheet, history, scope) and the foot line. */
export default function ReplayPage({ documentId, session, workHref }: { documentId: string; session: SessionMark | null; workHref: string }) {
  const { outcome, retry, current } = useReplay(documentId, session);
  // The threshold of a large paste is the faculty's, read from the process summary (the same read N-10 makes; the server
  // logs it). The replay never waits for it: until it lands, and when it does not, no paste is set apart.
  const [above, setAbove] = useState<{ id: string; value: number } | null>(null);
  const replayRead = outcome.kind === "ok";
  // One read for each work opened: the server logs every read as the teacher's look (PRODUCT §5 rule 17), so reading the
  // replay again ("Pokušaj ponovno") does not read the summary again. A read that failed may be made once more. An
  // answer that lands after another work was opened is dropped: `current` speaks only of the session, not of the work.
  const summaryFor = useRef<string | null>(null);
  useEffect(() => {
    if (!replayRead || summaryFor.current === documentId) return;
    summaryFor.current = documentId;
    void fetchProcessSummary(documentId, current).then((read) => {
      if (summaryFor.current !== documentId) return;
      if (read.kind !== "ok") summaryFor.current = null;
      else if (current()) setAbove({ id: documentId, value: read.summary.pastes.listedAboveCharacters });
    });
  }, [documentId, replayRead, current]);
  // F4-NAS-R12: the student, the kind of work and the assignment's title under the heading.
  const crumb = useTaskCrumb(documentId);
  let body: ReactNode;
  if (outcome.kind === "loading") body = <PageState kind="loading" label={m.loading} />;
  else if (outcome.kind === "ok") {
    const { player, sessions } = outcome;
    body = player.total === 0 && !player.entries.some((e) => e.entry === "gap")
      ? <PageState kind="empty" text={m.empty} />
      : (
        <>
          <N09Player key={documentId} player={player} sessions={sessions} intro={sessions.length > 0 ? m.introSessions : m.intro}
            pasteAbove={above !== null && above.id === documentId ? above.value : null} />
          <p className="meta">{m.foot}</p>
        </>
      );
  } else if (outcome.kind === "unavailable") body = <PageState kind="error" text={m.error} retryLabel={m.retry} onRetry={retry} />;
  else body = <PageState kind="empty" text={outcome.kind === "notFound" ? t.notFound : t.signedOut} />;
  return <PageFrame title={m.title} lede={crumb} back={{ href: workHref, label: m.backToWork }}>{body}</PageFrame>;
}
