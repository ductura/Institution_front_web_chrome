"use client";

// One session of the work, opened from its column: what it did, on the paper of the editor, replayed in place word by word, and
// its changes, deletions and insertions as lists. The whole record is one click further, in the full window. Facts only (D-317).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { zagrebLocalMinute } from "@/lib/i18n/zagreb";
import { PanelTabs, LinkArrow } from "@ductura/ui";

import type { PageFormat } from "@/components/editor/pages/page-format";
import manuscript from "@/components/editor/layout-prefs/StudentManuscript.module.css";
import { replayBlocks, replaySources } from "@/components/replay/replay-view";
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { PaperSheet } from "../../../shared/work-paper/PaperSheet";
import paper from "../../../shared/work-paper/Paper.module.css";
import { duration } from "../../n10/model";
import { eventMessages } from "../event.messages.hr";
import { KindIcon } from "../KindIcon";
import { lookOfPin, type LookKind } from "../kinds";
import { sessionDate, sessionMinutes, type SessionSpan } from "../model";
import { brief, type ChangeGroup } from "../panel-model";
import { groupTitle } from "../PanelChanges";
import { sessionWords } from "../session-words";
import type { Histories } from "../video";
import { groupWords, type ChangedParagraph } from "../whole-word";
import { RemovedParagraphs } from "./RemovedParagraphs";
import { madeMessages as m } from "./messages.hr";
import { nearestStop, passageAt, rowEvidence, rowUnrecorded, sessionSheet, stopsOf, stripOf, wordStops } from "./session-panel";
import { SessionNote, SessionNotesState } from "../SessionNotes";
import { ThreadList, useThreads } from "./SessionContext";
import styles from "./SessionPanel.module.css";

const SPEEDS = [0.5, 1, 1.5, 2];
/** Rows drawn before the reader asks for more. */
const ROWS = 30;
const PHRASE = 160;

export type SessionPanelProps = {
  format?: PageFormat;
  player: Extract<ReplayPlayer, { ok: true }>; changes: readonly ReplayPlayerChange[]; spans: readonly SessionSpan[]; place: number; onChoose: (place: number) => void;
  /** The change the page stands on: a return from the window keeps its place. */
  current: number; blocked: boolean;
  groups: readonly ChangeGroup[]; kinds: ReadonlyMap<number, LookKind>; histories: Histories;
  texts: ReadonlyMap<number, { readonly removed: string; readonly inserted: string }>;
  paragraphs: ReadonlyMap<number, readonly ChangedParagraph[]>; chapterOf: ((blockId: string) => string | null) | undefined;
  onPlaySession: (from: HTMLElement, place: number) => void;
  onOpen: (from: HTMLElement, change: number) => void;
  onParagraph: (from: HTMLElement, id: string, change: number) => void;
  onLocalPlay: () => void;
  /** The list of every change with its filters, under the panel. */
  exploring: boolean; onExplore: () => void;
};

// Match the chart's Zagreb day even if a session crosses midnight in the reader's zone.
function SessionTime({ span }: { span: SessionSpan }) {
  const start = sessionDate(span.startedAt), end = sessionDate(span.endedAt);
  const clock = (iso: string) => zagrebLocalMinute(iso).slice(11, 16);
  const from = clock(span.startedAt), to = clock(span.endedAt);
  const minutes = sessionMinutes(span);
  return (
    <p>
      <span>{start}</span>
      <span>
        <time dateTime={span.startedAt}>{from}</time>
        {(start !== end || from !== to) && <>{" – "}<time dateTime={span.endedAt}>{start === end ? to : `${end} ${to}`}</time></>}
      </span>
      {minutes !== null && <span>{duration(minutes)}</span>}
      <span className={minutes !== null ? "visually-hidden" : undefined}>{m.changes(span.last - span.first + 1)}</span>
    </p>
  );
}

export function SessionPanel(props: SessionPanelProps) {
  const span = props.spans[props.place]!;
  return (
    <section className={`panel ${styles.card}`} aria-labelledby="rp-session" data-session-panel="">
      <header className={styles.head}>
        <h2 id="rp-session">{m.session(span.number)}</h2>
        <SessionTime span={span} />
        <div className={styles.navigation}>
          <button type="button" className={`btn secondary ${styles.explore}`} aria-controls="rp-details" aria-expanded={props.exploring} onClick={props.onExplore}
            aria-label={props.exploring ? m.hideChanges : m.explore} title={props.exploring ? m.hideChanges : m.explore}>
            <KindIcon name={props.exploring ? "close" : "search"} size={16} /><span>{props.exploring ? m.hideChanges : m.explore}</span>
          </button>
          <button type="button" className="btn secondary" disabled={props.place === 0} aria-label={m.previous} title={m.previous} onClick={() => props.onChoose(props.place - 1)}>
            <LinkArrow /><span>{m.previousShort}</span>
          </button>
          <button type="button" className="btn secondary" disabled={props.place === props.spans.length - 1} aria-label={m.next} title={m.next} onClick={() => props.onChoose(props.place + 1)}>
            <span>{m.nextShort}</span><LinkArrow />
          </button>
        </div>
      </header>
      <Session key={span.number} {...props} span={span} />
    </section>
  );
}

function Session({ format, player, changes, place, current, blocked, groups: all, kinds, histories, texts, paragraphs, chapterOf, onPlaySession, onOpen, onParagraph, onLocalPlay, span }: SessionPanelProps & { span: SessionSpan }) {
  const { first, last, number } = span;
  const groups = useMemo(() => all.filter((g) => g.first >= first && g.last <= last), [all, first, last]);
  const stops = useMemo(() => stopsOf({ first, last }, groups, texts), [first, last, groups, texts]);
  const words = useMemo(() => sessionWords(number, first, last, changes, paragraphs), [number, first, last, changes, paragraphs]);
  const wordPositions = useMemo(() => wordStops(stops, words), [stops, words]);
  const strip = useMemo(() => stripOf(stops, kinds, wordPositions), [stops, kinds, wordPositions]);
  // 0 is the work as the session found it. The session opens at its end, with everything it did on the sheet.
  const placeOf = (change: number) => stops.findIndex((stop) => stop >= change) + 1;
  const opened = () => (current <= first || current > last ? stops.length : placeOf(current));
  const [at, setAt] = useState(opened);
  const [followed, setFollowed] = useState(current);
  if (followed !== current) { setFollowed(current); setAt(opened()); }
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const threads = useThreads();
  const count = threads instanceof Map ? threads.get(span.number)?.length ?? 0 : undefined;
  const [tab, setTab] = useState("text");
  const stop = at === 0 ? null : stops[at - 1]!;
  const word = wordPositions[at - 1];
  const changeLabel = stop === null ? m.start : m.changeOf(stop - first + 1, last - first + 1);

  useEffect(() => {
    if (!playing) return;
    if (blocked || at >= stops.length) { setPlaying(false); return; }
    // Long enough to read what comes next.
    const written = texts.get(stops[at]!)?.inserted.length ?? 0;
    const timer = setTimeout(() => setAt(at + 1), (190 + Math.min(written, 40) * 20) / speed);
    return () => clearTimeout(timer);
  }, [playing, blocked, at, stops, texts, speed]);
  useEffect(() => {
    const pause = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);

  const shown = stop === null ? null : groups.find((g) => stop >= g.first && stop <= g.last) ?? null;
  const passage = useMemo(() => passageAt(changes, { first, last }, stop, shown), [changes, first, last, stop, shown]);
  const before = useMemo(() => replayBlocks(player.documentBefore(first)) ?? [], [player, first]);
  const document_ = useMemo(() => (stop === null ? player.documentBefore(first) : player.documentAt(stop)), [player, first, stop]);
  const sheet = useMemo(() => sessionSheet(before, replayBlocks(document_) ?? [], first - 1, stop ?? first - 1, passage, histories, kinds), [before, document_, first, stop, passage, histories, kinds]);
  const here = useMemo(() => new Set(shown?.blockId == null ? [] : [shown.blockId]), [shown]);

  // The sheet follows the writing inside its own frame; the page stays where it is.
  const frame = useRef<HTMLDivElement>(null);
  const passageStart = passage.values().next().value;
  useEffect(() => { if (frame.current) frame.current.scrollTop = 0; }, [passageStart]);
  useEffect(() => {
    const box = frame.current, block = shown?.blockId == null ? null : box?.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(shown.blockId)}"]`);
    if (!box || !block) return;
    const blockTop = block.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (blockTop < 0 || blockTop + Math.min(block.offsetHeight, box.clientHeight) > box.clientHeight) box.scrollTop += blockTop - box.clientHeight / 3;
  }, [shown, at]);

  const go = (to: number) => { setPlaying(false); setAt(to); };
  const toggle = () => {
    if (!playing) { onLocalPlay(); if (at >= stops.length) setAt(0); }
    setPlaying(!playing);
  };
  const openLabel = at === 0 || at === stops.length ? m.playSession : m.openHere;
  const list = (rows: readonly ChangeGroup[], none: string, part: "both" | "removed") => (
    <Rows changes={changes} rows={rows} none={none} part={part} kinds={kinds} paragraphs={paragraphs} chapterOf={chapterOf}
      onPick={(g) => { go(placeOf(g.last)); setTab("text"); }} onOpen={onOpen} />
  );
  const removed = groups.filter((g) => g.removed.trim() !== ""), pasted = groups.filter((g) => g.kind === "paste");
  return (
    <PanelTabs label={m.tabs} selected={tab} onChange={setTab} tabs={[
      { id: "text", label: m.text, content: (
        <>
          <div ref={frame} className={`${styles.frame} ${manuscript.frame}`} tabIndex={0} role="region" aria-label={m.sheet(span.number)}>
            <div className={paper.wrap} data-work-scroll="">
              {passage.size === 0 ? <p className={styles.none}>{m.noText}</p> : (
                <PaperSheet {...(format ? { format } : {})} notesAtFoot label={m.sheet(span.number)} nodes={sheet.nodes} highlights={sheet.marks} atoms={sheet.atoms} blocks={sheet.blocks} gone={sheet.gone} omitted={sheet.omitted}
                  sources={replaySources(document_)} touched={here} playing={playing} openHint={() => m.paragraph}
                  onOpenParagraph={(id) => { const from = frame.current?.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id)}"]`); if (from) onParagraph(from, id, stop ?? first); }} />
              )}
            </div>
          </div>
          <div className={styles.bar}>
            <button type="button" className={`btn ${styles.play}`} aria-label={playing ? m.pause : m.play} aria-pressed={playing} onClick={toggle}><KindIcon name={playing ? "pause" : "play"} size={18} /></button>
            <div className={styles.strip} style={{ "--at": `${(strip.ticks[at]! / strip.total) * 100}%` } as CSSProperties}>
              <span aria-hidden="true">{strip.parts.map((part, i) => <i key={i} data-tone={part.kind} style={{ flexGrow: part.width }} />)}</span>
              <input type="range" min={0} max={strip.total} value={strip.ticks[at]} aria-label={m.position} aria-valuetext={changeLabel}
                onKeyDown={(event) => {
                  const delta = event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : 0;
                  if (delta) { event.preventDefault(); go(Math.max(0, Math.min(stops.length, at + delta))); }
                }}
                onChange={(event) => go(nearestStop(strip.ticks, Number(event.target.value)))} />
            </div>
            <span className={styles.count}>{word == null ? changeLabel : `Riječ ${word} od ${words.count}`}</span>
            <div className={styles.playbackActions}>
              <select aria-label={m.speed} value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                {SPEEDS.map((v) => <option key={v} value={v}>{`${String(v).replace(".", ",")}×`}</option>)}
              </select>
              <button type="button" className={`btn secondary ${styles.launch}`} aria-label={openLabel} title={openLabel} onClick={(event) => (at === 0 || at === stops.length ? onPlaySession(event.currentTarget, place) : onOpen(event.currentTarget, stop!))}>
                <KindIcon name="work" size={17} />
              </button>
            </div>
          </div>
        </>
      ) },
      { id: "changes", label: m.list, count: { value: groups.length, label: m.rows(groups.length) }, content: list(groups, m.none, "both") },
      { id: "removed", label: m.removed, count: { value: removed.length, label: m.rows(removed.length) }, content: <>{tab === "removed" && <RemovedParagraphs changes={changes} histories={histories} player={player} first={first} last={last} onOpen={onOpen} />}{list(removed, m.noneRemoved, "removed")}</> },
      { id: "pasted", label: m.pasted, count: { value: pasted.length, label: m.rows(pasted.length) }, content: list(pasted, m.nonePasted, "both") },
      ...(threads === null ? [] : [
        { id: "comments", label: count === 0 ? "Komentari 0" : "Komentari", ...(count ? { count: { value: count, label: `Broj rasprava: ${count}` } } : {}), content: <ThreadList session={span.number} /> },
        { id: "note", label: "Bilješka", content: <><SessionNotesState /><SessionNote session={span.number} /></> },
      ]),
    ]} />
  );
}

function Rows({ changes, rows, none, part, kinds, paragraphs, chapterOf, onPick, onOpen }: Pick<SessionPanelProps, "changes" | "kinds" | "paragraphs" | "chapterOf" | "onOpen"> & {
  rows: readonly ChangeGroup[]; none: string; part: "both" | "removed"; onPick: (group: ChangeGroup) => void;
}) {
  const [most, setMost] = useState(ROWS);
  if (rows.length === 0) return <p className={styles.none}>{none}</p>;
  return (
    <>
      <p>{m.grouped}</p>
      <ol className={styles.rows}>
        {rows.slice(0, most).map((g) => {
          const evidence = rowEvidence(changes, g), unrecorded = rowUnrecorded(changes, g);
          const words = g.kind === "studio" ? null : groupWords(g, g.last, paragraphs);
          const [gone, put] = words === null || (words.removed === "" && words.inserted === "") ? [g.removed, g.inserted] : [words.removed, words.inserted];
          const kind = kinds.get(g.first) ?? lookOfPin(g), title = groupTitle(g), chapter = g.blockId === null ? null : chapterOf?.(g.blockId);
          return (
            <li key={g.first} data-tone={kind}>
              <button type="button" onClick={() => onPick(g)}>
                <span className={styles.kind}><KindIcon name={kind} />{title}</span>
                <span className={styles.words}>{gone.trim() !== "" && <del>{brief(gone, PHRASE)}</del>}{gone.trim() !== "" && part === "both" && put.trim() !== "" && " "}{part === "both" && put.trim() !== "" && <ins>{brief(put, PHRASE)}</ins>}</span>
                <span className={styles.chapter}>
                  {chapter}
                  {(evidence || unrecorded) && <small>{chapter && <br />}{eventMessages.level(evidence ?? undefined)}</small>}
                </span>
              </button>
              <button type="button" className={styles.open} aria-label={m.openChange(title, g.first)} title={m.openHere} onClick={(event) => onOpen(event.currentTarget, g.first)}><KindIcon name="play" size={14} /></button>
            </li>
          );
        })}
      </ol>
      {rows.length > most && <button type="button" className="btn secondary" onClick={() => setMost(most + ROWS * 3)}>{m.more(rows.length - most)}</button>}
    </>
  );
}
