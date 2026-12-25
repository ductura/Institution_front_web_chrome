// "Odakle je tekst": the chapters of the work, each with its paragraphs and how their text came in, from the ranges of the
// record laid over the text (shared/provenance). Pure. Typed text is drawn and never counted (D-127); no share and no total.
import type { MarkedText } from "../../shared/provenance/marked-text";
import type { MarkKind } from "../../shared/provenance/origin";

export type Way = "type" | "paste" | "import" | "assistant" | "other" | "none";
/** The ways that are counted, in the order of the legend. */
export const COUNTED: readonly Exclude<Way, "type" | "none">[] = ["paste", "assistant", "import", "other"];

const WAY: Record<MarkKind, Way> = {
  typed: "type", pasted_known: "paste", pasted_unknown: "paste", imported_file: "import",
  assistant_inserted: "assistant", assistant_match: "assistant", unknown_input: "other",
};

export type Piece = { readonly way: Way; readonly size: number };
export type Paragraph = { readonly id: string; readonly size: number; readonly pieces: readonly Piece[] };
export type Chapter = {
  /** Null for the text before the first heading. */
  readonly title: string | null;
  readonly paragraphs: readonly Paragraph[];
  readonly words: number;
  readonly size: number;
};

const words = (text: string): number => text.match(/\S+/gu)?.length ?? 0;

/** The level the chapters stand on: the highest one with more than one heading, so a lone title of the work is no chapter. */
function chapterLevel(text: MarkedText): number {
  const levels = text.blocks.filter((b) => b.heading).map((b) => b.level ?? 1).sort((a, b) => a - b);
  return levels.find((level, i) => levels[i + 1] === level) ?? levels[0] ?? 1;
}

export function chaptersOf(text: MarkedText): readonly Chapter[] {
  const level = chapterLevel(text);
  const out: { title: string | null; paragraphs: Paragraph[]; words: number; size: number }[] = [];
  for (const block of text.blocks) {
    const whole = block.runs.map((run) => run.text).join("");
    if (block.heading) {
      if ((block.level ?? 1) <= level && whole.trim() !== "") out.push({ title: whole.trim(), paragraphs: [], words: 0, size: 0 });
      continue;
    }
    if (whole.trim() === "") continue;
    if (out.length === 0) out.push({ title: null, paragraphs: [], words: 0, size: 0 });
    const pieces: Piece[] = [];
    for (const run of block.runs) {
      const way = run.kind === null ? "none" : WAY[run.kind], size = Array.from(run.text).length, last = pieces.at(-1);
      if (size === 0) continue;
      if (last?.way === way) pieces[pieces.length - 1] = { way, size: last.size + size };
      else pieces.push({ way, size });
    }
    const chapter = out.at(-1)!, size = pieces.reduce((n, p) => n + p.size, 0);
    chapter.paragraphs.push({ id: block.id, size, pieces });
    chapter.words += words(whole);
    chapter.size += size;
  }
  return out.filter((c) => c.paragraphs.length > 0);
}

/** In how many paragraphs text came in each counted way. */
export function paragraphsBy(chapters: readonly Chapter[]): ReadonlyMap<Way, number> {
  const count = new Map<Way, number>();
  for (const paragraph of chapters.flatMap((c) => c.paragraphs)) {
    for (const way of new Set(paragraph.pieces.map((p) => p.way))) if (way !== "type") count.set(way, (count.get(way) ?? 0) + 1);
  }
  return count;
}

/** The chapters one sheet of paper has room for: the longest ones, whatever they hold, so the choice says nothing of the writing. */
export function printed(chapters: readonly Chapter[], room = 9): ReadonlySet<Chapter> {
  return new Set(chapters.length <= room + 1 ? chapters : [...chapters].sort((a, b) => b.size - a.size).slice(0, room));
}
