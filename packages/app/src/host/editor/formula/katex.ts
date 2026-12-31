// KaTeX and mhchem are about 77 kB (gzip) that a work without formulas never draws, so they load on demand.
import type Katex from "katex";
import { useEffect, useSyncExternalStore } from "react";

import { registerDocumentPreparer } from "../../../../../../src/components/editor/document-prepare.ts";

export type KatexState = "idle" | "loading" | "ready" | "failed";

let library: typeof Katex | null = null;
let state: KatexState = "idle";
let pending: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

export const katexNow = (): typeof Katex | null => library;
export const katexState = (): KatexState => state;

export function onKatex(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function move(next: KatexState): void {
  state = next;
  for (const listener of [...listeners]) listener();
}

/** Loads once; a failed load is tried again on the next call and when the connection returns. */
export function loadKatex(load: () => Promise<{ default: typeof Katex }> = () => import("./katex-lib.ts")): Promise<boolean> {
  if (library) return Promise.resolve(true);
  if (pending) return pending;
  pending = load().then((module) => {
    library = module.default;
    move("ready");
    return true;
  }, () => {
    pending = null;
    move("failed");
    if (typeof window !== "undefined") window.addEventListener("online", () => { void loadKatex(); }, { once: true });
    return false;
  });
  move("loading");
  return pending;
}

export const hasFormulas = (document: unknown): boolean => /"(?:formula|inlineFormula)"/.test(JSON.stringify(document) ?? "");

registerDocumentPreparer((document) => (!library && hasFormulas(document) ? loadKatex() : null));

/** The state for a component that draws a formula; mounting it asks for the library. */
export function useKatex(wanted = true): KatexState {
  const now = useSyncExternalStore(onKatex, katexState, katexState);
  useEffect(() => { if (wanted) void loadKatex(); }, [wanted]);
  return now;
}

/** False while a document with formulas waits for the library; a reader shows its loading line meanwhile. */
export function useFormulasReady(document: unknown): boolean {
  const wanted = !library && hasFormulas(document);
  const now = useKatex(wanted);
  return !wanted || now === "ready" || now === "failed";
}

/** The delay after which the library is fetched even if the student has not touched the page yet. */
export const WARM_AFTER_MS = 5_000;

/**
 * Fetches the library after the editor is in use, so a first formula also works when the connection drops later.
 * Not part of the opening: the first press or key, or a quiet delay, starts it. A page the service worker does not
 * control yet waits for it, so the file is kept for the next offline opening.
 */
export function useKatexWarmup(): void {
  useEffect(() => {
    if (library) return;
    let live = true;
    const fetchIt = () => {
      stop();
      const worker = typeof navigator === "undefined" ? undefined : navigator.serviceWorker;
      if (worker && !worker.controller) {
        worker.addEventListener("controllerchange", () => { void loadKatex(); }, { once: true });
      }
      if (live) void loadKatex();
    };
    const timer = setTimeout(fetchIt, WARM_AFTER_MS);
    const events = ["pointerdown", "keydown"] as const;
    const stop = () => {
      clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, fetchIt, true);
    };
    for (const event of events) window.addEventListener(event, fetchIt, true);
    return () => { live = false; stop(); };
  }, []);
}
