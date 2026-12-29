/**
 * REP-4: the search of the writing record, with the prototype's rule (`findText`). It reads the paragraph histories (video.ts
 * `historiesOf`), so it finds what was written and also what was taken out afterwards. A change is a hit when the text of its
 * paragraph after it (added) or before it (removed) holds the words in a place that touches what the change put in or took out;
 * the record keeps every key as a change, so a word typed key by key is a hit at the key that completed it, and a word taken out
 * is a hit at the change that broke it. Only changes up to the cut (the replay's last step) are read, so nothing
 * after the submission is ever found. No time of any kind: only the order of the changes (D-24, D-56).
 */
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { searchMessages as sm } from "./search.messages.hr";
import type { Histories } from "./video";

// Read the finished headings in document order, independently of when each
// was written. A nested heading takes precedence over the enclosing one.
export function searchChapters(chapters: readonly { label: string; ids: ReadonlySet<string> }[]) {
  const count = new Map<string, number>();
  const seen = new Map<string, number>();
  const names = new Map<string, string>();
  const key = (name: string) => name.normalize("NFC").toLocaleLowerCase("hr");
  for (const { label } of chapters) count.set(key(label), (count.get(key(label)) ?? 0) + 1);
  for (const { label, ids } of chapters) {
    const title = key(label);
    const order = (seen.get(title) ?? 0) + 1;
    seen.set(title, order);
    const total = count.get(title)!;
    const name = total === 1 ? label : sm.sameTitle(label, order, total);
    for (const id of ids) names.set(id, name);
  }
  return names;
}

export type SearchKind = "added" | "removed";

export type SearchHit = {
  /** The change that completed the match (the replay jumps to it). */
  index: number;
  blockId: string;
  kind: SearchKind;
  /** The paragraph's text after the change (added) or before it (removed), and where the match lies in it (UTF-16 units). */
  text: string;
  at: number;
  len: number;
};

type Entry = { index: number; blockId: string; before: string | null; after: string | null; start: number; removed: number; inserted: number };

/** Shown at most this many results; the count is always the full one. */
export const MAX_SHOWN_HITS = 200;
export const SNIPPET_BEFORE = 44;
export const SNIPPET_AFTER = 40;

/**
 * Where a change begins in the paragraph text, in UTF-16 units (all places here are in those units; they are only compared).
 * The usual change, one key at the end of the text, is read without walking the whole text; anything else is compared from the start.
 */
function startOf(before: string, after: string, removed: string, inserted: string): number {
  // The usual change is one key at the end; a short look at the stretch before it tells that without reading the whole text.
  const look = 48;
  if (removed === "" && after.length === before.length + inserted.length && after.endsWith(inserted)) {
    const from = Math.max(0, before.length - look);
    if (before.slice(from) === after.slice(from, before.length)) return before.length;
  }
  if (inserted === "" && before.length === after.length + removed.length && before.endsWith(removed)) {
    const from = Math.max(0, after.length - look);
    if (after.slice(from) === before.slice(from, after.length)) return after.length;
  }
  let start = 0;
  const shortest = Math.min(before.length, after.length);
  while (start < shortest && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  return start;
}

/**
 * The text as it is compared: lower case, without accents, đ as d, every kind of white space as one space. Every unit stays
 * one unit, so a place in the folded text is the same place in the original.
 */
export function fold(text: string): string {
  let out = "";
  for (const ch of text) {
    if (ch.length !== 1) { out += ch; continue; }
    if (/\s/.test(ch)) { out += " "; continue; }
    if (ch === "đ" || ch === "Đ") { out += "d"; continue; }
    const base = ch.normalize("NFD")[0]!.toLowerCase();
    out += base.length === 1 ? base : ch;
  }
  return out;
}

/** The query as it is searched: white space made single, folded; "" for nothing to search. */
export const normalizeQuery = (query: string): string => fold(query.trim().replace(/\s+/g, " "));

export type SearchIndex = {
  /** Every hit in change order (a change's removed hit before its added one): `total` of them and the first `limit` as hits. */
  search(query: string, limit?: number): { total: number; hits: SearchHit[] };
  /** The changes the index reads (up to the cut). */
  readonly changes: number;
};

/**
 * The first place of `needle` in `text` that touches [start, start + size), or -1. Only the stretch where such a place can lie
 * is looked at (and folded), so a change costs the length of the words, not of the paragraph.
 */
function touching(text: string, start: number, size: number, needle: string): number {
  if (size <= 0) return -1;
  const from = Math.max(0, start - needle.length + 1);
  const found = fold(text.slice(from, Math.min(text.length, start + size + needle.length - 1))).indexOf(needle);
  return found < 0 ? -1 : from + found;
}

/** Builds the index over the paragraph histories, reading only the changes up to `cut`. */
export function buildSearchIndex(histories: Histories, cut: number): SearchIndex {
  const entries: Entry[] = [];
  for (const [blockId, history] of histories) {
    for (const e of history) {
      if (e.entry !== "change" || e.index > cut) continue;
      const start = e.before !== null && e.after !== null ? startOf(e.before, e.after, e.removed, e.inserted) : 0;
      entries.push({ index: e.index, blockId, before: e.before, after: e.after, start, removed: e.removed.length, inserted: e.inserted.length });
    }
  }
  entries.sort((a, b) => a.index - b.index);
  return {
    changes: entries.length,
    search(query, limit = MAX_SHOWN_HITS) {
      const needle = normalizeQuery(query);
      if (needle === "") return { total: 0, hits: [] };
      let total = 0;
      const hits: SearchHit[] = [];
      const push = (hit: SearchHit) => { total++; if (hits.length < limit) hits.push(hit); };
      for (const e of entries) {
        if (e.before !== null) {
          const at = touching(e.before, e.start, e.removed, needle);
          if (at >= 0) push({ index: e.index, blockId: e.blockId, kind: "removed", text: e.before, at, len: needle.length });
        }
        if (e.after !== null) {
          const at = touching(e.after, e.start, e.inserted, needle);
          if (at >= 0) push({ index: e.index, blockId: e.blockId, kind: "added", text: e.after, at, len: needle.length });
        }
      }
      return { total, hits };
    },
  };
}
/** A hit with a little text around it, as the prototype shows it: `cutBefore` and `cutAfter` say the text goes on. */
export function snippet(hit: Pick<SearchHit, "text" | "at" | "len">): { before: string; match: string; after: string; cutBefore: boolean; cutAfter: boolean } {
  const from = Math.max(0, hit.at - SNIPPET_BEFORE);
  const end = hit.at + hit.len;
  return {
    before: hit.text.slice(from, hit.at).replace(/\s+/g, " "),
    match: hit.text.slice(hit.at, end).replace(/\s+/g, " "),
    after: hit.text.slice(end, end + SNIPPET_AFTER).replace(/\s+/g, " "),
    cutBefore: from > 0,
    cutAfter: hit.text.length > end + SNIPPET_AFTER,
  };
}
