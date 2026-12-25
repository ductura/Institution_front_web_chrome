/**
 * ED-REPRODUKCIJA-VIDEO B: which characters of a paragraph were put in by a paste or a drop and are still there. How the
 * paragraph is cut into pieces for the sheet is in shared/work-paper/pieces.ts.
 */
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { characters, editOf } from "@/components/replay/replay-view";

import type { Origin } from "../../shared/work-paper/pieces";
import { pasted } from "./video";

/**
 * Where each character of the paragraph text after change `n` came from, followed through the paragraph's own changes.
 * Text the record does not follow (before a gap, or before the paragraph's first change) counts as typed. Null when the
 * history does not end in the text shown.
 */
export function originsAt(history: readonly ParagraphHistoryEntry[], n: number, shown: string): Origin[] | null {
  let text: string | null = null;
  let origins: Origin[] = [];
  for (const e of history) {
    if (e.entry === "gap") {
      // Matching words on either side of a gap do not prove that the same pasted characters survived it.
      if (e.beforeIndex <= n) { text = null; origins = []; }
      continue;
    }
    if (e.index > n) continue;
    const before = e.before ?? "";
    if (text !== before) origins = Array<Origin>(characters(before)).fill("typed");
    if (e.after === null) { text = null; origins = []; continue; }
    const edit = editOf(before, e.after, e.after)!;
    const inserted = characters(edit.inserted);
    const removed = characters(edit.removed);
    const origin = pasted(e.source) ? "pasted" : "typed";
    // A single large paste can exceed the engine's function argument limit.
    if (edit.start === origins.length && removed === 0) {
      for (let i = 0; i < inserted; i++) origins.push(origin);
    } else {
      origins = origins.slice(0, edit.start).concat(Array<Origin>(inserted).fill(origin), origins.slice(edit.start + removed));
    }
    text = e.after;
  }
  return text === shown ? origins : null;
}

/** A resume checkpoint is verified text, but it does not establish how that text was entered. */
export function originsBefore(history: readonly ParagraphHistoryEntry[], index: number, shown: string): Origin[] | null {
  if (history.some((entry) => entry.entry === "gap" && entry.beforeIndex === index)) return null;
  return originsAt(history, index - 1, shown);
}
