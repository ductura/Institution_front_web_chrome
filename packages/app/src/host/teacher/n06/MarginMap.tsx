"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { threadKind } from "../comments/model";
import { elementsById } from "../comments/along-text";
import styles from "./margin.module.css";

type Root = RefObject<HTMLDivElement | null>;
type Pin = {
  number: number; y: number; start: number; answered: boolean; kind: ReturnType<typeof threadKind>;
  anchor: number; quote: string;
};
type Chapter = { id: string; label: string; y: number };
type Layout = {
  pins: Pin[]; chapters: Chapter[]; stops: Map<number, number>; left: number;
  mapTop: number; height: number; length: number;
};

// A rendered quote can span several marks or share a paragraph with other quotes.
// Measure its first character without taking over the user's selection.
function firstLine(block: Element, offset: number) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest("[data-atom]")) continue;
    const length = node.textContent?.length ?? 0;
    if (offset >= length) { offset -= length; continue; }
    const span = document.createRange();
    span.setStart(node, offset);
    span.setEnd(node, offset + 1);
    return span.getClientRects()[0];
  }
  return undefined;
}

/**
 * One numbered spot per open thread that stands in the drawn text, top to bottom, in viewport pixels;
 * `number` is the number of the thread's card.
 */
export function pinSpots(blocks: ReadonlyMap<string, Element>, placed: readonly PlacedThread[]) {
  const spots = [];
  for (const { thread, range, pending } of placed) {
    if (!range || pending || thread.state === "resolved") continue;
    const block = blocks.get(range.nodeId);
    if (!block || !block.getClientRects().length) continue;
    const mark = firstLine(block, range.start);
    const rect = block.getBoundingClientRect();
    spots.push({ number: thread.number, start: range.start, y: mark ? mark.top + mark.height / 2 : rect.top + 16,
      rect, quote: thread.anchor?.quote.slice(0, 105) ?? "",
      answered: thread.state === "answered", kind: threadKind(thread) });
  }
  spots.sort((a, b) => a.y - b.y || a.start - b.start);
  // Keep the tap targets separate when several comments refer to the same line.
  let previous = -Infinity;
  for (const spot of spots) {
    spot.y = Math.max(spot.y, previous + 32);
    previous = spot.y;
  }
  return spots;
}

// Geometry is read only. The marks, selection and verified editor document stay untouched.
function measure(view: HTMLElement, root: HTMLElement, stage: HTMLElement, placed: readonly PlacedThread[]): Layout {
  const box = view.getBoundingClientRect();
  const origin = stage.getBoundingClientRect();
  const paper = root.querySelector("[data-paper]") ?? root.closest("[data-paper]") ?? root;
  const { right: edge, bottom } = paper.getBoundingClientRect();
  const fromTop = view.scrollTop - box.top;
  const column = paper.querySelector('[role="document"]') ?? paper.querySelector("[data-node-id]");
  const left = (edge + (column?.getBoundingClientRect().right ?? edge - 44)) / 2 - origin.left;
  const blocks = elementsById(root);
  const chapters: Chapter[] = [];
  for (const [id, el] of blocks) {
    if (!el.matches("h1,h2,h3,h4")) continue;
    const label = el.textContent?.trim();
    if (label) chapters.push({ id, label: label.slice(0, 100), y: el.getBoundingClientRect().top + fromTop });
  }
  const pins: Pin[] = pinSpots(blocks, placed).map(({ rect, ...pin }) =>
    ({ ...pin, y: pin.y + fromTop, anchor: rect.top + rect.height / 3 + fromTop }));
  // The timeline and work facts below the sheet are not part of the manuscript.
  const height = view.clientHeight;
  const length = Math.max(height, bottom + fromTop);
  const position = (y: number) => 16 + y / length * (height - 32);
  // Calculate the map once per layout, not on each scroll. Keep at least 26px between stops.
  const stops = new Map<number, number>();
  const occupied: number[] = [];
  const reserve = (y: number) => {
    if (occupied.some((other) => Math.abs(y - other) < 26)) return false;
    occupied.push(y);
    return true;
  };
  for (const pin of pins) {
    const y = position(pin.anchor);
    if (reserve(y)) stops.set(pin.number, y);
  }
  const visible = chapters.filter((chapter) => reserve(position(chapter.y)));
  return { pins, chapters: visible, stops, left, mapTop: box.top - origin.top, height, length };
}

export default function MarginMap({ scroll, manuscript, placed, onSelect }: {
  scroll: Root; manuscript: Root; placed: readonly PlacedThread[]; onSelect: (number: number) => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [offset, setOffset] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const comments = layer.current?.closest("[data-focus]")?.querySelector('[data-tool="comments"]');
    if (!comments) return;
    const sync = () => {
      const current = comments.querySelector<HTMLElement>('[data-thread-number][data-active="true"]');
      setActive(current ? Number(current.dataset.threadNumber) : null);
    };
    const observer = new MutationObserver(sync);
    observer.observe(comments, { subtree: true, childList: true, attributeFilter: ["data-active", "data-thread-number"] });
    sync();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const view = scroll.current, root = manuscript.current, stage = layer.current?.parentElement;
    if (!view || !root || !stage || typeof ResizeObserver === "undefined") { setLayout(null); return; }
    let frame = 0;
    const update = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setLayout(measure(view, root, stage, placed));
        setOffset(view.scrollTop);
      });
    };
    const move = () => setOffset(view.scrollTop);
    const resize = new ResizeObserver(update);
    resize.observe(view);
    resize.observe(root);
    for (const child of view.children) resize.observe(child);
    const changes = new MutationObserver(update);
    changes.observe(view, { subtree: true, childList: true, characterData: true, attributes: true });
    view.addEventListener("scroll", move, { passive: true });
    update();
    return () => {
      resize.disconnect();
      changes.disconnect();
      view.removeEventListener("scroll", move);
      cancelAnimationFrame(frame);
    };
  }, [scroll, manuscript, placed]);

  const select = (pin: Pin) => {
    if (layout && (pin.y - offset < 15 || pin.y - offset > layout.height - 15)) {
      scroll.current?.scrollTo({ top: pin.y - layout.height / 2 });
    }
    onSelect(pin.number);
  };
  const draw = ({ pins, chapters, stops, left, mapTop, height, length }: Layout) => {
    if (height < 32 || (!pins.length && !chapters.length)) return null;
    const position = (y: number) => 16 + y / length * (height - 32);
    const thumb = Math.min(offset, length - height) / length * height;
    return <nav className={styles.map} aria-label="Karta komentara" style={{ top: mapTop, height }}>
      <i aria-hidden="true" style={{ top: thumb, height: height / length * height }} />
      {chapters.map((chapter) =>
        <button type="button" className={styles.tick} key={chapter.id} style={{ top: position(chapter.y) }}
          aria-label={`Skoči na poglavlje ${chapter.label}`} title={chapter.label}
          onClick={() => scroll.current?.scrollTo({ top: chapter.y - 36 })}>
          <span data-kind="chapter" />
        </button>
      )}
      {pins.map((pin) => {
        const y = stops.get(pin.number);
        if (y === undefined) return null;
        const label = `Pronađi komentar ${pin.number}`;
        return <button type="button" className={styles.tick} key={pin.number} style={{ top: y }}
          aria-label={label} title={pin.quote ? `${label}, ${pin.quote}` : label} onClick={() => select(pin)}>
          <span data-kind={pin.kind === "must" ? "required" : pin.answered ? "answered" : "open"} />
        </button>;
      })}
      {pins.map((pin) => {
        const y = pin.y - offset;
        if (y < 15 || y > height - 15) return null;
        return <button type="button" className={styles.pin} key={pin.number} style={{ top: y, left }}
          data-kind={pin.kind} data-active={pin.number === active}
          aria-label={`Otvori komentar ${pin.number}`} onClick={() => select(pin)}>
          <span>{pin.number}</span>
        </button>;
      })}
    </nav>;
  };
  return <div ref={layer} className={styles.layer}>{layout && draw(layout)}</div>;
}
