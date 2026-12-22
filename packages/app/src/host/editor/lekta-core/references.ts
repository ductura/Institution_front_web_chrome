// STU-PROVJERA-PLUS-WEB: citations against the list of sources. Two readings, one per kind of citation:
// - a citation atom against the work's own list (doc.attrs.sources): the editor's data, so Ductura checks it;
// - a citation typed as text against a list of sources typed as text: an academic rule, so Lekta checks it
//   (./lekta-citations.mjs) and Ductura only carries its findings over, without a rule of its own.
// Informative like every core check (D-222): nothing here blocks a submission.
import { provjeriCitate, type ProvjeraCitataVrsta } from "./lekta-citations.mjs";
import type { CoreDoc, CoreFinding } from "./types";

/** Lekta's findings the core shows, under the core's own ids. The page-number rule is outside this step. */
const FROM_LEKTA: Partial<Record<ProvjeraCitataVrsta, string>> = { "navod-bez-zapisa": "cite-unlisted", "zapis-bez-navoda": "entry-uncited" };

/** Lekta's findings, and whether it found a typed list of sources at all (without one it checks nothing). */
function typedCitations(doc: CoreDoc): { findings: CoreFinding[]; listed: boolean } {
  const blocks = doc.blocks.map((b) => ({ index: b.index, text: b.text, headingLevel: b.level ?? null }));
  const result = provjeriCitate(blocks);
  const out: CoreFinding[] = [];
  for (const n of result?.nalazi ?? []) {
    const id = FROM_LEKTA[n.vrsta];
    if (id) out.push({ area: "references", id, status: id === "cite-unlisted" ? "deviation" : "info", values: { text: n.tekst }, block: n.odlomak });
  }
  return { findings: out, listed: result?.imaLiteraturu ?? false };
}

export function checkReferences(doc: CoreDoc): CoreFinding[] {
  const sources = doc.sources ?? [];
  const citations = doc.citations ?? [];
  const known = new Set(sources.map((s) => s.id));
  const out: CoreFinding[] = [];

  const unknown = new Map<string, { n: number; block: number }>();
  for (const c of citations) {
    if (known.has(c.sourceId)) continue;
    const own = unknown.get(c.sourceId);
    unknown.set(c.sourceId, { n: (own?.n ?? 0) + 1, block: own?.block ?? c.block });
  }
  for (const { n, block } of unknown.values()) out.push({ area: "references", id: "cite-unknown", status: "deviation", values: { n }, block });

  const cited = new Set(citations.map((c) => c.sourceId));
  for (const s of sources) if (!cited.has(s.id)) out.push({ area: "references", id: "source-uncited", status: "info", values: { label: s.label } });

  const typed = typedCitations(doc);
  out.push(...typed.findings);

  if (out.length > 0) return out;
  if (citations.length === 0 && sources.length === 0 && typed.listed) return [{ area: "references", id: "references-typed-ok", status: "ok", values: {} }];
  if (citations.length === 0 && sources.length === 0) return [{ area: "references", id: "references-none", status: "info", values: {} }];
  return [{ area: "references", id: "references-ok", status: "ok", values: { cited: citations.length, sources: sources.length } }];
}
