// ED-POB-130: numbering of appendix chapters (v5 §2.29), "Prilog A" and "A.1" below it, as the server's export
// writes them (server/downloads/export/appendix.ts). An appendix does not count among the chapters.
import { deriveChapters, NEUTRAL_CHAPTER_PROFILE, type Chapter, type ChapterProfile, type VersionedDocument } from "../document/document";

export const APPENDIX_LABEL = "Prilog";

/** A, B, … Z, AA, AB, …: as the columns of a sheet. */
export function appendixLetter(index: number): string {
  let out = "";
  for (let left = index; left > 0; left = Math.floor((left - 1) / 26)) {
    out = String.fromCharCode(65 + ((left - 1) % 26)) + out;
  }
  return out;
}

/** `deriveChapters`, with the appendices and the headings in them numbered by letter. */
export function chaptersWithAppendices(document: VersionedDocument, profile: ChapterProfile = NEUTRAL_CHAPTER_PROFILE): readonly Chapter[] {
  const numbers = new Map<string, string>();
  let letter = "";
  let appendices = 0;
  const counters = [0, 0];
  for (const node of document.nodes) {
    if (node.type !== "heading") continue;
    if (node.level === 1) {
      letter = "appendix" in node && node.appendix === true ? appendixLetter(++appendices) : "";
      counters.fill(0);
      if (letter) numbers.set(node.id, `${APPENDIX_LABEL} ${letter}`);
    } else if (letter) {
      counters[node.level - 2]! += 1;
      counters.fill(0, node.level - 1);
      numbers.set(node.id, [letter, ...counters.slice(0, node.level - 1)].join("."));
    }
  }
  const all = deriveChapters(document, profile).chapters;
  if (numbers.size === 0) return all;
  const rest = { ...document, nodes: document.nodes.filter((node) => node.type !== "heading" || !numbers.has(node.id)) } as VersionedDocument;
  const counted = new Map(deriveChapters(rest, profile).chapters.map((c) => [c.blockId, c.number]));
  return all.map((c) => ({ ...c, number: numbers.get(c.blockId) ?? counted.get(c.blockId) ?? c.number }));
}

export type CaptionNumber = { readonly value: number | string; readonly letter: string; readonly number: number; readonly restart: boolean;
  /** The place among its kind through the whole work: for ids in a file, which must not repeat. */
  readonly ordinal: number;
  /** A further picture of a group: it has the number of the figure before it (ED-POB-141). */
  readonly joins: boolean };

const CAPTIONED = new Set(["table", "image", "formula", "codeBlock"]);

/**
 * Numbers of captions: 1, 2 in the work, "A1", "A2" in appendix A, as the server's export counts them.
 * Ask once for every top level block, in order; `restart` is the first of its kind on either side of an appendix.
 */
export function captionNumbers(): (block: { type: string; level?: unknown; appendix?: unknown; group?: unknown }) => CaptionNumber | undefined {
  let previous: string | undefined;
  let letter = "";
  let appendices = 0;
  const counts = new Map<string, number>();
  const last = new Map<string, string>();
  const ordinals = new Map<string, number>();
  return ({ type, level, appendix, group }) => {
    const id = type === "image" ? (group as { id?: string } | null | undefined)?.id : undefined;
    const joins = id !== undefined && id === previous;
    previous = id;
    if (type === "heading" && level === 1) letter = appendix === true ? appendixLetter(++appendices) : "";
    if (!CAPTIONED.has(type)) return undefined;
    const key = `${letter} ${type}`;
    const number = (counts.get(key) ?? 0) + (joins ? 0 : 1);
    counts.set(key, number);
    const restart = !joins && (last.get(type) ?? "") !== letter;
    last.set(type, letter);
    const ordinal = (ordinals.get(type) ?? 0) + 1;
    ordinals.set(type, ordinal);
    return { value: letter ? `${letter}${number}` : number, letter, number, restart, ordinal, joins };
  };
}
