// ED-D-PRIHVATI (prototype assist2.js 38-44, 49-52, 115-116): a proofreading answer shown as separate changes the
// student accepts or rejects one by one or all at once. Pure: no editor, no network, nothing saved. Nothing here
// puts text into the work; that waits for the evidence path for assistant text.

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

/** Above this many compared pairs of words the answer is shown as plain text (as the prototype). */
const MAX_PAIRS = 600_000;

const touches = (edit: { from: number; to: number }, atom: AtomRange): boolean =>
  edit.from === edit.to
    ? edit.from > atom.from && edit.from < atom.to
    : edit.from < atom.to && edit.to > atom.from;

const commonTail = (a: string, b: string): number => {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n] && /\s/.test(a[a.length - 1 - n]!)) n++;
  return n;
};

/**
 * The changes from `original` to `proposal`, word by word (words and the spaces between them). Changed words
 * with only spaces between them are one change. Returns null when the texts are too long to compare.
 */
export function proofreadParts(original: string, proposal: string, atoms: readonly AtomRange[] = []): readonly ProofreadPart[] | null {
  const a = original.split(/(\s+)/);
  const b = proposal.split(/(\s+)/);
  const n = a.length, m = b.length;
  if (n * m > MAX_PAIRS) return null;
  const w = m + 1;
  const table = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * w + j] = a[i] === b[j] ? table[(i + 1) * w + j + 1]! + 1 : Math.max(table[(i + 1) * w + j]!, table[i * w + j + 1]!);
    }
  }
  type Raw = { same: string } | { remove: string; insert: string };
  const raw: Raw[] = [];
  let open: { remove: string; insert: string } | null = null;
  const same = (text: string) => {
    if (open !== null && !/\S/.test(text)) { open.remove += text; open.insert += text; return; }
    open = null;
    const last = raw[raw.length - 1];
    if (last !== undefined && "same" in last) last.same += text; else raw.push({ same: text });
  };
  const change = (remove: string, insert: string) => {
    if (open === null) { open = { remove: "", insert: "" }; raw.push(open); }
    open.remove += remove;
    open.insert += insert;
  };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { same(a[i]!); i++; j++; }
    else if (table[(i + 1) * w + j]! >= table[i * w + j + 1]!) change(a[i++]!, "");
    else change("", b[j++]!);
  }
  while (i < n) change(a[i++]!, "");
  while (j < m) change("", b[j++]!);

  const parts: ProofreadPart[] = [];
  const pushSame = (text: string) => {
    if (text === "") return;
    const last = parts[parts.length - 1];
    if (last?.kind === "same") parts[parts.length - 1] = { kind: "same", text: last.text + text };
    else parts.push({ kind: "same", text });
  };
  let at = 0, id = 0;
  for (const r of raw) {
    if ("same" in r) { pushSame(r.same); at += r.same.length; continue; }
    // Spaces left at the end of a change go back to the unchanged text.
    const tail = commonTail(r.remove, r.insert);
    const remove = r.remove.slice(0, r.remove.length - tail);
    const insert = r.insert.slice(0, r.insert.length - tail);
    if (remove !== insert) {
      const edit = { from: at, to: at + remove.length };
      parts.push({ kind: "edit", id: id++, ...edit, remove, insert, atom: atoms.some((x) => touches(edit, x)) });
    } else pushSame(remove);
    pushSame(r.remove.slice(r.remove.length - tail));
    at += r.remove.length;
  }
  return parts;
}

export const editsOf = (parts: readonly ProofreadPart[]): readonly ProofreadEdit[] =>
  parts.filter((p): p is ProofreadEdit => p.kind === "edit");

/** The changes the student may decide: never one that touches a citation or footnote. */
export const decidable = (parts: readonly ProofreadPart[]): readonly ProofreadEdit[] => editsOf(parts).filter((e) => !e.atom);

export type Decision = "accepted" | "rejected";
export type Decisions = ReadonlyMap<number, Decision>;

/** Every change that may be decided gets the same decision. */
export function decideAll(parts: readonly ProofreadPart[], decision: Decision): Decisions {
  return new Map(decidable(parts).map((e) => [e.id, decision]));
}

/** The same decision again takes it back, as in the prototype. */
export function decide(decisions: Decisions, edit: ProofreadEdit, decision: Decision): Decisions {
  if (edit.atom) return decisions;
  const next = new Map(decisions);
  if (next.get(edit.id) === decision) next.delete(edit.id); else next.set(edit.id, decision);
  return next;
}

export type ProofreadCount = { readonly total: number; readonly accepted: number; readonly rejected: number };

export function countOf(parts: readonly ProofreadPart[], decisions: Decisions): ProofreadCount {
  const edits = decidable(parts);
  return {
    total: edits.length,
    accepted: edits.filter((e) => decisions.get(e.id) === "accepted").length,
    rejected: edits.filter((e) => decisions.get(e.id) === "rejected").length,
  };
}

/** The accepted changes, last first, so each one is applied to text the earlier ones have not moved. */
export function acceptedEdits(parts: readonly ProofreadPart[], decisions: Decisions): readonly ProofreadEdit[] {
  return decidable(parts).filter((e) => decisions.get(e.id) === "accepted").sort((x, y) => y.from - x.from);
}

/** The original with the accepted changes applied. */
export function applyAccepted(original: string, parts: readonly ProofreadPart[], decisions: Decisions): string {
  let text = original;
  for (const e of acceptedEdits(parts, decisions)) text = text.slice(0, e.from) + e.insert + text.slice(e.to);
  return text;
}
