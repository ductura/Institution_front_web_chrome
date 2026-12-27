// The work as it would read without the text of one change (R-43). It makes a picture for the reader and nothing else: the
// record and the documents it was read from are never written to.
import type { DocumentNodeV3 } from "@/domain/document";
import type { TextLineage } from "./text-lineage";

type Json = null | string | number | boolean | Json[] | { [key: string]: Json };

/** The text pieces of a block, in the order its text is read in. */
function textsIn(value: Json): string {
  if (Array.isArray(value)) return value.map(textsIn).join("");
  if (value === null || typeof value !== "object") return "";
  return value.type === "text" && typeof value.text === "string" ? value.text : Object.values(value).map(textsIn).join("");
}

/** A copy without the units `gone` says; a piece left with no text goes with it. */
function strip(value: Json, gone: (unit: number) => boolean, place: { at: number }): Json | undefined {
  if (Array.isArray(value)) return value.flatMap((item) => { const left = strip(item, gone, place); return left === undefined ? [] : [left]; });
  if (value === null || typeof value !== "object") return value;
  if (value.type === "text" && typeof value.text === "string") {
    let text = "";
    for (const unit of value.text.split("")) if (!gone(place.at++)) text += unit;
    return text === "" ? undefined : { ...value, text };
  }
  return Object.fromEntries(Object.entries(value).flatMap(([key, own]) => { const left = strip(own, gone, place); return left === undefined ? [] : [[key, left]]; }));
}

/** Null when the work holds no text of that change. A paragraph all of whose text it brought is left out whole. */
export function withoutChange(nodes: readonly DocumentNodeV3[], lineage: TextLineage, change: number): DocumentNodeV3[] | null {
  let found = false;
  const left = nodes.flatMap((node) => {
    const writers = lineage.writers.get(node.id);
    if (writers === undefined || !writers.includes(change) || textsIn(node as unknown as Json) !== lineage.texts.get(node.id)) return [node];
    found = true;
    if (writers.every((writer) => writer === change)) return [];
    return [strip(node as unknown as Json, (unit) => writers[unit] === change, { at: 0 }) as unknown as DocumentNodeV3];
  });
  return found ? left : null;
}

/** An insertion of at least this many characters is offered to be left out; a letter or a word is no "insert". */
export const LEAST_INSERT = 20;

/** The changes that stand in this paragraph with enough text to be left out, each with the start of its text here. */
export function insertsIn(lineage: TextLineage, id: string): readonly { change: number; text: string }[] {
  const writers = lineage.writers.get(id) ?? [], text = lineage.texts.get(id) ?? "";
  const own = new Map<number, string>();
  writers.forEach((change, unit) => { if (change !== 0) own.set(change, (own.get(change) ?? "") + text[unit]!); });
  return [...own].filter(([, words]) => words.trim().length >= LEAST_INSERT).map(([change, words]) => ({ change, text: words })).sort((a, b) => a.change - b.change);
}

/** The places in `left` where the text of the change stood, as empty ranges the sheet draws a mark at. A paragraph left
 *  out whole is marked at the end of the one before it, or at the start of the work. */
export function placesOf(left: readonly DocumentNodeV3[], lineage: TextLineage, change: number) {
  const places = new Map<string, { from: number; to: number; kind: "removed" }[]>();
  const put = (id: string, at: number) => {
    const own = places.get(id) ?? [];
    if (own.at(-1)?.from !== at) places.set(id, [...own, { from: at, to: at, kind: "removed" }]);
  };
  const kept = new Set<string>(left.map((node) => node.id));
  let before: DocumentNodeV3 | null = null;
  for (const [id, writers] of lineage.writers) {
    const node = left.find((own) => own.id === id);
    if (!writers.includes(change)) { before = node ?? before; continue; }
    if (!kept.has(id)) {
      if (before) put(before.id, textsIn(before as unknown as Json).length);
      else if (left[0]) put(left[0].id, 0);
      continue;
    }
    let at = 0;
    for (const writer of writers) if (writer === change) put(id, at); else at++;
    before = node ?? before;
  }
  return places;
}
