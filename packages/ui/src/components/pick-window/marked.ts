import { foldSearch } from "../../search";

export type MarkedPart = { readonly text: string; readonly hit: boolean };

/** The name cut into what the query matched and the rest, whatever the accents; the words of the query mark on their own. */
export function markedParts(name: string, query: string): MarkedPart[] {
  const letters = [...name];
  // Folded letter by letter, so a place in the folded text leads back to its letter.
  const from: number[] = [];
  let folded = "";
  letters.forEach((letter, at) => { for (const ch of foldSearch(letter)) { folded += ch; from.push(at); } });
  const hit = new Set<number>();
  for (const word of foldSearch(query).split(/\s+/u).filter(Boolean)) {
    const at = ` ${folded}`.indexOf(` ${word}`);
    const start = at >= 0 ? at : folded.indexOf(word);
    if (start >= 0) for (let k = start; k < start + word.length; k++) hit.add(from[k]!);
  }
  const parts: { text: string; hit: boolean }[] = [];
  letters.forEach((letter, at) => {
    const last = parts.at(-1);
    if (last && last.hit === hit.has(at)) last.text += letter;
    else parts.push({ text: letter, hit: hit.has(at) });
  });
  return parts;
}
