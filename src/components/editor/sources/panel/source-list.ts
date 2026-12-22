/**
 * The list of sources of the "Literatura" tab (WEB-7C, E§3.4): search, the
 * split into cited and not yet cited, and the summary of the literature.
 * Pure functions; the tag says where a source came from (course reading list
 * or mentor's recommendation) once the server gives that data.
 */

export type SourceTag = "mandatory" | "recommended";

export type ListedSource = {
  /** The source's id in the work, when the host lists the work's own sources (its proofs are drawn by it). */
  readonly id?: string;
  /** The entry as written into the bibliography; one source, one entry. */
  readonly entry: string;
  readonly cited: boolean;
  /** The title and "Autor (godina)" apart, when the host has them: the row then leads with the title, as in the sample. */
  readonly title?: string;
  readonly byline?: string;
  readonly tag?: SourceTag;
  /** Cited in the chapter under the cursor; only set while the list is scoped to the chapter. */
  readonly here?: boolean;
  /** How many times the source is cited in the work ("1×" in the prototype's row); none when not set. */
  readonly uses?: number;
};

export type LiteratureSummary = {
  total: number;
  cited: number;
  uncited: number;
  mandatory: number;
  recommended: number;
};

const norm = (text: string) => text.normalize("NFC").toLocaleLowerCase("hr").replace(/\s+/g, " ").trim();

/** Keeps the sources whose entry contains every word of the query; an empty query keeps all. */
export function filterSources<T extends ListedSource>(items: readonly T[], query: string): T[] {
  const words = norm(query).split(" ").filter(Boolean);
  if (words.length === 0) return [...items];
  return items.filter((item) => {
    const entry = norm(item.entry);
    return words.every((word) => entry.includes(word));
  });
}

export function splitByCitation<T extends ListedSource>(items: readonly T[]): { cited: T[]; uncited: T[] } {
  return { cited: items.filter((item) => item.cited), uncited: items.filter((item) => !item.cited) };
}

export function summarize(items: readonly ListedSource[]): LiteratureSummary {
  const cited = items.filter((item) => item.cited).length;
  return {
    total: items.length,
    cited,
    uncited: items.length - cited,
    mandatory: items.filter((item) => item.tag === "mandatory").length,
    recommended: items.filter((item) => item.tag === "recommended").length,
  };
}
