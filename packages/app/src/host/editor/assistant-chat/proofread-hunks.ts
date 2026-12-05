// ED-D-PRIHVATI (prototype assist2.js 38-44, 112-120): a proofreading answer shown as separate changes the
// student accepts or rejects one by one or all at once. Pure: no editor, no network. Nothing here puts text
// into the work; the caller does that only through the evidence path for assistant text.
import { wordDiff } from "../../teacher/n11/model";

/** One change: the characters `from`..`to` of the original become `insert`. */
export type ProofreadEdit = {
  readonly kind: "edit";
  readonly id: number;
  readonly from: number;
  readonly to: number;
  readonly remove: string;
  readonly insert: string;
  /** The change touches a citation or a footnote, which the assistant never changes. */
  readonly atom: boolean;
};
export type ProofreadPart = { readonly kind: "same"; readonly text: string } | ProofreadEdit;

/** A range of the original text that holds a citation or a footnote. */
export type AtomRange = { readonly from: number; readonly to: number };

const touches = (edit: { from: number; to: number }, atom: AtomRange): boolean =>
  edit.from === edit.to
    ? edit.from > atom.from && edit.from < atom.to
    : edit.from < atom.to && edit.to > atom.from;

/**
 * The changes from `original` to `proposal`, word by word. A run of removed and added words with nothing
 * equal between them is one change. Returns null when the texts are too long to compare.
 */
export function proofreadParts(original: string, proposal: string, atoms: readonly AtomRange[] = []): readonly ProofreadPart[] | null {
  const diff = wordDiff(original, proposal);
  if (diff === null) return null;
  const parts: ProofreadPart[] = [];
  let at = 0;
  let open: { from: number; remove: string; insert: string } | null = null;
  const close = () => {
    if (open === null) return;
    const edit = { from: open.from, to: open.from + open.remove.length };
    parts.push({ kind: "edit", id: parts.filter((p) => p.kind === "edit").length, ...edit, remove: open.remove, insert: open.insert, atom: atoms.some((a) => touches(edit, a)) });
    open = null;
  };
  for (const part of diff) {
    if (part.kind === "same") {
      close();
      parts.push({ kind: "same", text: part.text });
      at += part.text.length;
      continue;
    }
    open ??= { from: at, remove: "", insert: "" };
    if (part.kind === "removed") {
      open.remove += part.text;
      at += part.text.length;
    } else open.insert += part.text;
  }
  close();
  return parts;
}

export const editsOf = (parts: readonly ProofreadPart[]): readonly ProofreadEdit[] =>
  parts.filter((p): p is ProofreadEdit => p.kind === "edit");

export type Decision = "accepted" | "rejected";
export type Decisions = ReadonlyMap<number, Decision>;

/** Every change that may be decided gets the same decision; a change that touches a citation stays undecided. */
export function decideAll(parts: readonly ProofreadPart[], decision: Decision): Decisions {
  return new Map(editsOf(parts).filter((e) => !e.atom).map((e) => [e.id, decision]));
}

export function decide(decisions: Decisions, edit: ProofreadEdit, decision: Decision): Decisions {
  if (edit.atom) return decisions;
  const next = new Map(decisions);
  next.set(edit.id, decision);
  return next;
}

export type ProofreadCount = { readonly total: number; readonly accepted: number; readonly rejected: number };

export function countOf(parts: readonly ProofreadPart[], decisions: Decisions): ProofreadCount {
  const values = [...decisions.values()];
  return {
    total: editsOf(parts).length,
    accepted: values.filter((d) => d === "accepted").length,
    rejected: values.filter((d) => d === "rejected").length,
  };
}

/**
 * The accepted changes, last first, so each one is applied to text the earlier ones have not moved.
 * A change that touches a citation is never among them.
 */
export function acceptedEdits(parts: readonly ProofreadPart[], decisions: Decisions): readonly ProofreadEdit[] {
  return editsOf(parts).filter((e) => !e.atom && decisions.get(e.id) === "accepted").sort((a, b) => b.from - a.from);
}

/** The original with the accepted changes applied. */
export function applyAccepted(original: string, parts: readonly ProofreadPart[], decisions: Decisions): string {
  let text = original;
  for (const e of acceptedEdits(parts, decisions)) text = text.slice(0, e.from) + e.insert + text.slice(e.to);
  return text;
}
