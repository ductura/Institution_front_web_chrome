"use client";

// How the replay is shown (REP-5): the frame (dark "Grafit" or light), the text size and "Samo tekst". The frame and the size are
// a display preference kept only in this browser under a key of their own; they never reach the server and hold no work data.
// The sheet's paper (Papir / Tamni) stays in the sheet-theme store the editor shares.
import { useCallback, useState } from "react";

export type Frame = "dark" | "light";
export const ZOOMS = [0.9, 1, 1.15, 1.3] as const;
export type Zoom = (typeof ZOOMS)[number];
export const DISPLAY_KEY = "ductura.replay.display";
export type Display = { frame: Frame; zoom: Zoom };
export const DISPLAY_DEFAULT: Display = { frame: "dark", zoom: 1 };

/** Anything unknown is the default, so a stale or hand-edited value never breaks the window. */
export function parseDisplay(raw: unknown): Display {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try { value = JSON.parse(raw); } catch { return DISPLAY_DEFAULT; }
  }
  if (typeof value !== "object" || value === null) return DISPLAY_DEFAULT;
  const { frame, zoom } = value as { frame?: unknown; zoom?: unknown };
  return {
    frame: frame === "light" ? "light" : "dark",
    zoom: ZOOMS.find((z) => z === zoom) ?? 1,
  };
}

function storage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export function readDisplay(): Display {
  try { return parseDisplay(storage()?.getItem(DISPLAY_KEY)); } catch { return DISPLAY_DEFAULT; }
}

export function writeDisplay(display: Display): void {
  try { storage()?.setItem(DISPLAY_KEY, JSON.stringify(display)); } catch { /* the choice then lasts until the page closes */ }
}

/** The display choices of the window; `toggleTextOnly` is a plain function so a key handler can call it. */
export function useReplayDisplay() {
  const [display, setDisplay] = useState<Display>(readDisplay);
  const [textOnly, setTextOnly] = useState(false);
  const change = useCallback((patch: Partial<Display>) => {
    setDisplay((prev) => { const next = { ...prev, ...patch }; writeDisplay(next); return next; });
  }, []);
  const toggleTextOnly = useCallback(() => setTextOnly((v) => !v), []);
  return { frame: display.frame, zoom: display.zoom, setFrame: (frame: Frame) => change({ frame }), setZoom: (zoom: Zoom) => change({ zoom }),
    textOnly, setTextOnly, toggleTextOnly };
}

/** What kind of change a change is, said in words: a replacement takes text out and puts text in at once. */
export type ChangeKind = "replace" | "insert" | "paste" | "remove";
export function changeKindOf(removed: string, inserted: string, pasted: boolean): ChangeKind {
  if (removed !== "" && inserted !== "") return "replace";
  if (removed !== "") return "remove";
  return pasted ? "paste" : "insert";
}

/** A short piece of text for a row: the first characters, ended with an ellipsis when cut. */
export function shorten(text: string, max = 48): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const chars = Array.from(flat);
  return chars.length <= max ? flat : `${chars.slice(0, max - 1).join("")}…`;
}
