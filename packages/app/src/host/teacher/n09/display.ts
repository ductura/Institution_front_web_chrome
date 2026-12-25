"use client";

// How the replay is shown (REP-5): the text size, the kind colours on the paper and "Samo tekst". These preferences stay in
// this browser; they never reach the server and hold no work data. The frame follows the app's own theme
// (REPRODUKCIJA-IZGLED-2), and the sheet's paper (Svijetli / Tamni) stays in the sheet-theme store the editor shares.
import { useCallback, useSyncExternalStore, useState } from "react";

export const ZOOMS = [0.9, 1, 1.15, 1.3] as const;
export type Zoom = (typeof ZOOMS)[number];
export const DISPLAY_KEY = "ductura.replay.display";
/** `tint: false` is kept only when the reader turned the colour of typed text off. */
export type Display = { zoom: Zoom; tint?: false };
export const DISPLAY_DEFAULT: Display = { zoom: 1 };

/** Anything unknown is the default, so a stale or hand-edited value (an old frame or palette) never breaks the window. */
export function parseDisplay(raw: unknown): Display {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try { value = JSON.parse(raw); } catch { return DISPLAY_DEFAULT; }
  }
  if (typeof value !== "object" || value === null) return DISPLAY_DEFAULT;
  const { zoom, tint } = value as { zoom?: unknown; tint?: unknown };
  return { ...(tint === false ? { tint } : {}), zoom: ZOOMS.find((z) => z === zoom) ?? 1 };
}

function storage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export function readDisplay(): Display {
  try { return parseDisplay(storage()?.getItem(DISPLAY_KEY)); } catch { return DISPLAY_DEFAULT; }
}

export function writeDisplay(display: Display): void {
  try { storage()?.setItem(DISPLAY_KEY, JSON.stringify(parseDisplay(display))); } catch { /* the choice then lasts until the page closes */ }
}

/** The display choices of the window; `toggleTextOnly` is a plain function so a key handler can call it. */
export function useReplayDisplay() {
  const [display, setDisplay] = useState<Display>(readDisplay);
  const [textOnly, setTextOnly] = useState(false);
  const change = useCallback((next: (prev: Display) => Display) => {
    setDisplay((prev) => { const value = next(prev); writeDisplay(value); return value; });
  }, []);
  const toggleTextOnly = useCallback(() => setTextOnly((v) => !v), []);
  return {
    tint: display.tint !== false, setTint: (on: boolean) => change(({ zoom }) => (on ? { zoom } : { zoom, tint: false })),
    zoom: display.zoom, setZoom: (zoom: Zoom) => change((prev) => ({ ...prev, zoom })),
    textOnly, setTextOnly, toggleTextOnly,
  };
}

/** The app's own panel "Postavke izgleda" (settings/display/Appearance) opens on this event; the replay builds no second one. */
export const openAppearance = (): void => { window.dispatchEvent(new Event("ductura:appearance")); };
export const appearanceOpen = (): boolean => typeof document !== "undefined" && document.documentElement.dataset.appearanceOpen === "true";

function watchAppearance(changed: () => void): () => void {
  if (typeof MutationObserver === "undefined") return () => undefined;
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-appearance-open"] });
  return () => observer.disconnect();
}
/** While that panel is open it lies over the replay window, so the window is not the modal one. */
export const useAppearanceOpen = (): boolean => useSyncExternalStore(watchAppearance, appearanceOpen, () => false);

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
