"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { readJournalScope } from "../EditorPage.scope";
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

export function useEditorTour() {
  const [steps, setSteps] = useState<typeof TOUR_STEPS | null>(null);
  const tracking = useRef<ReturnType<typeof trackTourProgress> | null>(null);
  const fromHelp = useRef(false);
  const key = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let booted: MutationObserver | undefined;
    void readJournalScope().then((read) => {
      if (!active || read.kind !== "scope") return;
      const own = tourKey(read.scope);
      key.current = own;
      if (tourSeen(own, store)) return;
      const tracker = trackTourProgress(own);
      tracking.current = tracker;
      const start = () => {
        timer = setTimeout(() => {
          if (active && !fromHelp.current && !tourSeen(own, store) && opensByItself(document.activeElement, document.body)) {
            const remaining = tracker.remaining();
            if (remaining.length) setSteps(remaining);
          }
        }, TOUR_DELAY_MS);
      };
      if (document.querySelector(EDITOR_SHEET) !== null) return start();
      booted = new MutationObserver(() => {
        if (document.querySelector(EDITOR_SHEET) === null) return;
        booted?.disconnect();
        start();
      });
      booted.observe(document.body, { childList: true, subtree: true });
    }).catch(() => { /* The tour remains available from Pomoć. */ });
    return () => {
      active = false;
      tracking.current?.stop();
      tracking.current = null;
      booted?.disconnect();
      clearTimeout(timer);
    };
  }, []);

  const start = useCallback(() => {
    fromHelp.current = true;
    setSteps(TOUR_STEPS);
  }, []);
  const close = useCallback((how: TourClose) => {
    if (how !== "dismiss" && key.current !== null) {
      tracking.current?.stop();
      tracking.current = null;
      markTourSeen(key.current, store);
    }
    setSteps(null);
  }, []);
  return { open: steps !== null, steps: steps ?? [], start, close };
}
