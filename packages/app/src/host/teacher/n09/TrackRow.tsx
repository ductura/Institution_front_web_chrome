"use client";

import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { sessionDate } from "./model";
import { sessionColors } from "../session-colors";
import { n09Messages as m } from "./messages.hr";
import type { TrackWord } from "./trackWords";
import styles from "./Tracks.module.css";

type Props = {
  defer?: boolean; number: number; date: string; order: number; words: readonly TrackWord[]; active: boolean; index: number; motion: React.RefObject<((value: number) => void) | null>; playing: boolean;
  onToggle: () => void; onSeek: (index: number) => void;
};

export function TrackRow({ defer = false, number, date, order, words, active, index, motion, playing, onToggle, onSeek }: Props) {
  const lane = useRef<HTMLDivElement>(null);
  const tape = useRef<HTMLDivElement>(null);
  const needle = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number; start: number; moved: boolean } | null>(null);
  const focusWord = useRef(false);
  const fraction = useRef(0);
  const draw = useRef<() => void>(() => {});
  // Keep the session button and the lane height even when the words are far
  // outside the viewport. Never unmount the active row or keyboard focus.
  const [near, setNear] = useState(!defer || order < 12);
  const [focused, setFocused] = useState(false);
  const renderWords = !defer || near || active || focused || typeof IntersectionObserver === "undefined";
  useLayoutEffect(() => {
    const view = lane.current;
    if (!defer || !view || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setNear(entry.isIntersecting);
    }, { rootMargin: "600px 0px" });
    observer.observe(view);
    return () => observer.disconnect();
  }, [defer]);
  const label = m.markerLabel(number) + " " + sessionDate(date);

  // Keep the DOM bounded even for a whole chapter. The offsets are local to the visible window.
  const first = Math.max(0, index - 48);
  const buttons = useMemo(() => !renderWords ? null : words.slice(first, index + 97).map((w, j) => {
    const i = first + j;
    if (w.gap) return <span key={i} className={styles.word} data-gap="">{m.sourceGap}</span>;
    const gap = i > 0 && w.source !== words[i - 1]?.source;
    return (
      <button key={i} type="button" className={gap ? `${styles.word} ${styles.break10}` : styles.word}
        data-i={i} aria-current={active && i === index ? "step" : undefined} tabIndex={i === index ? 0 : -1}>
        {w.text}
      </button>
    );
  }), [first, index, words, active, renderWords]);

  useLayoutEffect(() => {
    const view = lane.current!, strip = tape.current!, head = needle.current!;
    const word = strip.children[index - first] as HTMLElement | undefined;
    if (!word) return;
    if (focusWord.current) word.focus({ preventScroll: true });
    focusWord.current = false;
    // Commit a new word at the preceding word's right edge before paint.
    fraction.current = 0;
    const measure = () => {
      const width = view.clientWidth;
      const scale = width ? view.getBoundingClientRect().width / width || 1 : 1;
      const rect = strip.getBoundingClientRect();
      const base = rect.left;
      const length = rect.width / scale;
      const start = ((word.previousElementSibling?.getBoundingClientRect().right ?? base) - base) / scale;
      const end = index === words.length - 1 ? length : (word.getBoundingClientRect().right - base) / scale;
      const overflow = Math.max(0, length - width);
      const margin = Math.min(Math.max(0, width - length), order * width * .099);
      draw.current = () => {
        const x = start + (end - start) * fraction.current;
        const shift = Math.min(overflow, Math.max(0, x - width * .55));
        strip.style.transform = `translate3d(${margin - shift}px,0,0)`;
        const left = Math.max(0, Math.min(width - 2, margin + x - shift - 1, margin + length - shift - 2));
        head.style.transform = `translate3d(${left}px,0,0)`;
        view.dataset.edge = !overflow ? "full" : shift < 1 ? "right" : shift >= overflow - 1 ? "left" : "both";
      };
      draw.current();
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [buttons, first, index, order, words.length]);

  useLayoutEffect(() => {
    if (!active) return;
    motion.current = (value) => { fraction.current = value; draw.current(); };
    fraction.current = 0;
    draw.current();
    return () => { motion.current = null; };
  }, [active, motion]);

  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if ((e.buttons & 1) === 0) { drag.current = null; return; }
    const delta = d.x - e.clientX;
    if (!d.moved) {
      if (Math.abs(delta) < 5) return;
      e.currentTarget.setPointerCapture?.(d.id);
      d.moved = true;
    }
    const items = tape.current!.children;
    const origin = items[d.start - first];
    if (!origin) return;
    const r = origin.getBoundingClientRect();
    const x = (r.left + r.right) / 2 + delta;
    const next = Array.from(items).findIndex((el) => el.getBoundingClientRect().right >= x);
    const target = first + (next < 0 ? items.length - 1 : next);
    if (words[target]?.gap) return;
    if (Math.abs(target - d.start) > 24) {
      d.x = e.clientX;
      d.start = target;
    }
    if (target !== index || playing) onSeek(target);
  }

  function keys(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    let target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: words.length - 1 }[e.key];
    if (target === undefined && e.key !== " ") return;
    e.stopPropagation();
    e.preventDefault();
    if (target === undefined) {
      if (!e.repeat) onToggle();
      return;
    }
    const direction = e.key === "ArrowLeft" || e.key === "End" ? -1 : 1;
    while (words[target]?.gap) target += direction;
    if (target >= 0 && target < words.length && target !== index) {
      focusWord.current = true;
      onSeek(target);
    }
  }

  return (
    <section onFocus={defer ? () => setFocused(true) : undefined}
      onBlur={defer ? e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); } : undefined}
      className={active ? `${styles.trackrow} ${styles.active}` : styles.trackrow} aria-label={m.markerLabel(number)} style={{ "--tone": sessionColors[order % sessionColors.length] } as React.CSSProperties}>
      <button type="button" className={styles.run} disabled={!words.length} aria-pressed={playing} onClick={onToggle}
        aria-label={`${label}, ${playing ? "Pauziraj" : "Pokreni"}`}>
        <i aria-hidden="true" />
        <span><b>{m.markerLabel(number)}</b>{" "}<small>{sessionDate(date)}</small></span>
      </button>
      <div ref={lane} className={styles.lane} onKeyDown={keys}
        onPointerDown={(e) => {
          if (e.isPrimary && e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, start: index, moved: false };
        }}
        onPointerMove={move}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onClick={(e) => {
          const word = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-i]");
          if (word) onSeek(Number(word.dataset.i));
        }}>
        <div ref={tape} className={styles.tape}>{buttons}</div>
        <span ref={needle} aria-hidden="true" className={styles.needle} />
      </div>
    </section>
  );
}
