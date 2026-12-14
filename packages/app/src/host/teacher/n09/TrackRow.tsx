"use client";

import { useLayoutEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { pluralHr } from "@/lib/i18n/hr";
import { n09Messages as m } from "./messages.hr";
import type { TrackWord } from "./trackWords";
import styles from "./Tracks.module.css";

type Props = {
  number: number; words: readonly TrackWord[]; active: boolean; index: number; progress: number; playing: boolean;
  onToggle: () => void; onSeek: (index: number) => void;
};

export function TrackRow({ number, words, active, index, progress, playing, onToggle, onSeek }: Props) {
  const lane = useRef<HTMLDivElement>(null);
  const tape = useRef<HTMLDivElement>(null);
  const needle = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; x: number; start: number; moved: boolean } | null>(null);
  const focusWord = useRef(false);
  const fraction = useRef(progress);
  const draw = useRef<() => void>(() => {});
  const count = useMemo(() => words.findLast((w) => !w.gap)?.sentence ?? 0, [words]);

  // Keep the DOM bounded even for a whole chapter. The offsets are local to the visible window.
  const first = Math.max(0, index - 48);
  const buttons = useMemo(() => words.slice(first, index + 97).map((w, j) => {
    const i = first + j;
    if (w.gap) return <span key={i} className={styles.word} data-gap="">{m.sourceGap}</span>;
    const gap = i > 0 && w.sentence !== words[i - 1]?.sentence;
    return (
      <button key={i} type="button" className={gap ? `${styles.word} ${styles.break10}` : styles.word}
        data-i={i} data-paste={w.paste || undefined} aria-current={i === index || undefined} tabIndex={i === index ? 0 : -1}>
        {w.text}
      </button>
    );
  }), [first, index, words]);

  useLayoutEffect(() => {
    const view = lane.current!, strip = tape.current!, head = needle.current!;
    const word = strip.children[index - first] as HTMLElement | undefined;
    if (!word) return;
    if (focusWord.current) word.focus({ preventScroll: true });
    focusWord.current = false;
    const measure = () => {
      const width = view.clientWidth;
      const scale = width ? view.getBoundingClientRect().width / width || 1 : 1;
      const base = strip.getBoundingClientRect().left;
      const start = ((word.previousElementSibling?.getBoundingClientRect().right ?? base) - base) / scale;
      const end = (word.getBoundingClientRect().right - base) / scale;
      draw.current = () => {
        const x = start + (end - start) * fraction.current;
        const anchor = Math.min(width * .42, Math.min(22, width * .05) + x);
        strip.style.transform = `translate3d(${anchor - x}px,0,0)`;
        head.style.transform = `translateX(${anchor}px)`;
        if (styles.panned) view.classList.toggle(styles.panned, x > anchor);
      };
      draw.current();
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [buttons, first, index]);

  useLayoutEffect(() => {
    fraction.current = progress;
    draw.current();
  }, [progress]);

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
    <section className={active ? `${styles.trackrow} ${styles.active}` : styles.trackrow} aria-label={m.markerLabel(number)}>
      <button type="button" className={styles.run} disabled={!words.length} aria-pressed={playing} onClick={onToggle}
        aria-label={`${playing ? "Pauziraj" : "Pokreni"} sesiju ${number}`}>
        <i aria-hidden="true" />
        <span><b>{m.markerLabel(number)}</b><small>{count} {pluralHr(count, "rečenica", "rečenice", "rečenica")}</small></span>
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
