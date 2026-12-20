// STE-KOD-1: the pure rules of searching the student's materials by a code: which materials hold passages marked with
// the code, and in what order. The order is the materials' own (as the list gives them), then the passage's place in the
// text; never by a count (V18-8). A material with no passage of the code is not a hit.
import type { Segment } from "../qual-coding/read";

export type MaterialSegments = { readonly materialId: string; readonly title: string; readonly segments: readonly Segment[] };
export type Hit = { readonly materialId: string; readonly title: string; readonly segments: readonly Segment[] };

const byPlace = (a: Segment, b: Segment) => a.paragraph - b.paragraph || a.start - b.start || a.end - b.end;

/** The same lower-casing the codebook uses for names, so "motivacija" finds "Motivacija". */
const fold = (s: string) => s.normalize("NFC").toLocaleLowerCase("hr");

/**
 * The materials with passages of `codeId`, in the order given. `text` (optional) narrows the passages to those whose
 * quote or memo contains it; blank text means no narrowing. An empty `codeId` finds nothing (never "every passage").
 */
export function searchByCode(materials: readonly MaterialSegments[], codeId: string, text = ""): readonly Hit[] {
  if (codeId === "") return [];
  const needle = fold(text).trim();
  const hits: Hit[] = [];
  for (const m of materials) {
    const segments = m.segments
      .filter((s) => s.codeId === codeId && (needle === "" || fold(s.quote).includes(needle) || fold(s.memo ?? "").includes(needle)))
      .sort(byPlace);
    if (segments.length > 0) hits.push({ materialId: m.materialId, title: m.title, segments });
  }
  return hits;
}

/** Total number of passages in the hits, for the plural line of the page. */
export const passageCount = (hits: readonly Hit[]): number => hits.reduce((n, h) => n + h.segments.length, 0);
