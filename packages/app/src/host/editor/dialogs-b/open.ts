// STUD-7: helpers of the work page's dialogs of the prototype's left tools (Statistika rada, Vrijeme za pisanje,
// Moje bilješke). They are asked for through dialog-request.ts ("stats", "timer", "notes"), as "Pravila rada" is.

/** The prototype's `tick`: whole seconds left as m:ss. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Prototype stats (tools.js): minutes of reading at 210 words, pages at 300 words. */
export function readingMinutes(words: number): number { return Math.ceil(words / 210); }
export function pageEstimate(words: number): number { return Math.max(1, Math.ceil(words / 300)); }
