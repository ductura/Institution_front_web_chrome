// STUD-7: helpers of the work page's dialogs of the prototype's left tools (Statistika rada, Vrijeme za pisanje,
// Moje bilješke). They are asked for through dialog-request.ts ("stats", "timer", "notes"), as "Pravila rada" is.

import { pagesApprox } from "../../../../../../src/components/editor/StatusBar.tsx";

/** The prototype's `tick`: whole seconds left as m:ss. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Prototype stats (tools.js): minutes of reading at 210 words; pages use the app's own constant (status bar). */
export function readingMinutes(words: number): number { return Math.ceil(words / 210); }
export function pageEstimate(words: number): number { return Math.max(1, pagesApprox(words)); }
