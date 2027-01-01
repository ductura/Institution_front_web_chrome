// ED-CIJELI (toolbar2.js CMD): the palette's "Sadržaj na listu" and others act on state the toolbar owns (the per-work
// sheet-toc key, the speech control), so the palette asks through this event and the toolbar answers while it can.
import { useEffect, useRef } from "react";

export type ToolbarPaletteRequest = "sheetToc" | "dictate" | "nextChange" | "prevChange" | "characters" | "diff" | "citation"
  // ED-OGL-3C: the sample's Umetanje and Oblikovanje entries answered by the toolbar's own hosts (sample-c-answers.tsx).
  | "link" | "formula" | "inlineFormula" | "chem" | "codeBlock" | "pageBreak" | "workParts" | "cover" | "marker" | "caseMenu" | "editTable"
  // "Označi mjesto": ToolbarBookmarks marks the paragraph at the cursor.
  | "bookmark"
  // "Struktura": the window that adds the missing sections.
  | "structure"
  // ED-POB-76: the right click's chart (TextMenu), the variant choice (the toolbar) and Ctrl+S (manual-copy.ts).
  | "chartBar" | "chartLine" | "chartScatter" | "chartPie" | "variantKeep" | "variantAsk" | "manualCopy";

export const TOOLBAR_PALETTE_EVENT = "ductura:toolbar-palette-request";
const EVENT = TOOLBAR_PALETTE_EVENT;
const offers = new Map<ToolbarPaletteRequest, number>();

/** Asks the toolbar to do one thing; false when nothing answered. */
export function requestToolbarAction(name: ToolbarPaletteRequest, target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent<ToolbarPaletteRequest>(EVENT, { detail: name, cancelable: true }));
}

/** True while the toolbar can do it (the dictation control exists, a work is open). */
export const toolbarActionOffered = (name: ToolbarPaletteRequest): boolean => (offers.get(name) ?? 0) > 0;

/** Marks `name` as offered; the returned function withdraws it. */
export function offerToolbarAction(name: ToolbarPaletteRequest): () => void {
  offers.set(name, (offers.get(name) ?? 0) + 1);
  let taken = false;
  return () => {
    if (taken) return;
    taken = true;
    offers.set(name, (offers.get(name) ?? 1) - 1);
  };
}

/** The toolbar's side: while `enabled`, a request for `name` calls `run`. */
export function useToolbarActionRequest(name: ToolbarPaletteRequest, run: () => void, enabled = true): void {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (!enabled) return undefined;
    const asked = (event: Event) => {
      if ((event as CustomEvent<ToolbarPaletteRequest>).detail !== name) return;
      event.preventDefault();
      latest.current();
    };
    document.addEventListener(EVENT, asked);
    const withdraw = offerToolbarAction(name);
    return () => { document.removeEventListener(EVENT, asked); withdraw(); };
  }, [name, enabled]);
}
