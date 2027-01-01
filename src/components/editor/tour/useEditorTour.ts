"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { introLevel, introStep, rememberIntroStep } from "../../../lib/intro-memory";
import type { TourClose } from "./SpotlightTour";
import { trackTourProgress } from "./tour-progress";
import { BASIC_TITLES, TOUR_STEPS } from "./tour-steps";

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
    if (storage().getItem(key) === "1") {
      // A skip saved in another tab also supersedes this page's failed write.
      seenHere.delete(key);
      return true;
    }
  } catch { /* use the page fallback */ }
  return seenHere.has(key);
}

/** Written only by finishing or skipping: a tour closed with Esc comes back next time. */
export function markTourSeen(key: string, storage: Store): void {
  try {
    storage().setItem(key, "1");
    // A later device reset must also take effect without reloading the page.
    seenHere.delete(key);
  } catch { seenHere.add(key); }
}

/**
 * ED-PROTO-JEDNAKO (P3): the tour opens by itself only while nothing has the focus. A student already writing or
 * working in a field keeps the keyboard and the sheet; the tour is not marked seen, so it comes next time (and Pomoć has it).
 */
export function opensByItself(active: Element | null, body: Element | null): boolean {
  return active === null || active === body;
}

/** The modal windows on screen. Such a window lies over the guide, while the guide locks everything under itself. */
function modals(): Element[] {
  return Array.from(document.querySelectorAll("dialog[open]")).filter((dialog) => {
    // A browser that does not know ":modal" counts every open dialog.
    try { return dialog.matches(":modal"); } catch { return true; }
  });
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
    if (!key) return;
    if (tourSeen(key, store)) {
      // Says on the page that the tour will not open by itself, so a browser test need not wait for it.
      document.documentElement.dataset.editorTour = "seen";
      return () => { delete document.documentElement.dataset.editorTour; };
    }
    const tracker = trackTourProgress(key);
    tracking.current = tracker;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waiting: Element | null = null;
    // The local journal can enable an already mounted sheet. Until the delay
    // expires, a replacement or a loss of editability invalidates the timer.
    const ready = () => {
      const sheet = document.querySelector(EDITOR_SHEET);
      if (sheet === waiting) return;
      clearTimeout(timer);
      waiting = sheet;
      if (!sheet) return;
      timer = setTimeout(() => {
        booted.disconnect();
        if (!fromHelp.current && !tourSeen(key, store) && opensByItself(document.activeElement, document.body) && !modals().length) {
          // EF-237: whoever asked for the basics on the home gets the short tour by itself; Pomoć always has every step.
          const basic = introLevel(scope) === "basic";
          const remaining = tracker.remaining().filter((step) => !basic || BASIC_TITLES.includes(step.title));
          if (remaining.length) setSteps(remaining);
        }
      }, TOUR_DELAY_MS);
    };
    const booted = new MutationObserver(ready);
    booted.observe(document.body, { childList: true, subtree: true, attributeFilter: ["contenteditable"] });
    ready();
    return () => {
      tracker.stop();
      tracking.current = null;
      booted.disconnect();
      clearTimeout(timer);
    };
  }, [key, scope]);

  const start = useCallback(() => {
    fromHelp.current = true;
    setSteps(TOUR_STEPS);
  }, []);
  const close = useCallback((how: TourClose, title = "") => {
    // EF-219: a skipped or closed tour goes on from its step the next time it is shown.
    if (title) rememberIntroStep(scope, "editor", how === "finish" ? null : title);
    if (how !== "dismiss" && key) {
      tracking.current?.stop();
      tracking.current = null;
      markTourSeen(key, store);
    }
    setSteps(null);
  }, [key, scope]);
  // A window opened while the guide is shown (Ctrl+K, a notice) would be locked by it and stay frozen: the guide
  // gives way and, neither finished nor skipped, comes back next time.
  const open = steps !== null;
  useEffect(() => {
    if (!open) return;
    // The window the guide was started from may still be closing.
    const already = new Set(modals());
    const watch = new MutationObserver(() => { if (modals().some((dialog) => !already.has(dialog))) close("dismiss"); });
    watch.observe(document.body, { childList: true, subtree: true, attributeFilter: ["open"] });
    return () => watch.disconnect();
  }, [open, close]);

  return { open, steps: steps ?? [], startAt: introStep(scope, "editor"), start, close };
}
