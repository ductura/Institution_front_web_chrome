/**
 * Find and replace in the editor, the domain and editor part (DAN-507,
 * M5.10-P02; contract #1091 c.6587093852). No interface here: D-235 has no
 * approved image for it yet.
 *
 * - `searchDocument` finds literal matches inside each text block, never
 *   across two blocks; a match may cross a mark boundary. It binds the result
 *   to the document it searched.
 * - ED-FR-1: it also finds matches in the text of a footnote and in each drawn
 *   table cell. Those live in an atom's attributes, so such a match covers the
 *   whole atom (`from`/`to`) and says where in the attribute it stands
 *   (`field`). A replacement there rewrites the atom's attribute; when the new
 *   note or table would not validate, that atom is left as it is.
 * - Istodobnost: a result applies only to that same document object. Any
 *   change after the search (typing, a paste, an undo that restores the same
 *   text) gives a new document, and the result is refused as `stale`; a
 *   change of the selection alone keeps the document and the result.
 * - "Replace all" is one transaction in one pass over the matches found
 *   before it, last to first, so a replacement that makes a new match is never
 *   searched again. It is declared with `asFindReplace`: `recordWithSource` records
 *   it as an event of its own, one undo step takes it back, and it goes
 *   through the same capture as every other change. History is closed before
 *   it (`closeHistory` on the transaction) and after it (`FindReplaceHistory`
 *   appends an empty closing transaction), so neither the typing before nor
 *   the typing right after it joins its undo step.
 * - Nothing is logged, sent or stored: the query and the text stay here.
 */

import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";

import { MAX_EDIT_STEP_BYTES } from "../document/document/edit-step";
import { isAllowedTrimmedText } from "../document/document/forbidden";
import { MAX_FOOTNOTE_TEXT_CODE_POINTS } from "../document/document/schema";
import { findLiteral, isSearchableText, type LiteralQuery } from "../document/text/find-literal";

import { FOOTNOTE } from "./atoms-v3";
import { validBlockAtom } from "./extensions-v4";
import { blockAtomFromAttrs, blockAtomToAttrs } from "./interop-v4";
import { asFindReplace, isFindReplaceTransaction } from "./source";
import { withKeptFormulas } from "./kept-fields";

/**
 * Most matches one search keeps and "replace all" changes. It bounds the work,
 * not the size: a match in an atom rewrites the whole atom, so the size of one
 * event is bounded by `MAX_REPLACE_STEP_BYTES` (D-96).
 */
export const MAX_REPLACE_ALL = 1_000;

/**
 * Most bytes the steps of one replacement may take: half the segment limit, so the rest of the event always fits.
 * A replacement over it is refused as `too_many`, as one over `MAX_REPLACE_ALL` is.
 */
const MAX_REPLACE_STEP_BYTES = MAX_EDIT_STEP_BYTES / 2;

/** A match inside an atom's text: the footnote's text (`cell` null) or one table cell, as UTF-16 offsets. */
export type AtomField = Readonly<{ cell: readonly [row: number, column: number] | null; from: number; to: number }>;

/** With `field`, `from`/`to` are the atom's own range and the match stands in that field. */
export type SearchMatch = Readonly<{ from: number; to: number; blockId: string | null; field?: AtomField }>;

export type SearchResult = Readonly<{
  /** The document searched; the result applies to it alone. */
  doc: ProseMirrorNode;
  query: LiteralQuery;
  /** At most `MAX_REPLACE_ALL`, in document order. */
  matches: readonly SearchMatch[];
  /** More matches than `MAX_REPLACE_ALL` exist. */
  overLimit: boolean;
}>;

export type ReplaceRefusal = "stale" | "no_match" | "unchanged" | "invalid_replacement" | "too_many" | "note_or_cell";

export type ReplaceOutcome =
  /** `kept`: matches left as they are, because their note or table cannot hold the text that would remain. */
  | Readonly<{ ok: true; tr: Transaction; count: number; kept: number }>
  | Readonly<{ ok: false; reason: ReplaceRefusal }>;

/** A stand-in for each inline node that is not text, so offsets stay positions. */
const LEAF = "￼";

/** The cells of a table atom, row by row. A cell under a merge is empty by the contract, so it never matches. */
function tableCells(attrs: Record<string, unknown>): { cell: readonly [number, number]; text: string }[] {
  const rows = Array.isArray(attrs.rows) ? (attrs.rows as unknown[]) : [];
  const cells: { cell: readonly [number, number]; text: string }[] = [];
  rows.forEach((row, r) => {
    if (!Array.isArray(row)) return;
    row.forEach((text, c) => { if (typeof text === "string") cells.push({ cell: [r, c], text }); });
  });
  return cells;
}

/** Matches in `doc`, capped within the requested scope, or null for an invalid query. */
export function searchDocument(doc: ProseMirrorNode, query: LiteralQuery, include?: (match: SearchMatch) => boolean): SearchResult | null {
  if (!isSearchableText(query.text)) return null;
  const matches: SearchMatch[] = [];
  let overLimit = false;
  /** Keeps `match` when it is in scope; false once the cap is passed. */
  const keep = (match: SearchMatch) => {
    if (include && !include(match)) return true;
    if (matches.length === MAX_REPLACE_ALL) {
      overLimit = true;
      return false;
    }
    matches.push(match);
    return true;
  };
  const inField = (text: string, cell: AtomField["cell"], at: number, size: number, blockId: string | null) =>
    findLiteral(text, query).map(({ from, to }): SearchMatch => ({ from: at, to: at + size, blockId, field: { cell, from, to } }));
  if (query.text !== "") {
    doc.descendants((node, pos) => {
      if (overLimit) return false;
      const blockId = typeof node.attrs.nodeId === "string" ? node.attrs.nodeId : null;
      if (node.type.name === "table") {
        for (const { cell, text } of tableCells(node.attrs)) {
          if (!inField(text, cell, pos, node.nodeSize, blockId).every(keep)) break;
        }
        return false;
      }
      if (!node.isTextblock) return true;
      let text = "";
      const leaves: number[] = [];
      const found: SearchMatch[] = [];
      node.forEach((child, offset) => {
        if (child.isText) text += child.text!;
        else {
          leaves.push(text.length);
          text += LEAF.repeat(child.nodeSize);
          if (child.type.name === FOOTNOTE && typeof child.attrs.text === "string") {
            found.push(...inField(child.attrs.text, null, pos + 1 + offset, child.nodeSize, blockId));
          }
        }
      });
      for (const { from, to } of findLiteral(text, query)) {
        if (leaves.some((leaf) => leaf >= from && leaf < to)) continue;
        found.push({ from: pos + 1 + from, to: pos + 1 + to, blockId });
      }
      // Document order: the matches of a note stand where the note stands in the text.
      found.sort((a, b) => a.from - b.from);
      found.every(keep);
      return false;
    });
  }
  return { doc, query, matches, overLimit };
}

/** The text of `field` in the atom `node`. */
function fieldText(node: ProseMirrorNode, field: AtomField): string {
  const text: unknown = field.cell === null ? node.attrs.text : (node.attrs.rows as string[][])[field.cell[0]]?.[field.cell[1]];
  return typeof text === "string" ? text.slice(field.from, field.to) : "";
}

/** The attributes of the atom `node` with `fields` replaced (last to first), or null when it would not validate. */
function rewrittenAtom(node: ProseMirrorNode, fields: readonly AtomField[], replacement: string): Record<string, unknown> | null {
  const replace = (text: string, cell: AtomField["cell"]) => {
    let out = text;
    for (const field of fields) {
      if (field.cell?.[0] === cell?.[0] && field.cell?.[1] === cell?.[1]) out = out.slice(0, field.from) + replacement + out.slice(field.to);
    }
    return out;
  };
  if (node.type.name === FOOTNOTE) {
    // Formatted content must keep to its text, and nothing here writes it: such a note is found but left as it is.
    if ((node.attrs.content ?? null) !== null) return null;
    // A note never starts or ends with white space: what a word taken from its edge leaves behind goes too.
    const text = replace(String(node.attrs.text), null).trim();
    return isAllowedTrimmedText(text, MAX_FOOTNOTE_TEXT_CODE_POINTS) ? { ...node.attrs, text } : null;
  }
  const rows = (node.attrs.rows as string[][]).map((row, r) => row.map((text, c) => replace(text, [r, c])));
  const table = validBlockAtom("table", { ...blockAtomFromAttrs("table", node.attrs), rows });
  return table ? withKeptFormulas(node.attrs, { ...node.attrs, ...blockAtomToAttrs(table) }) : null;
}

/** UTF-8 bytes of the steps of `tr` as JSON, the form the evidence event keeps them in. */
function stepBytes(tr: Transaction): number {
  return new TextEncoder().encode(JSON.stringify(tr.steps.map((step) => step.toJSON()))).length;
}

function replaceMatches(state: EditorState, matches: readonly SearchMatch[], replacement: string): ReplaceOutcome {
  const { doc, schema } = state;
  const tr = state.tr;
  let count = 0;
  let kept = 0;
  const reversed = [...matches].reverse();
  for (let i = 0; i < reversed.length; i += 1) {
    const { from, to, field } = reversed[i]!;
    if (field) {
      // Every match of one atom in one change; they come last to first, so the earlier offsets stay right.
      const fields: AtomField[] = [];
      for (; reversed[i]?.from === from && reversed[i]!.field; i += 1) fields.push(reversed[i]!.field!);
      i -= 1;
      const node = doc.nodeAt(from)!;
      const changed = fields.filter((f) => fieldText(node, f) !== replacement).length;
      if (changed === 0) continue;
      const attrs = rewrittenAtom(node, fields, replacement);
      if (attrs === null) { kept += changed; continue; }
      tr.setNodeMarkup(from, undefined, attrs);
      count += changed;
      continue;
    }
    if (doc.textBetween(from, to) === replacement) continue;
    if (replacement === "") tr.delete(from, to);
    else tr.replaceWith(from, to, schema.text(replacement, doc.nodeAt(from)?.marks));
    count += 1;
  }
  if (!tr.docChanged) return { ok: false, reason: kept > 0 ? "note_or_cell" : "unchanged" };
  // A rewritten atom is recorded whole, so long footnotes or tables can pass the segment limit well before
  // `MAX_REPLACE_ALL` matches (Codex, #1705): refused before it reaches the recorder.
  if (stepBytes(tr) > MAX_REPLACE_STEP_BYTES) return { ok: false, reason: "too_many" };
  // Never one undo step with the typing before it.
  closeHistory(tr);
  asFindReplace(tr);
  return { ok: true, tr, count, kept };
}

function refusal(state: EditorState, result: SearchResult, replacement: string): ReplaceRefusal | null {
  if (state.doc !== result.doc) return "stale";
  if (!isSearchableText(replacement)) return "invalid_replacement";
  if (result.matches.length === 0) return "no_match";
  return null;
}

/** One transaction that replaces every match of `result`; refused over `MAX_REPLACE_ALL`. */
export function replaceAllTransaction(state: EditorState, result: SearchResult, replacement: string): ReplaceOutcome {
  const reason = refusal(state, result, replacement) ?? (result.overLimit ? "too_many" : null);
  if (reason !== null) return { ok: false, reason };
  return replaceMatches(state, result.matches, replacement);
}

/** One transaction that replaces the match at `index` of `result`. */
export function replaceMatchTransaction(
  state: EditorState,
  result: SearchResult,
  index: number,
  replacement: string,
): ReplaceOutcome {
  const reason = refusal(state, result, replacement);
  if (reason !== null) return { ok: false, reason };
  const match = result.matches[index];
  if (match === undefined) return { ok: false, reason: "no_match" };
  return replaceMatches(state, [match], replacement);
}

/**
 * Closes the history group right after a find and replace. `closeHistory` on
 * the transaction only ends the group before it; without this, typing next to
 * a match within the history's group delay would join the replacement's undo
 * step (Codex c.4447413741). The appended transaction has no steps, so it
 * changes neither the document nor the evidence.
 */
export const FindReplaceHistory = Extension.create({
  name: "findReplaceHistory",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("findReplaceHistory"),
        appendTransaction(transactions, _oldState, newState) {
          const replaced = transactions.some((tr) => tr.docChanged && isFindReplaceTransaction(tr));
          return replaced ? closeHistory(newState.tr) : null;
        },
      }),
    ];
  },
});
