/**
 * ED-REPRODUKCIJA-VIDEO B: the sheet of the replay drawn like a video frame. Pure decisions only: which characters of a
 * paragraph were put in by a paste or a drop (and are still there), and how a paragraph's texts are cut into pieces for
 * the shown change, with the caret after it. Nothing here judges: a piece is plain, put in, taken out, pasted or not.
 */
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { characters, editOf, splitByEdit, type ParagraphEdit } from "@/components/replay/replay-view";

import { pasted } from "./video";
import type { ShownEdit } from "./whole-word";

export type Origin = "typed" | "pasted";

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

export type SheetPiece = { kind: "plain" | "inserted" | "removed"; text: string; pasted: boolean } | { kind: "caret" };

/**
 * The pieces of each text of a paragraph (null for an inline atom, which has none), cut at the shown change and wherever
 * pasted text begins or ends. The caret stands after what the change put in, or after what it took out; an edit widened to
 * whole words says itself where that is, and the caret may then stand inside the marked word.
 */
export function blockPieces(texts: readonly (string | null)[], edit: ShownEdit | null, origins: readonly Origin[] | null): (SheetPiece[] | null)[] {
  if (origins === null && edit === null) {
    return texts.map(text => text === null ? null : text ? [{ kind: "plain", text, pasted: false }] : []);
  }
  const isPasted = (at: number) => origins?.[at] === "pasted";
  let offset = 0;
  let removedDone = false;
  const out = texts.map((text) => {
    if (text === null) return null;
    const split = edit === null ? { pieces: [{ text, kind: "plain" as const }], removedDone } : splitByEdit(text, offset, edit, removedDone);
    removedDone = split.removedDone;
    const pieces: SheetPiece[] = [];
    let at = offset;
    for (const piece of split.pieces) {
      if (piece.kind === "removed") { pieces.push({ ...piece, pasted: false }); continue; }
      const chars = [...piece.text];
      let from = 0;
      for (let i = 1; i <= chars.length; i++) {
        if (i < chars.length && isPasted(at + i) === isPasted(at + i - 1)) continue;
        pieces.push({ kind: piece.kind, text: chars.slice(from, i).join(""), pasted: isPasted(at + from) });
        from = i;
      }
      at += chars.length;
    }
    offset = at;
    return pieces;
  });
  if (edit === null) return out;
  if (edit.caret !== undefined) { placeCaret(out, edit.caret); return out; }
  for (let i = out.length - 1; i >= 0; i--) {
    const pieces = out[i];
    const k = pieces?.findLastIndex((p) => p.kind === "inserted" || p.kind === "removed") ?? -1;
    if (k >= 0) { pieces!.splice(k + 1, 0, { kind: "caret" }); break; }
  }
  return out;
}

/** Puts the caret after the last piece that ends at `caret`, or into the piece that goes over it. */
function placeCaret(out: (SheetPiece[] | null)[], caret: number): void {
  let end = 0;
  let after: [SheetPiece[], number] | null = null;
  for (const pieces of out) {
    for (const [k, p] of (pieces ?? []).entries()) {
      const chars = p.kind === "plain" || p.kind === "inserted" ? [...p.text] : [];
      if (end < caret && end + chars.length > caret && p.kind !== "caret") {
        const cut = caret - end;
        pieces!.splice(k, 1, { ...p, text: chars.slice(0, cut).join("") }, { kind: "caret" }, { ...p, text: chars.slice(cut).join("") });
        return;
      }
      end += chars.length;
      if (end === caret) after = [pieces!, k + 1];
    }
  }
  after?.[0].splice(after[1], 0, { kind: "caret" });
}
