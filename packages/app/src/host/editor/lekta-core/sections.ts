// Required parts. Lekta: analyzeRequiredSectionsStructure (src/analysis/required-sections-structure.ts), with the
// editor's headings in place of the OOXML paragraphs. Two or more matching headings is a doubt, never "missing".
import type { CoreDoc, CoreFinding } from "./types";
import { matchesAlias, normalize } from "./text";

/** Lekta's BUILTIN labels and aliases, one row per kind of part. */
const BUILTIN: readonly (readonly string[])[] = [
  ["sažetak", "sazetak", "summary"],
  ["abstract"],
  ["ključne riječi", "kljucne rijeci", "ključne rijeci"],
  ["keywords", "key words"],
  ["izjava o izvornosti", "izjava o akademskoj čestitosti", "akademska čestitost"],
  ["popis kratica", "list of abbreviations", "abbreviations"],
  ["popis slika", "list of figures", "figures"],
  ["popis tablica", "list of tables", "tables"],
  ["prilozi", "prilog", "appendices", "appendix", "dodatak", "dodaci", "privitak"],
  // Not a Lekta kind, but the list of sources is a required part of nearly every profile.
  ["literatura", "popis literature", "bibliografija", "izvori", "popis izvora", "reference", "references"],
];

/** The aliases a required part answers to: its built-in row when the label is one of them, else the label itself. */
export function aliasesOf(label: string): string[] {
  const own = normalize(label);
  const row = BUILTIN.find((aliases) => aliases.some((a) => normalize(a) === own));
  return (row ? row : [label]).map(normalize);
}

export function checkSections(doc: CoreDoc, required: readonly string[]): CoreFinding[] {
  if (required.length === 0) return [{ area: "sections", id: "sections-none", status: "none", values: {} }];
  const headings = doc.blocks.filter((b) => b.kind === "heading");
  const out: CoreFinding[] = [];
  const missing: string[] = [];
  for (const label of required) {
    const aliases = aliasesOf(label);
    const found = headings.filter((h) => matchesAlias(h.text, aliases));
    if (found.length === 1) continue;
    if (found.length > 1) out.push({ area: "sections", id: "section-doubt", status: "info", values: { name: label, n: found.length }, block: found[1]?.index });
    else missing.push(label);
  }
  if (missing.length > 0) out.unshift({ area: "sections", id: "sections-missing", status: "deviation", values: { names: missing.join(", "), n: missing.length } });
  if (out.length === 0) out.push({ area: "sections", id: "sections-ok", status: "ok", values: { n: required.length } });
  return out;
}
