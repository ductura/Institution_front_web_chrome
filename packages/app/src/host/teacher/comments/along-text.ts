// ED-131 („Uz tekst”, prototype mentor3.js `m3Align`): the mentor's comments beside the part of the
// text that is on screen. The list keeps only the threads whose paragraph can be seen, in text
// order; the others come back when the mentor reaches their text. Only the client: positions are
// read from the text on screen (`data-node-id`), nothing is sent or stored.
import { useEffect, useState } from "react";

import type { PlacedThread } from "@/components/teacher/TeacherComments";

/** A vertical stretch of the screen, in viewport pixels. */
export type Band = { readonly top: number; readonly bottom: number };

/** Prototype `wide()`: the text and the panel side by side (innerWidth > 1050). */
export const ALONG_WIDE = "(min-width: 1051px)";
/** Prototype margin: a paragraph counts as seen once more than 4 px of it is on screen. */
const EDGE = 4;

/**
 * The threads whose paragraph is on screen, top to bottom (then by place in the paragraph).
 * A thread that is not placed in the text, or whose paragraph is not drawn, is left out.
 */
export function alongText(placed: readonly PlacedThread[], bandOf: (nodeId: string) => Band | null, view: Band): PlacedThread[] {
  const seen: { p: PlacedThread; y: number; i: number }[] = [];
  placed.forEach((p, i) => {
    if (p.range === null) return;
    const band = bandOf(p.range.nodeId);
    if (band === null || band.bottom <= view.top + EDGE || band.top >= view.bottom - EDGE) return;
    seen.push({ p, y: band.top, i });
  });
  seen.sort((a, b) => a.y - b.y || (a.p.range?.start ?? 0) - (b.p.range?.start ?? 0) || a.i - b.i);
  return seen.map((x) => x.p);
}

/** Every drawn paragraph of the text root by its node id, read in one pass (not one query per paragraph). */
export function elementsById(root: HTMLElement): ReadonlyMap<string, Element> {
  const byId = new Map<string, Element>();
  for (const el of root.querySelectorAll("[data-node-id]")) {
    const id = el.getAttribute("data-node-id");
    // The first one in document order wins, as the earlier search did.
    if (id !== null && !byId.has(id)) byId.set(id, el);
  }
  return byId;
}

/** The paragraph's band on screen, read from the map of `elementsById`; null when it is not drawn. */
export function bandIn(elements: ReadonlyMap<string, Element>, nodeId: string): Band | null {
  const el = elements.get(nodeId);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom };
}

/** What of the text root can be seen: the root's band cut to the window. */
export function viewOf(root: HTMLElement): Band {
  const r = root.getBoundingClientRect();
  return { top: Math.max(0, r.top), bottom: Math.min(window.innerHeight, r.bottom) };
}

/**
 * Grows by one whenever the page or a scrolling part of it moves, or the window changes size,
 * at most once a frame; nothing is listened to while `on` is false.
 */
export function useScreenTick(on: boolean): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    let frame = 0;
    const later = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; setTick((n) => n + 1); });
    };
    document.addEventListener("scroll", later, { capture: true, passive: true });
    window.addEventListener("resize", later);
    return () => {
      document.removeEventListener("scroll", later, { capture: true });
      window.removeEventListener("resize", later);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [on]);
  return tick;
}
