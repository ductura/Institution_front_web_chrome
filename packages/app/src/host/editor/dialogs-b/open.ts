// STUD-7: helpers of the work page's dialogs of the prototype's left tools (Statistika rada, Vrijeme za pisanje,
// Moje bilješke). They are asked for through dialog-request.ts ("stats", "timer", "notes"), as "Pravila rada" is.

import { estimatePages, readingMinutes as readingMinutesOf } from "../ogl-alati/word-count";

/** The prototype's `tick`: whole seconds left as m:ss. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Prototype stats (tools.js): minutes of reading at 210 words; pages use the app's own constant (status bar). */
export const readingMinutes = readingMinutesOf;
/** ED-OGL-7: 300 words a page unless the faculty profile sets its own figure. */
export function pageEstimate(words: number, profileWordsPerPage?: number | null): number { return estimatePages(words, profileWordsPerPage); }
