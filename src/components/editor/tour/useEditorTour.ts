"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { TourClose } from "./SpotlightTour";
import { trackTourProgress } from "./tour-progress";
import { TOUR_STEPS } from "./tour-steps";

/** The tour opens by itself this long after the sheet is ready. */
export const TOUR_DELAY_MS = 700;
/** The sheet the student writes in; the delay starts once it is there. */
const EDITOR_SHEET = '.ProseMirror[contenteditable="true"]';

const seenHere = new Set<string>();
type Store = () => Pick<Storage, "getItem" | "setItem">;

/** Same key as the earlier first-steps guide, so a student who finished it is not shown the tour again by surprise. */
export function tourKey(scope: string) {
  return `ductura:editor-onboarding:v1:${scope}`;
}

export function tourSeen(key: string, storage: Store): boolean {
  try {
    return storage().getItem(key) === "1" || seenHere.has(key);
  } catch {
    return seenHere.has(key);
  }
}

/** Written only by finishing or skipping: a tour closed with Esc comes back next time. */
export function markTourSeen(key: string, storage: Store): void {
  seenHere.add(key);
  try {
    storage().setItem(key, "1");
  } catch { /* Kept for this page only. */ }
}

/**
 * ED-PROTO-JEDNAKO (P3): the tour opens by itself only while nothing has the focus. A student already writing or
 * working in a field keeps the keyboard and the sheet; the tour is not marked seen, so it comes next time (and Pomoć has it).
 */
export function opensByItself(active: Element | null, body: Element | null): boolean {
  return active === null || active === body;
}

const store = () => window.localStorage;

// The work already resolved its journal scope. Do not ask again or assign early
// actions to a person identified later. Without a scope only manual Help works.
export function useEditorTour(scope: string | null) {
  const [steps, setSteps] = useState<typeof TOUR_STEPS | null>(null);
  const tracking = useRef<ReturnType<typeof trackTourProgress> | null>(null);
  const fromHelp = useRef(false);
  const key = scope ? tourKey(scope) : null;

  useEffect(() => {
    if (!key || tourSeen(key, store)) return;
    const tracker = trackTourProgress(key);
    tracking.current = tracker;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let booted: MutationObserver | undefined;
    const start = () => {
      timer = setTimeout(() => {
        if (!fromHelp.current && !tourSeen(key, store) && opensByItself(document.activeElement, document.body)) {
          const remaining = tracker.remaining();
          if (remaining.length) setSteps(remaining);
        }
      }, TOUR_DELAY_MS);
    };
    if (document.querySelector(EDITOR_SHEET) !== null) start();
    else {
      booted = new MutationObserver(() => {
        if (document.querySelector(EDITOR_SHEET) === null) return;
        booted?.disconnect();
        start();
      });
      booted.observe(document.body, { childList: true, subtree: true });
    }
    return () => {
      tracker.stop();
      tracking.current = null;
      booted?.disconnect();
      clearTimeout(timer);
    };
  }, [key]);

  const start = useCallback(() => {
    fromHelp.current = true;
    setSteps(TOUR_STEPS);
  }, []);
  const close = useCallback((how: TourClose) => {
    if (how !== "dismiss" && key) {
      tracking.current?.stop();
      tracking.current = null;
      markTourSeen(key, store);
    }
    setSteps(null);
  }, [key]);
  return { open: steps !== null, steps: steps ?? [], start, close };
}
