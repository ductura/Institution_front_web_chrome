"use client";

// The rail of the replay (REP-2, as the prototype's): the session labels over the track, a 46 px SVG track of paper and word
// ticks with the part played in gold, the head, an invisible range on top for keys and assistive technology, the marks by
// kind (paste, deletion, replacement) grouped into packs by the width there is, a preview of the text under the pointer, and
// the legend. Nothing here speaks of time or of who wrote: the track runs over changes.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { editText } from "@/client/replay-record/replay-footnotes";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { annotationLabel } from "@/components/replay/replay-view";

import { n09Messages as m } from "./messages.hr";
import { railMessages as r } from "./rail.messages.hr";
import type { SessionSpan } from "./model";
import { excerptOf, hasRailKind, markPercent, packMarks, railMarksOf, type Histories, type Pack, type RailMark, type RailMarkKind } from "./video";
import { railBands } from "./rail-bands";
import styles from "./Rail.module.css";

type Point = { at: number; index: number; mark: RailMark };

const KINDS: readonly RailMarkKind[] = ["paste", "delete", "replace", "restore", "suggestion", "studio"];
const LEGEND_NAME: Record<RailMarkKind, string> = { paste: r.legendPaste, delete: r.legendDelete, replace: r.legendReplace, restore: r.legendRestore, suggestion: r.legendSuggestion, studio: r.legendStudio };
const DOT: Record<RailMarkKind, string> = { paste: styles.paste!, delete: styles.delete!, replace: styles.replace!, restore: styles.restore!, suggestion: styles.suggestion!, studio: styles.studio! };
const SHORT_BELOW_PX = 56;
const TRACK_H = 32;
const TAP_MS = 400;
const TAP_SLOP = 7;
const clamp = (x: number, low: number, high: number): number => Math.max(low, Math.min(x, high));

/** The label of one mark: by its change and its characters only. */
export const markLabel = (mark: RailMark): string => {
  const label = annotationLabel(mark);
  const change = mark.kind === "paste" ? m.markPaste(mark.index, m.chars(mark.chars))
    : mark.kind === "delete" ? m.markDelete(mark.index, m.chars(mark.chars))
      : mark.kind === "replace" ? r.markReplace(mark.index, m.chars(mark.chars)) : r.previewChange(mark.index);
  return label === null ? change : `${label}; ${change}`;
};

type Preview = { x: number; head: string; removed: string; inserted: string; list: string[] };

export function Rail({ steps, place, n, total, held, baseline = held ? n : null, spans, histories, changes = [], percent, session, onSeek }: {
  steps: readonly number[]; place: number; n: number; total: number; held: boolean; baseline?: number | null;
  spans: readonly SessionSpan[]; histories: Histories; percent: number; session: number | null;
  changes?: readonly ReplayPlayerChange[];
  onSeek: (to: number | null) => void;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(980);
  const [coarse] = useState(() => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse), (max-width: 620px)").matches);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [legend, setLegend] = useState<RailMarkKind | null>(null);
  const drag = useRef<{ id: number; x: number; moved: boolean; tag: Element } | null>(null);
  const touch = useRef<{ id: number; x: number; y: number; start: number; tag: Element | null; moved: boolean } | null>(null);
  const after = useRef<Element | null>(null);
  const dragging = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (bar === null) return;
    const read = () => setWidth(bar.clientWidth || 980);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(read);
    watch.observe(bar);
    return () => watch.disconnect();
  }, [steps.length]);

  // The baseline is a state the selection starts from, not a change made in it.
  useEffect(() => {
    setPreview(null);
    setOpened(null);
    setLegend(null);
  }, [steps, baseline]);

  const railMarks = useMemo(() => railMarksOf(histories, changes), [histories, changes]);
  const last = Math.max(1, steps.length - 1);
  const points = useMemo<Point[]>(() => railMarks.flatMap((mark) => {
    if (mark.index === baseline) return [];
    const at = markPercent(steps, mark.index);
    return at === null ? [] : [{ at: at / 100, index: mark.index, mark }];
  }), [railMarks, steps, baseline]);
  const size = coarse || width <= 900 ? 44 : 34;
  const packs = useMemo<Pack<Point>[]>(() => packMarks(points, width, size + 4), [points, width, size]);

  // The track: one paper per session, the words of its changes as short strokes (a miniature of the text, not a measure).
  const bands = useMemo(() => railBands(steps, spans), [steps, spans]);
  const { wordLengths, formatOnly } = useMemo(() => {
    const lengths = new Map<number, number[]>();
    const selected = new Set(steps);
    if (baseline !== null) selected.delete(baseline);
    // Share the preview decision with the slider without reading histories on every playback step.
    const formatOnly = new Set<number>();
    for (const change of changes) {
      if (change.kind === "format" && selected.has(change.index)) formatOnly.add(change.index);
    }
    for (const mark of railMarks) if (annotationLabel(mark) !== null) formatOnly.delete(mark.index);
    for (const history of histories.values()) for (const e of history) {
      if (e.entry !== "change" || !selected.has(e.index)) continue;
      const words = lengths.get(e.index) ?? [];
      const text = editText(e, " ");
      if (text.inserted || text.removed) formatOnly.delete(e.index);
      for (const word of (text.inserted || text.removed).split(/\s+/)) if (word) words.push(word.length);
      lengths.set(e.index, words);
    }
    return { wordLengths: lengths, formatOnly };
  }, [steps, histories, baseline, changes, railMarks]);

  const track = useMemo(() => {
    const papers: { a: number; length: number }[] = [];
    const strokes: string[] = [];
    bands.forEach(({ from, left, right }, i) => {
      const next = bands[i + 1];
      const a = left * width;
      const portion = (right - left) * width;
      const length = next ? portion - Math.min(6, portion / 5) : portion;
      papers.push({ a, length });
      const words = steps.slice(from, next?.from).flatMap((step) => wordLengths.get(step) ?? []);
      if (words.length === 0) return;
      const wide = width > 600;
      for (let row = 0; row < 4; row++) {
        let x = a + 7;
        let t = row * Math.ceil(Math.max(1, words.length) / 4);
        let guard = 0;
        while (x < a + length - 8 && guard++ < 300) {
          const wordLength = words[t++ % words.length]!;
          const sizeOf = Math.max(2, Math.min(wide ? 25 : 13, wordLength * (wide ? 2.45 : 1.55)));
          const dx = Math.min(sizeOf, a + length - x - 6);
          if (dx > 1) strokes.push(`M${x.toFixed(1)} ${(6.7 + row * 6.2).toFixed(1)}h${dx.toFixed(1)}`);
          x += dx + (wide ? 4 : 2.6);
        }
      }
    });
    return { papers, d: strokes.join("") };
  }, [bands, width, wordLengths, steps]);

  const labelShort = width < 440 || bands.some(({ left, right }) => (right - left) * width < SHORT_BELOW_PX);

  const placeAt = (clientX: number): number => {
    const rect = barRef.current?.getBoundingClientRect();
    if (rect === undefined) return 0;
    return clamp(Math.round(((clientX - rect.left) * last) / Math.max(rect.width, 1)), 0, steps.length - 1);
  };

  const previewAt = (index: number, pack: Pack<Point> | null = null) => {
    const j = clamp(Math.round(index), 0, steps.length - 1);
    const change = steps[j];
    if (change === undefined) return;
    const out: Preview = { x: pack?.x ?? (j * width) / last, head: r.previewStart, removed: "", inserted: "", list: [] };
    if (pack !== null && pack.entries.length > 1) {
      out.head = r.previewNear(pack.entries.length);
      out.list = pack.entries.map((e) => markLabel(e.mark));
    } else if (change > 0 && change === baseline) {
      out.head = r.previewBaseline;
    } else if (change > 0) {
      out.head = r.previewChange(change);
      Object.assign(out, excerptOf(histories, change));
      if (out.removed === "" && out.inserted === "") {
        const mark = railMarks.find((entry) => entry.index === change);
        const annotation = mark === undefined ? null : annotationLabel(mark);
        out.list = [annotation ?? (formatOnly.has(change) ? r.previewFormat : r.previewNoText)];
      }
    }
    setPreview(out);
  };

  const seekPlace = (j: number) => { const to = steps[j]; if (to !== undefined) onSeek(to); };

  // The native range can seek on touchstart, before a tap can be distinguished from a preview.
  // Leave keyboard, mouse and assistive input on the native control.
  useEffect(() => {
    const range = barRef.current?.querySelector("input");
    const preventSeek = (ev: TouchEvent) => ev.preventDefault();
    range?.addEventListener("touchstart", preventSeek, { passive: false });
    return () => range?.removeEventListener("touchstart", preventSeek);
  }, [steps.length]);

  const previewTarget = (tag: Element | null, x: number) => {
    const pack = tag && packs[Number(tag.getAttribute("data-pack"))];
    if (pack) previewAt(steps.indexOf(pack.entries[0]!.index), pack);
    else previewAt(placeAt(x));
  };

  const onPointerDown = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (!ev.isPrimary || ev.button !== 0) return;
    after.current = null;
    const tag = (ev.target as Element).closest("[data-pack]");
    if (ev.pointerType === "touch") {
      ev.preventDefault();
      touch.current = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, start: ev.timeStamp, tag, moved: false };
      setOpened(null);
      setLegend(null);
      previewTarget(tag, ev.clientX);
      return;
    }
    if (tag === null) { dragging.current = true; return; }
    drag.current = { id: ev.pointerId, x: ev.clientX, moved: false, tag };
    try { tag.setPointerCapture(ev.pointerId); } catch { /* a pointer that is gone */ }
  };
  const onPointerUp = (ev: ReactPointerEvent<HTMLDivElement>) => {
    const t = touch.current;
    if (!t || t.id !== ev.pointerId) return;
    touch.current = null;
    setPreview(null);
    const tap = !t.moved && ev.timeStamp - t.start < TAP_MS && Math.hypot(ev.clientX - t.x, ev.clientY - t.y) < TAP_SLOP;
    // A short tap on a mark still goes through its accessible button's click.
    if (!tap) after.current = t.tag;
    else if (!t.tag) seekPlace(placeAt(t.x));
  };
  const onPointerMove = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (ev.pointerType === "touch") {
      const t = touch.current;
      if (!t || t.id !== ev.pointerId) return;
      if (!t.moved && Math.hypot(ev.clientX - t.x, ev.clientY - t.y) < TAP_SLOP) return;
      t.moved = true;
      previewAt(placeAt(ev.clientX));
      return;
    }
    const d = drag.current;
    if (d !== null && d.id === ev.pointerId) {
      if (!d.moved && Math.abs(ev.clientX - d.x) < 4) return;
      d.moved = true;
      dragging.current = true;
      setOpened(null);
      const j = placeAt(ev.clientX);
      seekPlace(j);
      previewAt(j);
      return;
    }
    if (opened === null && !touch.current) previewTarget((ev.target as Element).closest("[data-pack]"), ev.clientX);
  };

  useEffect(() => {
    const end = (ev: PointerEvent) => {
      if (touch.current && touch.current.id !== ev.pointerId) return;
      if (touch.current) after.current = touch.current.tag;
      touch.current = null;
      const d = drag.current;
      if (d !== null && d.id === ev.pointerId) {
        if (d.moved && ev.type === "pointerup") after.current = d.tag;
        drag.current = null;
      }
      dragging.current = false;
      setPreview(null);
    };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => { window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); };
  }, []);

  // A picker closes on a press outside it and on Escape.
  useEffect(() => {
    if (opened === null && legend === null) return;
    const away = (ev: PointerEvent) => { if (!(ev.target instanceof Node && rootRef.current?.contains(ev.target))) { setOpened(null); setLegend(null); } };
    const key = (ev: KeyboardEvent) => { if (ev.key === "Escape") { setOpened(null); setLegend(null); } };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointerdown", away); window.removeEventListener("keydown", key); };
  }, [opened, legend]);

  const position = steps[place] === undefined ? "" : m.sliderValue(steps[place], total);
  const sliderValue = n > 0 && !held && steps[place] === n && formatOnly.has(n) ? r.formatValue(position) : position;
  const progress = steps.length <= 1 ? 0 : place / (steps.length - 1);
  const pw = Math.min(330, width * 0.9);
  // The legend offers what is drawn: with the replay narrowed to one paragraph, only the marks that are on the track.
  const legendMarks = legend === null ? [] : points.filter((p) => hasRailKind(p.mark, legend)).map((p) => p.mark);
  const picked = opened === null ? null : packs[opened] ?? null;
  const picker = (items: readonly RailMark[], label: string, key: string, close: () => void) => (
    <div className={styles.picker} role="group" aria-label={label} data-picker={key}>
      {items.length === 0 ? <span className={styles.pickerEmpty}>{r.legendEmpty}</span> : items.map((mark) => (
        <button key={mark.index} type="button" className={styles.pickerItem} aria-current={mark.index === n && !held ? "step" : undefined}
          onClick={() => { onSeek(mark.index); close(); }}>
          <i aria-hidden="true" className={`${styles.dot} ${DOT[mark.kind]}`} />
          <span>{markLabel(mark)}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div ref={rootRef} className={styles.root}
      onKeyDown={(ev) => {
        // Escape in an open picker closes the picker only; it does not reach the window's own Escape.
        if (ev.key === "Escape" && (opened !== null || legend !== null)) { ev.stopPropagation(); setOpened(null); setLegend(null); }
      }}>
      {steps.length > 0 && (
        <div className={styles.box} style={{ "--progress": `${progress * 100}%` } as CSSProperties}>
          <div className={styles.parts}>
            {bands.map(({ span, from, left, right }) => {
              if (span === null) return null;
              const label = labelShort ? r.sessionShort(span.number) : r.sessionLabel(span.number);
              return (
                <button key={span.number} type="button" className={styles.part} aria-current={span.number === session ? "true" : undefined}
                  style={{ left: `${left * 100}%`, width: `${(right - left) * 100}%` }} aria-label={`${label}, ${r.jumpToSession(span.number)}`}
                  title={r.sessionLabel(span.number)} onClick={() => seekPlace(from)}>
                  {label}
                </button>
              );
            })}
          </div>
          <div ref={barRef} className={styles.rail} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onLostPointerCapture={(ev) => {
              if (touch.current?.id !== ev.pointerId) return;
              after.current = touch.current.tag;
              touch.current = null;
              setPreview(null);
            }}
            onPointerLeave={() => { if (!dragging.current && !touch.current) setPreview(null); }}
            onClickCapture={(ev) => {
              if (after.current !== null && ev.detail > 0 && after.current.contains(ev.target as Node)) { ev.stopPropagation(); ev.preventDefault(); }
              after.current = null;
            }}>
            <div className={styles.score} aria-hidden="true">
              <svg viewBox={`0 0 ${width} ${TRACK_H}`} preserveAspectRatio="none">
                <defs>
                  <g id="rl-paper">{track.papers.map((p, i) => <rect key={i} x={p.a} y={0} width={p.length} height={TRACK_H} rx={4} />)}</g>
                  <path id="rl-words" strokeLinecap="round" strokeWidth={2.55} d={track.d} />
                  <clipPath id="rl-done"><rect x={0} y={-1} width={progress * width} height={TRACK_H + 3} /></clipPath>
                </defs>
                <use href="#rl-paper" fill="var(--rl-weak)" />
                <use href="#rl-words" stroke="var(--rl-dim)" opacity={0.42} />
                <g clipPath="url(#rl-done)">
                  <use href="#rl-paper" fill="var(--rl-accent)" opacity={0.15} />
                  <use href="#rl-words" stroke="var(--rl-accent)" opacity={0.93} />
                </g>
                {track.papers.map((p, i) => <rect key={i} x={p.a} y={0} width={p.length} height={TRACK_H} rx={4} fill="none" stroke="var(--rl-weak)" />)}
              </svg>
            </div>
            <div className={styles.head} aria-hidden="true" />
            <label htmlFor="rp-r" className="visually-hidden">{m.slider}</label>
            <input type="range" id="rp-r" className={styles.seek} min={0} max={steps.length - 1} value={place} aria-valuetext={sliderValue}
              list={spans.length > 0 ? "rp-marks" : undefined} onChange={(e) => { seekPlace(e.currentTarget.valueAsNumber); }} />
            {packs.length > 0 && (
              <ul className={styles.marks} aria-label={m.marksLabel}>
                {packs.map((pack, i) => {
                  const many = pack.entries.length > 1;
                  const first = pack.entries[0]!;
                  const label = many ? r.pack(pack.entries.length, first.index, pack.entries[pack.entries.length - 1]!.index) : markLabel(first.mark);
                  const here = pack.entries.some((e) => e.index === n) && !held;
                  return (
                    <li key={first.index} style={{ left: `${pack.x}px` }}>
                      <button type="button" className={`${styles.tag} ${here ? styles.on : ""}`} data-pack={i} aria-label={label} title={label}
                        aria-current={here ? "step" : undefined} aria-expanded={many ? opened === i : undefined} aria-haspopup={many ? "true" : undefined}
                        onClick={() => { if (many) { setOpened(opened === i ? null : i); setLegend(null); setPreview(null); } else onSeek(first.index); }}>
                        {many ? <span className={styles.pack}>{pack.entries.length}</span> : <i aria-hidden="true" className={`${styles.dot} ${DOT[first.mark.kind]}`} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {spans.length > 0 && (
              <datalist id="rp-marks" aria-label={m.markersLabel}>
                {bands.map(({ span, from }) => span === null ? null : (
                  <option key={span.number} value={from} label={m.markerLabel(span.number)} />
                ))}
              </datalist>
            )}
          </div>
          {preview !== null && opened === null && (
            <div className={styles.preview} aria-hidden="true" style={{ left: `${clamp(preview.x - pw / 2, 0, Math.max(0, width - pw))}px` }}>
              <small>{preview.head}</small>
              <div className={styles.tipline}>
                {preview.list.length > 0 ? preview.list.map((line, i) => <span key={i} className={styles.tipRow}>{line}</span>)
                  : <>{preview.removed !== "" && <del>{preview.removed}</del>}{preview.removed !== "" && preview.inserted !== "" ? " " : ""}{preview.inserted !== "" && <mark>{preview.inserted}</mark>}</>}
              </div>
            </div>
          )}
          {picked !== null && picker(picked.entries.map((e) => e.mark), r.packPicker, "pack", () => setOpened(null))}
          {legend !== null && picker(legendMarks, LEGEND_NAME[legend], "legend", () => setLegend(null))}
        </div>
      )}
      <div className={styles.strip}>
        <div className={styles.legend} role="group" aria-label={r.legendLabel}>
          {KINDS.filter((kind) => kind !== "studio" && kind !== "restore" && kind !== "suggestion" || points.some((p) => hasRailKind(p.mark, kind))).map((kind) => (
            <button key={kind} type="button" className={styles.lgbtn} aria-expanded={legend === kind} aria-haspopup="true"
              onClick={() => { setLegend(legend === kind ? null : kind); setOpened(null); setPreview(null); }}>
              <i aria-hidden="true" className={`${styles.dot} ${DOT[kind]}`} />{LEGEND_NAME[kind]}
            </button>
          ))}
        </div>
        <p className={styles.note}>{r.note}</p>
      </div>
      <span className="visually-hidden">{m.position(session, percent)}</span>
    </div>
  );
}
