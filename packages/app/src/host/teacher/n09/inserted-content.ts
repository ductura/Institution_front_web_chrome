// A change that put in, took out or replaced a picture, a chart or a formula has no words of its own, so it read as
// formatting. It is named here by what the two verified documents around it hold, and shown with the recorded values.
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";

import { insertedContentMessages as m } from "./inserted-content.messages.hr";
import type { changeTexts } from "./panel-model";

export type InsertedLine = { name: string; value: string };
type Texts = ReturnType<typeof changeTexts>;

type Player = Pick<Extract<ReplayPlayer, { ok: true }>, "documentAt" | "documentBefore">;
type Json = { readonly [key: string]: unknown };
type Atom = { type: "image" | "formula"; id: string | null; block: string; attrs: Json };
type Found = { atom: Atom; action: "added" | "removed" | "changed" };

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const listOf = (node: unknown): readonly unknown[] => (isObject(node) && Array.isArray(node.content) ? node.content : []);
const attrsOf = (node: Json): Json => (isObject(node.attrs) ? node.attrs : {});
const textOf = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

function atomsIn(node: unknown, block: string, found: Atom[]): void {
  if (!isObject(node)) return;
  const attrs = attrsOf(node);
  if (node.type === "image" || node.type === "formula" || node.type === "inlineFormula") {
    const id = node.type === "inlineFormula" ? null : textOf(attrs.nodeId) || null;
    found.push({ type: node.type === "image" ? "image" : "formula", id, block, attrs });
  }
  for (const child of listOf(node)) atomsIn(child, block, found);
}

/** The atoms of the blocks that the other document does not share; an unchanged block is the same object in both. */
function atomsOf(document: unknown, other: unknown): Atom[] {
  const shared = new Set(listOf(other));
  const found: Atom[] = [];
  for (const block of listOf(document)) {
    if (!shared.has(block) && isObject(block)) atomsIn(block, textOf(attrsOf(block).nodeId), found);
  }
  return found;
}

/** What an atom holds, without its identifier. */
const held = ({ type, block, id, attrs }: Atom): string =>
  JSON.stringify([type, id === null ? block : "", Object.keys(attrs).filter((key) => key !== "nodeId").sort().map((key) => [key, attrs[key]])]);
const content = ({ type, attrs }: Atom): unknown => (type === "image" ? attrs.attachmentSha256 : attrs.tex);

export function atomChanges(before: unknown, after: unknown): Found[] {
  const was = atomsOf(before, after);
  const now = atomsOf(after, before);
  const take = (match: (a: Atom) => boolean): Atom | undefined => {
    const at = was.findIndex(match);
    return at < 0 ? undefined : was.splice(at, 1)[0];
  };
  const found: Found[] = [];
  // The same content, moved or only now given an identifier, is no change of content.
  const left = now.filter((atom) => take((a) => held(a) === held(atom)) === undefined);
  for (const atom of left) {
    const previous = take((a) => a.type === atom.type && (atom.id === null ? a.id === null && a.block === atom.block : a.id === atom.id));
    if (!previous) found.push({ atom, action: "added" });
    else if (content(previous) !== content(atom)) found.push({ atom, action: "changed" });
  }
  for (const atom of was) found.push({ atom, action: "removed" });
  return found;
}

function linesOf({ type, attrs }: Atom): InsertedLine[] {
  if (type === "formula") return [{ name: m.tex, value: textOf(attrs.tex) }];
  return ([[m.title, attrs.title], [m.source, attrs.source], [m.alt, attrs.alt]] as const)
    // A typed "Izvor:" is not repeated beside the same word as the name of the line.
    .flatMap(([name, value]) => {
      const shown = name === m.source ? textOf(value).replace(/^izvor\s*:\s*/iu, "") : textOf(value);
      return shown === "" ? [] : [{ name, value: shown }];
    });
}

/** `texts` with a name, and the recorded values, on every change that only moved a picture or a formula in or out. */
export function insertedDisplay(player: Player, changes: readonly ReplayPlayerChange[], texts: Texts): Texts {
  let display: Texts | undefined;
  for (const change of changes) {
    if (change.kind === "format" || change.suggestion || change.restore || change.studio || change.stepsNotReceived) continue;
    const text = texts.get(change.index);
    if (text?.inserted || text?.removed || text?.footnotes || text?.marked) continue;
    const found = atomChanges(player.documentBefore(change.index), player.documentAt(change.index));
    const first = found[0];
    if (!first) continue;
    // A chart is recorded as a picture that names the table it was drawn from.
    const kind = first.atom.type === "image" && isObject(first.atom.attrs.chartSource) ? "chart" : first.atom.type;
    const label = m[kind][first.action];
    const lines = found.flatMap(({ atom }) => linesOf(atom));
    if (lines.length === 0) lines.push({ name: "", value: m.noCaption });
    const read = `${label}. ${lines.map(({ name, value }) => (name ? `${name}: ${value}` : value)).join(". ")}`;
    display ??= new Map(texts);
    display.set(change.index, { inserted: "", removed: "", marked: { id: first.atom.block, label, spoken: label, read, insert: lines } });
  }
  return display ?? texts;
}
