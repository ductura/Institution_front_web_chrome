"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { elementsById } from "../comments/along-text";
import styles from "./margin.module.css";

type Root = RefObject<HTMLDivElement | null>;
type Pin = { number: number; top: number; start: number; answered: boolean; required: boolean };
type Layout = { pins: Pin[]; left: number; top: number; height: number; length: number };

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

// Geometry is read only. The marks, selection and verified editor document stay untouched.
function measure(view: HTMLElement, root: HTMLElement, stage: HTMLElement, placed: readonly PlacedThread[]): Layout {
  const box = view.getBoundingClientRect();
  const origin = stage.getBoundingClientRect();
  const paper = root.querySelector("[data-paper]") ?? root.closest("[data-paper]") ?? root;
  const edge = paper.getBoundingClientRect().right;
  const column = paper.querySelector('[role="document"]') ?? paper.querySelector("[data-node-id]");
  const left = (edge + (column?.getBoundingClientRect().right ?? edge - 44)) / 2 - origin.left;
  const blocks = elementsById(root);
  const pins: Pin[] = [];
  for (const { thread, range, pending } of placed) {
    if (!range || pending || thread.state === "resolved") continue;
    const block = blocks.get(range.nodeId);
    if (!block || !block.getClientRects().length) continue;
    const mark = firstLine(block, range.start);
    const y = mark ? mark.top + mark.height / 2 : block.getBoundingClientRect().top + 16;
    pins.push({ number: thread.number, start: range.start, top: y - box.top + view.scrollTop,
      answered: thread.state === "answered", required: thread.mandatory === true });
  }
  pins.sort((a, b) => a.top - b.top || a.start - b.start);
  // Keep the tap targets separate when several comments refer to the same line.
  let previous = -32;
  for (const pin of pins) {
    pin.top = Math.max(pin.top, previous + 32);
    previous = pin.top;
  }
  return { pins, left, top: box.top - origin.top, height: view.clientHeight, length: view.scrollHeight };
}

export default function MarginMap({ scroll, manuscript, placed, onSelect }: {
  scroll: Root; manuscript: Root; placed: readonly PlacedThread[]; onSelect: (number: number) => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const view = scroll.current, root = manuscript.current, stage = layer.current?.parentElement;
    if (!view || !root || !stage || !placed.length) { setLayout(null); return; }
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
    if (layout && (pin.top - offset < 15 || pin.top - offset > layout.height - 15)) {
      scroll.current?.scrollTo({ top: pin.top - layout.height / 2 });
    }
    onSelect(pin.number);
  };
  const draw = ({ pins, left, top, height, length }: Layout) => {
    if (!length || !pins.length || !placed.length) return null;
    // On dense pages one map stop represents nearby pins. All pins remain available beside the text.
    let last = -26;
    return <nav className={styles.map} aria-label="Karta komentara" style={{ top, height }}>
      <i aria-hidden="true" style={{ top: offset / length * height, height: height / length * height }} />
      {pins.map((pin) => {
        const y = 16 + pin.top / length * (height - 32);
        if (y - last < 26) return null;
        last = y;
        const label = `Pronađi komentar ${pin.number}`;
        return <button type="button" className={styles.tick} key={pin.number} style={{ top: y }}
          aria-label={label} title={label} onClick={() => select(pin)}>
          <span data-kind={pin.required ? "required" : pin.answered ? "answered" : "open"} />
        </button>;
      })}
      {pins.map((pin) => {
        const y = pin.top - offset;
        if (y < 15 || y > height - 15) return null;
        return <button type="button" className={styles.pin} key={pin.number} style={{ left, top: y }}
          aria-label={`Otvori komentar ${pin.number}`} onClick={() => select(pin)}>
          <span>{pin.number}</span>
        </button>;
      })}
    </nav>;
  };
  return <div ref={layer} className={styles.layer}>{layout && draw(layout)}</div>;
}
