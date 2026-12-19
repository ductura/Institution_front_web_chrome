// STU-PROVJERA-PLUS-WEB: citations against the list of sources, and links without an address. A citation that points at
// a source no longer in the list and a citation typed as text are deviations; a source the text never cites is a note.
// Informative like every core check (D-222): nothing here blocks a submission.
import { LITERATURE, PLAIN_CITE } from "./text";
import type { CoreDoc, CoreFinding } from "./types";

/** An address that leads nowhere: empty, a bare "#", or a scheme with nothing after it ("https://"). */
export const isEmptyHref = (href: string): boolean => {
  const h = href.trim();
  return h === "" || h === "#" || /^[a-z][a-z0-9+.-]*:\/*$/iu.test(h);
};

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

  let plain = 0;
  let inLiterature = false;
  for (const b of doc.blocks) {
    // A list of sources typed into the text is not body text (the same rule as the scope).
    if (b.kind === "heading") { inLiterature = LITERATURE.test(b.text.trim()); continue; }
    if (inLiterature) continue;
    for (const m of b.text.matchAll(PLAIN_CITE)) {
      plain += 1;
      out.push({ area: "references", id: "cite-plain", status: "deviation", values: { text: m[0] }, block: b.index });
    }
  }

  const cited = new Set(citations.map((c) => c.sourceId));
  for (const s of sources) if (!cited.has(s.id)) out.push({ area: "references", id: "source-uncited", status: "info", values: { label: s.label } });

  for (const l of doc.links ?? []) {
    if (isEmptyHref(l.href)) out.push({ area: "references", id: "link-empty", status: "deviation", values: { text: l.text }, block: l.block });
  }

  if (out.length > 0) return out;
  if (citations.length === 0 && sources.length === 0 && plain === 0) return [{ area: "references", id: "references-none", status: "info", values: {} }];
  return [{ area: "references", id: "references-ok", status: "ok", values: { cited: citations.length, sources: sources.length } }];
}
