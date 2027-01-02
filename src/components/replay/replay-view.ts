/**
 * The words and the small decisions of the replay view (DAN-537, rb 261),
 * kept apart from React so they are tested on their own. Nothing here knows
 * who looks at the replay, and nothing here speaks about time: a change is
 * only "change n of N" (D-143, D-239).
 */

import { isMark, type CoverV4, type DocumentNodeV3, type DocumentNodeV4, type FieldNode, type InlineNode, type InlineNodeV3, type InlineNodeV4, type TextNodeV4, breakAsText } from "@/domain/document";
import { cellCitationsOf } from "@/domain/document/schema";
import type { ReplayDamage, ReplayUnavailable } from "@/client/replay";
import type { ParagraphHistoryEntry, ReplayGap, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { ReplayAnnotation, ReplayChangeKind } from "@/client/replay-record/replay-timeline";
import type { EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";
import { tiptapToCanonical, tiptapToCanonicalV3, tiptapToCanonicalV5 } from "@/editor";
import { footnoteWords, withFootnoteContent } from "@/domain/citation/footnote-words";
import { citationLabel } from "@/lib/document/citation-label";
import { pluralHr } from "@/lib/i18n/hr";
import { groupHr } from "@/lib/i18n/length-line";
import { messagesHr } from "@/lib/i18n/messages.hr";

const t = messagesHr.replay;

/** `{name}` placeholders filled in; numbers are grouped as everywhere else in the UI. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = values[key];
    return value === undefined ? whole : typeof value === "number" ? groupHr(value) : value;
  });
}

/** R-73: the same words for student and teacher. The place is named only when it is known and there is more than one part. */
export function damageWords({ part, parts }: ReplayDamage): string {
  return part === null || parts < 2 ? t.damaged : `${t.damaged} ${fill(t.damagedAt, { part, parts })}`;
}

/** R-203: why no replay is shown. A lost connection and a server that cannot answer now never read as a damaged record. */
export function noReplayWords(outcome: ReplayDamage | ReplayUnavailable, otherwise: string): string {
  if (outcome.kind === "damaged") return damageWords(outcome);
  return outcome.cause === "offline" ? t.offline : outcome.cause === "later" ? t.unavailable : otherwise;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The document's sources when the editor's JSON is of document v3 (its root has them), else null. */
function v3Sources(json: unknown): unknown[] | null {
  if (!isObject(json) || !isObject(json.attrs) || !Object.hasOwn(json.attrs, "sources")) return null;
  return Array.isArray(json.attrs.sources) ? json.attrs.sources : [];
}

// Keep rich data with each projected snapshot, never by id: two steps can have
// the same ids but different text, marks, table cells or cover fields.
const richBlocks = new WeakMap<DocumentNodeV3, DocumentNodeV4>();
// The v5 editor gives each paragraph both layout attributes, including null
// defaults. Carry this through the projection without writing a field into
// the record: an omitted alignment and an explicit left have different hashes.
const leftByDefault = new WeakSet<DocumentNodeV4>();
export const replayAlignment = (p: Extract<DocumentNodeV4, { type: "paragraph" }>) =>
  p.align ?? (leftByDefault.has(p) ? "left" : undefined);

function markLayout(block: DocumentNodeV4, raw: unknown): void {
  if (!isObject(raw)) return;
  if (block.type === "paragraph" && isObject(raw.attrs) && Object.hasOwn(raw.attrs, "align") &&
    Object.hasOwn(raw.attrs, "indent")) leftByDefault.add(block);
  if (block.type === "box" && Array.isArray(raw.content)) {
    const children = raw.content;
    block.children.forEach((p, i) => markLayout(p, children[i]));
  }
}

const covers = new WeakMap<readonly DocumentNodeV3[], CoverV4>();
export const replayRichBlock = (node: DocumentNodeV3) => richBlocks.get(node);
/** `node` with other inline children; its rich data goes along, with the children `rich` gives it. */
export function replayBlockWith(node: DocumentNodeV3, children: DocumentNodeV3["children"], rich?: DocumentNodeV4): DocumentNodeV3 {
  const next = { ...node, children } as DocumentNodeV3;
  if (rich) {
    richBlocks.set(next, rich);
    const original = replayRichBlock(node);
    if (original?.type === "paragraph" && rich.type === "paragraph" && leftByDefault.has(original)) leftByDefault.add(rich);
    if (original?.type === "box" && rich.type === "box") {
      rich.children.forEach((p, i) => {
        const previous = original.children[i];
        if (previous?.id === p.id && leftByDefault.has(previous)) leftByDefault.add(p);
      });
    }
  }
  return next;
}
/** The same work in another list of blocks: it keeps its title page. */
export function replayListWith(from: readonly DocumentNodeV3[], nodes: readonly DocumentNodeV3[]): readonly DocumentNodeV3[] {
  const cover = covers.get(from);
  if (cover) covers.set(nodes, cover);
  return nodes;
}
export const replayCover = (nodes: readonly DocumentNodeV3[]) => covers.get(nodes);

function projectText(child: TextNodeV4 | FieldNode): InlineNode {
  return child.type === "field" ? { type: "text", text: "", marks: [] } : { type: "text", text: child.text, marks: child.marks.filter(isMark) };
}

function projectInline(node: InlineNodeV4): InlineNodeV3 {
  // A line break is one character of the text, a newline, wherever the text is shown or counted.
  const child = breakAsText(node) as Exclude<InlineNodeV4, { type: "hardBreak" }>;
  if (child.type === "text" || child.type === "field") return projectText(child);
  // Like all inline atoms a formula (and a field above) contributes no characters to ProseMirror
  // textContent. Retain its slot so selections and note numbers stay aligned.
  if (child.type === "inlineFormula") return { type: "text", text: "", marks: [] };
  return child;
}

function projectBlock(block: DocumentNodeV4): DocumentNodeV3 {
  const { id } = block;
  switch (block.type) {
    case "heading": return { type: "heading", id, level: block.level, children: block.children.map((c) => projectText(breakAsText(c) as TextNodeV4)) };
    case "quote":
    case "bulletItem":
    case "paragraph": return { type: block.type, id, children: block.children.map(projectInline) };
    case "orderedItem":
    case "codeBlock": return { type: "paragraph", id, children: block.children.map(projectInline) };
    // Step ranges and paragraph history both address the top-level box.
    case "box": return { type: "paragraph", id, children: block.children.flatMap(p => p.children.map(projectInline)) };
    case "formula":
    case "pageBreak":
    case "horizontalRule":
    case "music":
    case "image":
    case "table": return { type: "paragraph", id, children: [] };
  }
}

/** Read the schema selected by the editor. V4 and v5 include a cover attribute
 * even when null and are read by the v5 rules: a v4 document reads the same by
 * them, and the replayer of its version has already refused what v4 does not
 * have. Do not retry malformed data with the reader of v1 to v3. */
export function replayBlocks(json: unknown): DocumentNodeV3[] | null {
  if (isObject(json) && isObject(json.attrs) && Object.hasOwn(json.attrs, "cover")) {
    const result = tiptapToCanonicalV5(json);
    if (!result.ok) return null;
    const content = Array.isArray(json.content) ? json.content : [];
    const nodes = result.doc.nodes.map((block, i) => {
      markLayout(block, content[i]);
      const node = projectBlock(block);
      richBlocks.set(node, block);
      return node;
    });
    if (result.doc.cover) covers.set(nodes, result.doc.cover);
    return nodes;
  }
  if (v3Sources(json) !== null) {
    const result = tiptapToCanonicalV3(json);
    return result.ok ? result.doc.nodes : null;
  }
  const result = tiptapToCanonical(json);
  return result.ok ? result.doc.nodes : null;
}

/** The sources a citation of the replayed document names; none for a v1 document. */
export const replaySources = (json: unknown): readonly unknown[] => v3Sources(json) ?? [];

/** What can cite a source in a block: its inline nodes with the content of its notes, and the cells of a table (R-79). */
export function citingInline(node: DocumentNodeV3): readonly InlineNodeV3[] {
  const rich = replayRichBlock(node);
  return rich?.type === "table" ? cellCitationsOf(rich) : withFootnoteContent(node.children);
}

/** The text of a block as the record's paragraph history counts it: its text only, never an atom. */
export const nodeText = (node: DocumentNodeV3): string =>
  node.children.map((child) => (child.type === "text" ? child.text : "")).join("");

const str = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * How an inline atom of v3 is shown in the replayed text: a footnote with its
 * words, a citation by its source's authors and year (or only "navod" when the
 * document names no such source) and locator, a cross reference as a marker.
 * Never left out, so the text shown is the text recorded. Null for text.
 */
export function atomLabel(child: InlineNodeV3, sources: readonly unknown[]): string | null {
  if (child.type === "text") return null;
  if (child.type === "footnote") return fill(t.atomFootnote, { text: footnoteWords(child, (cited) => citationLabel(cited, sources)) });
  if (child.type === "crossReference") return t.atomCrossReference;
  return citationLabel(child, sources);
}

/** Characters as a reader counts them: code points, so one emoji is one. */
export const characters = (text: string): number => Array.from(text).length;

export const sourceLabel = (source: EvidenceSourceV4): string => t.sources[source];

/** The server names the action, not the person or any quoted text. */
export function annotationLabel({ restore, suggestion, studio }: ReplayAnnotation = {}): string | null {
  const labels = [];
  if (studio) labels.push("Iz Studija");
  if (restore) labels.push(fill("Vraćena verzija {from} kao verzija {to}", { from: restore.restoredFromRevision, to: restore.revision }));
  if (suggestion) labels.push("Prihvaćen prijedlog nastavnika");
  return labels.length === 0 ? null : labels.join("; ");
}

export function changeSourceLabel(change: ReplayAnnotation & { source: EvidenceSourceV4 }): string {
  return annotationLabel(change) ?? sourceLabel(change.source);
}

function counted(n: number, forms: { one: string; few: string; many: string }): string {
  return fill(pluralHr(n, forms.one, forms.few, forms.many), { count: n });
}

/**
 * What one change did to one paragraph; `ordinal` is the paragraph's place,
 * from 1, or null when it is in neither text around the change (deleted).
 */
export type ChangePart = { ordinal: number | null; removed: string; inserted: string };

/** The line read out for change `index`: "Promjena 12: umetnut 1 znak u odlomku 2." */
export function describeChange(index: number, kind: ReplayChangeKind, parts: readonly ChangePart[], annotation?: ReplayAnnotation): string {
  const label = annotationLabel(annotation);
  const description = describeParts(index, kind, parts);
  return label === null ? description : `${label}. ${description}`;
}

function describeParts(index: number, kind: ReplayChangeKind, parts: readonly ChangePart[]): string {
  if (parts.length === 0) return fill(t.changeBare, { n: index });
  const said = parts.map(({ ordinal, removed, inserted }) => {
    const out = characters(removed);
    const into = characters(inserted);
    if (out === 0 && into === 0) {
      if (ordinal === null) return kind === "format" ? t.formatDeleted : t.structureDeleted;
      return fill(kind === "format" ? t.format : t.structure, { k: ordinal });
    }
    const what = out > 0 && into > 0
      ? fill(t.and, { a: counted(out, t.removed), b: counted(into, t.inserted) })
      : out > 0 ? counted(out, t.removed) : counted(into, t.inserted);
    return ordinal === null ? fill(t.inBlockDeleted, { what }) : fill(t.inBlock, { what, k: ordinal });
  });
  return fill(t.change, { n: index, parts: said.join("; ") });
}

/**
 * ED-POB-82: the places between which a change only reordered blocks, or null when it did anything else. The record
 * writes a move as a change of no known source (D-54), so it is read from the two texts: the same blocks, each
 * unchanged, in another order. Which of them was picked up cannot be told from the order (a swap of two neighbours
 * reads the same either way), so no block is named.
 */
export function movedSpan(prior: readonly DocumentNodeV3[], next: readonly DocumentNodeV3[]): { from: number; to: number } | null {
  // Most changes keep every block in its place: nothing is compared then.
  if (prior.length !== next.length) return null;
  const from = next.findIndex((node, i) => node.id !== prior[i]!.id);
  if (from < 0) return null;
  // The projected node of a table, picture or formula is an empty paragraph: the rich block holds its content.
  const text = (node: DocumentNodeV3) => JSON.stringify(replayRichBlock(node) ?? node);
  const before = new Map(prior.map((node) => [node.id, text(node)]));
  if (next.some((node) => before.get(node.id) !== text(node))) return null;
  if (JSON.stringify(replayCover(prior)) !== JSON.stringify(replayCover(next))) return null;
  let to = next.length - 1;
  while (next[to]!.id === prior[to]!.id) to -= 1;
  return { from: from + 1, to: to + 1 };
}

/** The line read out for a move. */
export function describeMove(index: number, span: { from: number; to: number }): string {
  return fill(t.moved, { n: index, from: span.from, to: span.to });
}

/** A gap as the view says it, and the change a "go to" button takes the reader to (null: none). */
export type GapWords = { text: string; note: string | null; target: number | null };

export function gapWords(gap: ReplayGap, beforeIndex: number): GapWords {
  const before = beforeIndex - 1;
  if (gap === "starts_later") return { text: t.gapStartsLater, note: null, target: beforeIndex };
  if (gap === "resumed") {
    const text = before > 0 ? fill(t.gapBetween, { a: before, b: beforeIndex }) : fill(t.gapBefore, { b: beforeIndex });
    return { text, note: t.gapResumed, target: beforeIndex };
  }
  return {
    text: before > 0 ? fill(t.gapStopped, { a: before }) : t.gapStoppedStart,
    note: t.gapStoppedNote,
    target: before > 0 ? before : null,
  };
}

/**
 * The changes a reader steps through: every position for the whole work, else
 * those that touched the paragraph and, after its first one, each resumed gap,
 * where the paragraph may already read as the verified document has it.
 */
export function stepsOf(total: number, history: readonly ParagraphHistoryEntry[] | null): number[] {
  if (history === null) return Array.from({ length: total + 1 }, (_, i) => i);
  const own = history.flatMap((entry) => (entry.entry === "change" ? [entry.index] : []));
  const first = own[0];
  if (first === undefined) return own;
  const resumed = history.flatMap((entry) =>
    entry.entry === "gap" && entry.gap === "resumed" && entry.beforeIndex > first && entry.beforeIndex <= total
      ? [entry.beforeIndex] : []);
  return [...new Set([...own, ...resumed])].sort((a, b) => a - b);
}

/** Where `at` stands among `steps`: the last step not after it, else the first. */
export function nearestStep(steps: readonly number[], at: number): number {
  let place = 0;
  steps.forEach((step, i) => {
    if (step <= at) place = i;
  });
  return place;
}

export type HistoryRow =
  | { row: "version"; label: string; text: string; replacedBy: string; source: string;
      /** Absent on a snapshot resumed across a gap: there is no recorded change to cite. */
      event?: Pick<ReplayPlayerChange, "index" | "source"> }
  | { row: "gap"; text: string };

/**
 * The rows of a paragraph's history up to change `at`, newest first: the
 * current version, the one just before it and the first recorded one, with
 * every gap of the record up to `at` at its place, since the paragraph may
 * have changed inside it. Once the paragraph has no later change, a record
 * that stops after `at` shows its stop too.
 *
 * Across a resumed gap the paragraph may already differ in the verified
 * document the replay resumes from. That text is a row of its own, and the
 * version before the gap is said to be replaced inside the gap, not by the
 * next change. `current` is the paragraph's text at `at` (null: not there),
 * for a paragraph no change touched after the gap.
 */
export function historyRows(history: readonly ParagraphHistoryEntry[], at: number, current?: string | null): HistoryRow[] {
  // The stop of the record ends the paragraph's history once no later change of
  // it is left: with one paragraph replayed, `at` never passes its last change.
  const final = history.every((entry) => entry.entry === "gap" || entry.index <= at);
  const shown = history.filter((entry) => entry.entry === "change"
    ? entry.index <= at
    : entry.beforeIndex <= at || (entry.gap === "not_resumed" && final));
  const changes = shown.flatMap((entry) => (entry.entry === "change" ? [entry] : []));
  const first = changes[0];
  const last = changes.at(-1);
  if (first === undefined || last === undefined) return [];
  // A resumed gap after change `from` and up to change `to`.
  const resumedIn = (from: number, to: number) =>
    shown.some((entry) => entry.entry === "gap" && entry.gap === "resumed" && entry.beforeIndex > from && entry.beforeIndex <= to);
  // The verified text a change started from, when a resumed gap put it there.
  const resumedText = (entry: (typeof changes)[number]): string | null | undefined => {
    const prior = changes[changes.indexOf(entry) - 1];
    if (!resumedIn(prior?.index ?? 0, entry.index)) return undefined;
    return entry.before !== (prior?.after ?? null) ? entry.before : undefined;
  };
  const trailing = current !== undefined && current !== last.after && resumedIn(last.index, at);
  // Later entries win: the current version is never called the first, and with
  // two versions the older one is the first recorded, which it is.
  const labels = new Map<number, string>(trailing
    ? [[last.index, t.historyPrevious], [first.index, t.historyFirst]]
    : [
        [changes[changes.length - 2]?.index ?? -1, t.historyPrevious],
        [first.index, t.historyFirst],
        [last.index, t.historyCurrent],
      ]);
  const versionText = (text: string | null) => (text === null ? t.historyDeleted : `„${text}”`);
  const rows: HistoryRow[] = [];
  if (trailing) {
    rows.push({ row: "version", label: t.historyResumedNow, text: versionText(current), replacedBy: t.historyNotYet, source: t.historyUnobserved });
  }
  for (const entry of [...shown].reverse()) {
    if (entry.entry === "gap") {
      rows.push({ row: "gap", text: gapWords(entry.gap, entry.beforeIndex).text });
      continue;
    }
    const label = labels.get(entry.index);
    if (label === undefined) continue;
    const next = changes[changes.indexOf(entry) + 1];
    const replacedInGap = next === undefined ? trailing : resumedText(next) !== undefined;
    rows.push({
      row: "version",
      label: fill(label, { n: entry.index }),
      text: versionText(entry.after),
      replacedBy: replacedInGap ? t.historyInGap : next === undefined ? t.historyNotYet : fill(t.historyBy, { n: next.index }),
      source: changeSourceLabel(entry),
      event: { index: entry.index, source: entry.source },
    });
    const before = resumedText(entry);
    if (before !== undefined) {
      rows.push({
        row: "version",
        label: fill(t.historyResumed, { n: entry.index }),
        text: versionText(before),
        replacedBy: fill(t.historyBy, { n: entry.index }),
        source: t.historyUnobserved,
      });
    }
  }
  return rows;
}

const shortened = (value: string): string => {
  const text = value.trim();
  return characters(text) > 60 ? `${Array.from(text).slice(0, 60).join("").trimEnd()}…` : text;
};

/** A paragraph as the select names it: its place and the start of its text. */
export function paragraphOption(ordinal: number, node: DocumentNodeV3): string {
  return fill(t.paragraphOption, { k: ordinal, text: shortened(nodeText(node)) });
}

/** A paragraph the final text no longer holds, named by the last text the record shows for it. */
export function deletedOption(history: readonly ParagraphHistoryEntry[]): string {
  let last = "";
  for (const entry of history) {
    if (entry.entry === "change") last = entry.after ?? entry.before ?? last;
  }
  return fill(t.deletedOption, { text: shortened(last) });
}

/**
 * The paragraphs the record's changes touched that the final text no longer
 * holds, in the order they were first touched: their history stays reachable.
 */
export function deletedParagraphs(changes: readonly { blockIds: readonly string[] }[], finalIds: ReadonlySet<string>): string[] {
  return [...new Set(changes.flatMap((change) => change.blockIds))].filter((id) => !finalIds.has(id));
}

/**
 * The Timeline's positions over `steps`: the whole text is every change and already starts at
 * change 0; one paragraph's own changes get the start of the record in front, so a paragraph
 * with a single change still has a start and one step.
 */
export function timelineOf(wholeText: boolean, steps: readonly number[], n: number, place: number): { total: number; value: number } {
  if (wholeText) return { total: steps.length - 1, value: Math.max(place, 0) };
  return { total: steps.length, value: steps.length === 0 || n < steps[0]! ? 0 : place + 1 };
}

/** The change a Timeline position stands for (0 is the start of the record). */
export function changeAt(wholeText: boolean, steps: readonly number[], position: number): number | null {
  if (wholeText) return steps[position] ?? null;
  return position === 0 ? 0 : steps[position - 1] ?? null;
}

/** What one change did to a paragraph, placed in its text: `start` is a character position in the text after the change. */
export type ParagraphEdit = { start: number; removed: string; inserted: string };

/**
 * Where the change sits in the paragraph (by the common start and end of the
 * text before and after, as the record itself names removed and inserted).
 * Null when the text shown is not the text after the change: then nothing is placed.
 */
export function editOf(before: string | null, after: string | null, shown: string): ParagraphEdit | null {
  const a = [...(before ?? "")];
  const b = [...(after ?? "")];
  if (after === null || after !== shown) return null;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { start, removed: a.slice(start, a.length - end).join(""), inserted: b.slice(start, b.length - end).join("") };
}

/**
 * The edit of change `n` together with the changes right before it in the same
 * paragraph, of the same source and with no other change between: the record
 * keeps every key as a change, and one key alone would mark a single letter.
 */
export function runEditOf(history: readonly ParagraphHistoryEntry[], n: number, shown: string): ParagraphEdit | null {
  let i = history.findIndex((e) => e.entry === "change" && e.index === n);
  const last = history[i];
  if (last?.entry !== "change") return null;
  let first = last;
  // Consecutive indices can straddle a gap. Never highlight unobserved edits as part of this run.
  while (i > 0 && !last.studio && !last.restore && !last.suggestion) {
    const previous = history[--i]!;
    if (previous.entry !== "change" || previous.index !== first.index - 1
      || previous.source !== last.source || previous.studio || previous.restore || previous.suggestion) break;
    first = previous;
  }
  return editOf(first.before, last.after, shown);
}

/** Where each paragraph touched by change `n` was changed, for the word by word marking. */
export function paragraphEdits(
  touched: readonly { id: string; history: readonly ParagraphHistoryEntry[] }[], n: number, nodes: readonly DocumentNodeV3[],
): Map<string, ParagraphEdit> {
  const edits = new Map<string, ParagraphEdit>();
  for (const { id, history } of touched) {
    const node = nodes.find((x) => x.id === id);
    const edit = node === undefined ? null : runEditOf(history, n, nodeText(node));
    if (edit !== null) edits.set(id, edit);
  }
  return edits;
}

/** A text cut at the edit: the part before it, the removed words, the inserted ones, the rest. Offsets count characters. */
export type EditPiece = { text: string; kind: "plain" | "removed" | "inserted" };
export function splitByEdit(text: string, offset: number, edit: ParagraphEdit, removedDone: boolean): { pieces: EditPiece[]; removedDone: boolean } {
  const chars = [...text];
  const endIns = edit.start + [...edit.inserted].length;
  const pieces: EditPiece[] = [];
  let done = removedDone;
  let from = 0;
  const flush = (to: number, kind: EditPiece["kind"]) => {
    if (to > from) pieces.push({ text: chars.slice(from, to).join(""), kind });
    from = Math.max(from, to);
  };
  const local = (pos: number) => Math.min(chars.length, Math.max(0, pos - offset));
  const place = () => {
    // The removed words stand where the inserted ones begin (or where nothing was put in their place).
    if (!done && edit.removed !== "") pieces.push({ text: edit.removed, kind: "removed" });
    done = true;
  };
  if (!done && offset + chars.length >= edit.start) {
    flush(local(edit.start), "plain");
    // At the very end of this text the place may belong to the next text; it is placed here only when nothing follows.
    place();
  }
  if (done) {
    flush(local(endIns), "inserted");
  }
  flush(chars.length, "plain");
  return { pieces, removedDone: done };
}
