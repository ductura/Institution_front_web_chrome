// ED-POB-30: repeated author in a reference list. Source: The Chicago Manual of Style, 17th ed., chapter 15
// (author-date reference list): for successive entries by the same author(s) the names are replaced by a 3-em dash.
// The other style files here are not offered this. Display only: the sheet, submission and export are not changed.
import { toSource, type StyledEntry, type StyledLiterature } from "./styled-entries";

export const REPEATED_AUTHOR = "———";

type Doc = { attrs?: Record<string, unknown> } | null | undefined;

/** `entries` with the names of an immediately repeated author (or the same authors in the same order) dashed. */
export function dashRepeatedAuthors(doc: Doc, { entries, basic }: Pick<StyledLiterature, "entries" | "basic">): StyledEntry[] {
  const raws = Array.isArray(doc?.attrs?.sources) ? (doc.attrs.sources as Record<string, unknown>[]) : [];
  const sourceOf = new Map(entries.map((e) => {
    const raw = raws.find((r) => r?.id === e.sourceId);
    return [e.sourceId, raw ? toSource(raw) : null] as const;
  }));
  let previous = "";
  return entries.map((entry) => {
    const source = sourceOf.get(entry.sourceId);
    const names = source ? JSON.stringify(source.authors) : "";
    const repeated = !basic && names !== "" && names === previous;
    previous = names;
    const at = repeated ? entry.text.indexOf(` (${source!.year}`) : -1;
    return at > 0 ? { ...entry, text: REPEATED_AUTHOR + entry.text.slice(at) } : entry;
  });
}
