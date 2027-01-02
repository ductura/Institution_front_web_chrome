/**
 * REP-3: the pure derivations behind the right panel "Tijek pisanja". Changes are grouped for the list, words are cut out
 * of the session pieces, bookmarks are a sorted set. Nothing here knows a time (the record has none, D-24, D-56) and nothing
 * invents a name: a group is named by its kind, its paragraph and its change numbers.
 */
import { editText, type FootnoteText } from "@/client/replay-record/replay-footnotes";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { annotationLabel } from "@/components/replay/replay-view";

import { pasted, type Histories } from "./video";
import type { SessionSpan } from "./model";

export type PinKind = "studio" | "type" | "paste" | "delete" | "replace" | "format";

export type ChangeGroup = {
  /** The first change of the group; it names the group. */
  first: number;
  last: number;
  kind: PinKind;
  annotation?: string;
  /** Text was added, but the record does not say that it was typed; or it was changed or taken out with no source observed. */
  untyped?: true;
  /** The paragraph the group is in (the first one the change touched), or null for a change that names none. */
  blockId: string | null;
  session: number | null;
  /** What the group took out and what it put in, in change order. */
  removed: string;
  inserted: string;
  /** The part of both that is the text of footnotes; such a change is an entry of its own. */
  footnotes?: FootnoteText;
};

type Text = {
  removed: string; inserted: string; footnotes?: FootnoteText;
  marked?: { id: string; ordinal?: number; label: string; spoken: string; read?: string; insert?: readonly { name: string; value: string }[] };
};

/** What each change took out and put in, summed over the paragraphs it touched and their footnotes. */
export function changeTexts(histories: Histories): Map<number, Text> {
  const out = new Map<number, Text>();
  for (const history of histories.values()) {
    for (const e of history) {
      if (e.entry !== "change") continue;
      const at: Text = out.get(e.index) ?? { removed: "", inserted: "" };
      const text = editText(e);
      at.removed += text.removed;
      at.inserted += text.inserted;
      if (e.footnotes) {
        const { removed = "", inserted = "" } = at.footnotes ?? {};
        at.footnotes = { removed: removed + e.footnotes.removed, inserted: inserted + e.footnotes.inserted };
      }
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

type PanelChange = Pick<ReplayPlayerChange, "index" | "kind" | "source" | "blockIds" | "studio" | "restore" | "suggestion" | "evidenceKind">
  & Partial<Pick<ReplayPlayerChange, "segment">>;

/**
 * The changes as the list shows them: neighbouring typing, neighbouring deletions and neighbouring formatting in one paragraph
 * and one session are one entry (one key a change would be thousands of rows); each paste and each replacement stands alone,
 * and so does each change in `alone`. An entry ends with each change in `ends`, so a submitted version has its own place in the list.
 */
export function groupChanges(
  changes: readonly PanelChange[], texts: ReadonlyMap<number, Text>, spans: readonly SessionSpan[], alone?: ReadonlySet<number>, ends?: ReadonlyMap<number, unknown>,
): ChangeGroup[] {
  const groups: ChangeGroup[] = [];
  let s = 0;
  let previous: PanelChange | undefined;
  for (const c of changes) {
    while (s < spans.length && spans[s]!.last < c.index) s++;
    const span = spans[s];
    const session = span !== undefined && c.index >= span.first ? span.number : null;
    const text = texts.get(c.index);
    const kind = pinKindOf(c, text);
    const untyped = (kind === "type" && c.source !== "editor") || ((kind === "replace" || kind === "delete") && c.source === "unattributed") ? true : undefined;
    const blockId = text?.marked?.id ?? c.blockIds[0] ?? null;
    const before = groups[groups.length - 1];
    // A segment and its source are recorded boundaries, never an author's identity.
    // Studio's explicit continuation may span blocks, but not a cut or an attributed event.
    const annotation = text?.marked?.label ?? annotationLabel(c);
    const adjacent = previous !== undefined && before !== undefined && before.last === c.index - 1
      && previous.segment === c.segment && previous.source === c.source && previous.evidenceKind === c.evidenceKind
      && before.session === session && !alone?.has(c.index) && !alone?.has(before.last) && !ends?.has(before.last);
    const studioPart = c.studio === "continuation" && before?.kind === "studio"
      && !c.suggestion && !c.restore && !previous?.suggestion && !previous?.restore;
    const sameParagraph = c.blockIds.length === 1 && previous?.blockIds.length === 1 && before?.blockId === blockId;
    previous = c;
    if (adjacent && (studioPart || (sameParagraph && annotation === null && before.annotation === undefined
      && mergeable(kind) && before.kind === kind && !text?.footnotes && !before.footnotes))) {
      before.last = c.index;
      before.removed += text?.removed ?? "";
      before.inserted += text?.inserted ?? "";
    } else {
      groups.push({ first: c.index, last: c.index, kind, blockId, session, ...(annotation === null ? {} : { annotation }), ...(untyped && { untyped }), removed: text?.removed ?? "", inserted: text?.inserted ?? "", ...(text?.footnotes && { footnotes: text.footnotes }) });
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

/** The first `max` characters, with a trailing ellipsis when something was cut: a long paste is not set whole in the list. */
export function excerpt(text: string, max: number): string {
  const chars = Array.from(text.trim());
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : chars.join("");
}

/** As `excerpt`, but cut between two words, for a line that is read as a sentence. */
export function brief(text: string, max: number): string {
  const chars = Array.from(text.trim());
  return chars.length > max ? `${chars.slice(0, max).join("").replace(/\s\S*$/, "")} …` : chars.join("");
}

export type WordKind = "studio" | "text" | "paste" | "delete";
export type WordItem = { text: string; kind: WordKind; first: number; last: number; /** The same word as before, which only grew on: shown, not counted again. */ again?: true };
/** The words of one session (or of the whole work), a row for each paragraph they run through: `total` are shown, `count` counted. */
export type WordRows = { session: number | null; rows: WordItem[][]; total: number; count: number };

/** Whether a word is where the replay stands: the change it was written by has been reached and not left. */
export const wordHere = (word: WordItem, n: number): boolean => n >= word.first && n <= word.last;

/** Which word, counted through the whole list, change `n` stands in; for a change without words, the last one written before it. */
export function wordPlace(sessions: readonly WordRows[], n: number): number {
  let at = 0;
  let nearest = 0;
  let last = 0;
  for (const s of sessions) for (const row of s.rows) for (const word of row) {
    if (wordHere(word, n)) return at;
    if (word.last < n && word.last > last) { last = word.last; nearest = at; }
    at++;
  }
  return nearest;
}

/** A sorted set of bookmarked change numbers; adding twice or removing a missing one changes nothing. */
export const withBookmark = (list: readonly number[], n: number): number[] => (list.includes(n) || n < 1 ? [...list] : [...list, n].sort((a, b) => a - b));
export const withoutBookmark = (list: readonly number[], n: number): number[] => list.filter((b) => b !== n);
