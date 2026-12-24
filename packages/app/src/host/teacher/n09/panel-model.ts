/**
 * REP-3: the pure derivations behind the right panel "Tijek pisanja". Changes are grouped for the list, words are cut out
 * of the session pieces, bookmarks are a sorted set. Nothing here knows a time (the record has none, D-24, D-56) and nothing
 * invents a name: a group is named by its kind, its paragraph and its change numbers.
 */
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { annotationLabel, characters } from "@/components/replay/replay-view";

import { pasted, type Histories, type SessionPiece } from "./video";
import type { SessionSpan } from "./model";

export type PinKind = "studio" | "type" | "paste" | "delete" | "replace" | "format";

export type ChangeGroup = {
  /** The first change of the group; it names the group. */
  first: number;
  last: number;
  kind: PinKind;
  annotation?: string;
  /** Text was added, but the record does not say that it was typed. */
  untyped?: true;
  /** The paragraph the group is in (the first one the change touched), or null for a change that names none. */
  blockId: string | null;
  session: number | null;
  /** What the group took out and what it put in, in change order. */
  removed: string;
  inserted: string;
};

type Text = { removed: string; inserted: string };

/** What each change took out and put in, summed over the paragraphs it touched. */
export function changeTexts(histories: Histories): Map<number, Text> {
  const out = new Map<number, Text>();
  for (const history of histories.values()) {
    for (const e of history) {
      if (e.entry !== "change") continue;
      const at = out.get(e.index) ?? { removed: "", inserted: "" };
      at.removed += e.removed;
      at.inserted += e.inserted;
      out.set(e.index, at);
    }
  }
  return out;
}

/** A paste is put in from outside; text over text is a replacement; only taken out is a deletion; the rest is typing. */
export function pinKindOf(change: Pick<ReplayPlayerChange, "source" | "kind" | "studio">, text: Text | undefined): PinKind {
  if (change.studio) return "studio";
  const removed = text?.removed ?? "";
  const inserted = text?.inserted ?? "";
  if (inserted !== "" && pasted(change.source)) return removed !== "" ? "replace" : "paste";
  if (removed !== "" && inserted === "") return "delete";
  if (removed !== "" && inserted !== "") return "replace";
  if (inserted !== "") return "type";
  return "format";
}

const mergeable = (kind: PinKind): boolean => kind === "type" || kind === "delete" || kind === "format";

/**
 * The changes as the list shows them: neighbouring typing, neighbouring deletions and neighbouring formatting in one paragraph
 * and one session are one entry (one key a change would be thousands of rows); each paste and each replacement stands alone.
 */
export function groupChanges(
  changes: readonly Pick<ReplayPlayerChange, "index" | "kind" | "source" | "blockIds" | "studio" | "restore" | "suggestion">[], texts: ReadonlyMap<number, Text>, spans: readonly SessionSpan[],
): ChangeGroup[] {
  const groups: ChangeGroup[] = [];
  let s = 0;
  for (const c of changes) {
    while (s < spans.length && spans[s]!.last < c.index) s++;
    const span = spans[s];
    const session = span !== undefined && c.index >= span.first ? span.number : null;
    const text = texts.get(c.index);
    const kind = pinKindOf(c, text);
    const untyped = kind === "type" && c.source !== "editor" ? true : undefined;
    const blockId = c.blockIds[0] ?? null;
    const before = groups[groups.length - 1];
    // Never merge an attributed event into neighbouring keystrokes, even when only one letter changed.
    const annotation = annotationLabel(c);
    if (c.studio === "continuation" && before?.kind === "studio" && before.last === c.index - 1 && before.session === session) {
      before.last = c.index;
      before.inserted += text?.inserted ?? "";
      continue;
    }
    if (annotation === null && before !== undefined && before.annotation === undefined && mergeable(kind) && before.kind === kind && before.untyped === untyped && before.blockId === blockId && before.session === session && before.last === c.index - 1) {
      before.last = c.index;
      before.removed += text?.removed ?? "";
      before.inserted += text?.inserted ?? "";
    } else {
      groups.push({ first: c.index, last: c.index, kind, blockId, session, ...(annotation === null ? {} : { annotation }), ...(untyped && { untyped }), removed: text?.removed ?? "", inserted: text?.inserted ?? "" });
    }
  }
  return groups;
}

/** The group that holds change `n`, by position, or -1. */
export function groupIndexAt(groups: readonly ChangeGroup[], n: number | null): number {
  if (n === null) return -1;
  let lo = 0;
  let hi = groups.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const g = groups[mid]!;
    if (n < g.first) hi = mid - 1;
    else if (n > g.last) lo = mid + 1;
    else return mid;
  }
  return -1;
}

/** The last `max` characters of a text, with a leading ellipsis when something was cut (the prototype shows 62). */
export function lastChars(text: string, max: number): string {
  const chars = Array.from(text.trim());
  return chars.length > max ? `…${chars.slice(-max).join("")}` : chars.join("");
}

/** The first `max` characters, with a trailing ellipsis when something was cut: a long paste is not set whole in the list. */
export function excerpt(text: string, max: number): string {
  const chars = Array.from(text.trim());
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : chars.join("");
}

/** What a typed group has put in up to change `n`, so the card grows as the replay writes. */
export function insertedUpTo(group: ChangeGroup, n: number, texts: ReadonlyMap<number, Text>): string {
  if (group.first === group.last) return group.inserted;
  let out = "";
  for (let i = group.first; i <= Math.min(n, group.last); i++) out += texts.get(i)?.inserted ?? "";
  return out;
}

export type WordKind = "studio" | "text" | "paste" | "delete";
export type WordItem = { text: string; kind: WordKind; first: number; last: number };
/** The words of one session (or of the whole work), a row for each paragraph the words run through. */
export type WordRows = { session: number | null; rows: WordItem[][]; total: number };

/**
 * The words of session pieces, each with the changes that wrote it: a click on a word goes to `last`. A piece's `ends` say where
 * in its text each change stopped, so a word belongs to the change that wrote its first and its last character.
 */
export function wordsOf(session: number | null, pieces: readonly SessionPiece[]): WordRows {
  const rows: WordItem[][] = [];
  let row: WordItem[] | null = null;
  let total = 0;
  for (const piece of pieces) {
    if (piece.kind === "gap") continue;
    if (row === null || piece.apart) { row = []; rows.push(row); }
    const at = (offset: number): number => piece.ends.find(([, end]) => end > offset)?.[0] ?? piece.last;
    for (const match of piece.text.matchAll(/\S+/gu)) {
      const start = match.index ?? 0;
      row.push({ text: match[0], kind: piece.kind, first: at(start), last: at(start + match[0].length - 1) });
      total++;
    }
  }
  return { session, rows: rows.filter((r) => r.length > 0), total };
}

/** Whether a word is where the replay stands: the change it was written by has been reached and not left. */
export const wordHere = (word: WordItem, n: number): boolean => n >= word.first && n <= word.last;

/** A sorted set of bookmarked change numbers; adding twice or removing a missing one changes nothing. */
export const withBookmark = (list: readonly number[], n: number): number[] => (list.includes(n) || n < 1 ? [...list] : [...list, n].sort((a, b) => a - b));
export const withoutBookmark = (list: readonly number[], n: number): number[] => list.filter((b) => b !== n);

/** A short phrase of what a change did, for a bookmark row. */
export function changeWords(text: Text | undefined, max = 60): string {
  if (text === undefined) return "";
  const said = text.inserted.trim() !== "" ? text.inserted : text.removed;
  return characters(said) > max ? `${excerpt(said, max)}` : said.trim();
}
