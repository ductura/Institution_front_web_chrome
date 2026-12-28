// How a paragraph's texts are cut into pieces for the sheet, with the caret after the shown change. Pure decisions only, and nothing
// here judges: a piece is plain, put in, taken out, pasted or not.
import { splitByEdit, type ParagraphEdit } from "@/components/replay/replay-view";

export type Origin = "typed" | "pasted";

export type SheetPiece = { kind: "plain" | "inserted" | "removed"; text: string; pasted: boolean } | { kind: "caret" };

/** A letter or a digit: where two of them meet, two words would read as one. */
export const WORD = /[\p{L}\p{M}\p{N}]/u;

/**
 * The pieces that follow a struck out word with no space between them ("odlukedonošenje"). The stylesheet sets them apart; the
 * text of the work gets no character it does not have.
 */
export function apartPieces(all: readonly (readonly SheetPiece[] | null)[]): ReadonlySet<SheetPiece> {
  const apart = new Set<SheetPiece>();
  let struck = false;
  for (const pieces of all) {
    if (pieces === null) { struck = false; continue; }
    for (const piece of pieces) {
      if (piece.kind === "caret" || piece.text === "") continue;
      const chars = [...piece.text];
      if (struck && piece.kind !== "removed" && WORD.test(chars[0]!)) apart.add(piece);
      struck = piece.kind === "removed" && WORD.test(chars[chars.length - 1]!);
    }
  }
  return apart;
}

/**
 * The pieces of each text of a paragraph (null for an inline atom, which has none), cut at the shown change and wherever
 * pasted text begins or ends. The caret stands after what the change put in, or after what it took out.
 */
export function blockPieces(texts: readonly (string | null)[], edit: ParagraphEdit | null, origins: readonly Origin[] | null): (SheetPiece[] | null)[] {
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
  for (let i = out.length - 1; i >= 0; i--) {
    const pieces = out[i];
    const k = pieces?.findLastIndex((p) => p.kind === "inserted" || p.kind === "removed") ?? -1;
    if (k >= 0) { pieces!.splice(k + 1, 0, { kind: "caret" }); break; }
  }
  return out;
}
