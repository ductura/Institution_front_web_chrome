// LM-D11-WEB (D11 pravni radovi): footnotes of the work against Lekta's legal citation engine. The rules are
// Lekta's (./lekta-legal.mjs); this file only hands over the footnotes, the typed list of sources and the text, and
// carries the findings over under the core's ids. Informative like every core check (D-222); nothing blocks.
// A work without footnotes gets no legal findings at all (it is not a legal paper, or has not started yet).
import { buildLegalCitationEngine } from "./lekta-legal.mjs";
import type { CoreDoc, CoreFinding } from "./types";

const LIST_HEADING = /^(?:popis\s+)?(?:literatur[aei]|bibliografij[aei]|izvori)\b/i;

/** The typed list of sources: the blocks under a "Literatura" heading, up to the next heading of the same or a higher level. */
export function typedSourceEntries(doc: CoreDoc): { p: number; text: string }[] {
  const start = doc.blocks.findIndex((b) => b.kind === "heading" && LIST_HEADING.test(b.text.trim()));
  const head = doc.blocks[start];
  if (!head) return [];
  const out: { p: number; text: string }[] = [];
  for (const b of doc.blocks.slice(start + 1)) {
    if (b.kind === "heading" && (b.level ?? 1) <= (head.level ?? 1)) break;
    if (b.kind === "paragraph" && b.text.trim() !== "") out.push({ p: b.index, text: b.text });
  }
  return out;
}

export function checkLegal(doc: CoreDoc): CoreFinding[] {
  const footnotes = (doc.footnotes ?? []).filter((f) => f.text.trim() !== "");
  if (footnotes.length === 0) return [];
  const result = buildLegalCitationEngine(footnotes, typedSourceEntries(doc), doc.blocks.map((b) => ({ text: b.text })));
  const out: CoreFinding[] = [];
  for (const p of result.problems) out.push({ area: "legal", id: `legal-${p.kind}`, status: p.kind === "completeness" ? "info" : "deviation", values: { note: p.note, message: p.message } });
  for (const m of result.bibliographyMissing) out.push({ area: "legal", id: "legal-bibliography-missing", status: "info", values: { note: m.note, source: m.author || m.title } });
  for (const u of result.bibliographyUncited) out.push({ area: "legal", id: "legal-bibliography-uncited", status: "info", values: { text: u.text.slice(0, 80) }, block: u.paragraph });
  return out.length > 0 ? out : [{ area: "legal", id: "legal-ok", status: "ok", values: { n: result.summary.footnotes } }];
}
