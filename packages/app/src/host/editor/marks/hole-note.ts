// ED-CIJELI (r.525, prototype text2.js holePop/t2HSave, S.holeN): what the student wrote beside a "Za provjeru" mark,
// "Što treba provjeriti" and "Gdje (poveznica ili naziv dokumenta)". The prototype keeps it with the page, not in the
// text; here it is kept on this device per work (like the recent sources), so it says so. A store that cannot be read or
// written leaves the fields empty, and the popover then says that the note cannot be kept.
import type { Node as PmNode } from "@tiptap/pm/model";

import type { Place } from "./marks-model";

export type HoleNote = { note: string; link: string };

const MAX_FIELD = 500;
const MAX_NOTES = 100;

export const holeNotesKey = (workId: string) => `ductura.editor.hole-notes:${workId}`;

/** The context of a hole (prototype `D().holes[].ctx`): the words before it and its own text, so the note follows the mark. */
export function holeContext(doc: PmNode, place: Place): string {
  const before = doc.textBetween(Math.max(0, place.from - 30), place.from, " ", " ").trim();
  return `${before}|${doc.textBetween(place.from, place.to, "", "")}`;
}

function readAll(store: Pick<Storage, "getItem"> | null, workId: string): Record<string, HoleNote> {
  try {
    const value: unknown = JSON.parse(store?.getItem(holeNotesKey(workId)) ?? "{}");
    if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
    const out: Record<string, HoleNote> = {};
    for (const [key, v] of Object.entries(value)) {
      const note = (v as Partial<HoleNote> | null)?.note;
      const link = (v as Partial<HoleNote> | null)?.link;
      if (typeof note === "string" && typeof link === "string") out[key] = { note, link };
    }
    return out;
  } catch {
    return {};
  }
}

export function readHoleNote(store: Pick<Storage, "getItem"> | null, workId: string, context: string): HoleNote {
  return readAll(store, workId)[context] ?? { note: "", link: "" };
}

/** Whether the note can be kept at all (a store that cannot be written has no place for it). */
export function canKeepHoleNote(store: Pick<Storage, "getItem" | "setItem"> | null): boolean {
  return !!store && typeof store.setItem === "function";
}

/** Keeps the note of one hole; an empty note removes it. False when the store refused it. */
export function saveHoleNote(store: Pick<Storage, "getItem" | "setItem"> | null, workId: string, context: string, note: HoleNote): boolean {
  if (!store) return false;
  const all = readAll(store, workId);
  const clean = { note: note.note.trim().slice(0, MAX_FIELD), link: note.link.trim().slice(0, MAX_FIELD) };
  if (clean.note === "" && clean.link === "") delete all[context];
  else all[context] = clean;
  const keys = Object.keys(all);
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_NOTES))) delete all[key];
  try {
    store.setItem(holeNotesKey(workId), JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

/** Drops the note of a hole that was checked ("Provjereno, ukloni oznaku"). */
export function clearHoleNote(store: Pick<Storage, "getItem" | "setItem"> | null, workId: string, context: string): void {
  saveHoleNote(store, workId, context, { note: "", link: "" });
}

/** A link that can be opened: only http(s), as the prototype. */
export const isOpenableLink = (link: string): boolean => /^https?:\/\//u.test(link);
