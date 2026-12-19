// Consistency. Lekta: analyzeConsistencyStructure (src/analysis/consistency-structure.ts): the same thing written in
// more than one way. Four zones are read here: abbreviations ("EU" and "E.U."), names of institutions ("Hrvatski
// sabor" and "Hrvatski Sabor"), the label of an element ("Tablica" and "Tabela") and the language of the headings.
import type { CoreDoc, CoreFinding } from "./types";
import { normalize } from "./text";

const ORGANIZATION_SUFFIXES = new Set([
  "agencija", "banka", "centar", "drzava", "fakultet", "institut", "ministarstvo", "odjel", "sveuciliste", "unija", "ustanova", "zavod", "skola",
]);
const HEADING_TERMS = {
  hr: ["uvod", "zakljucak", "metodologija", "rezultati", "rasprava", "literatura", "sazetak"],
  en: ["introduction", "conclusion", "methodology", "results", "discussion", "references", "abstract"],
};
const ELEMENT_LABELS: readonly (readonly [string, string])[] = [["tablica", "tabela"], ["slika", "figure"], ["grafikon", "chart"]];

/** Lekta's `compact`: the form two spellings of the same thing share. */
const compact = (value: string) => value.normalize("NFKC").toLocaleLowerCase("hr").replace(/[„“”‚‘’«»"'`]/g, "").replace(/[.\-‐‑‒–—_]/g, "").replace(/\s+/g, " ").trim().replace(/[^\p{L}\p{N}]/gu, "");
const ACRONYM = /(?<![\p{L}\p{N}])(?:[A-ZČĆĐŠŽ]{2,}|[A-ZČĆĐŠŽ](?:\.[A-ZČĆĐŠŽ])+\.?)(?=$|[^\p{L}\p{N}])/gu;
const PHRASE = /\b[A-ZČĆĐŠŽ][\p{L}]+(?:\s+[A-ZČĆĐŠŽa-zčćđšž][\p{L}]+){1,4}\b/gu;

type Seen = { variants: Map<string, { count: number; block: number }>; zone: string };

export function checkConsistency(doc: CoreDoc): CoreFinding[] {
  const groups = new Map<string, Seen>();
  const add = (zone: string, key: string, text: string, block: number) => {
    const group = groups.get(`${zone}:${key}`) ?? { variants: new Map(), zone };
    const own = group.variants.get(text);
    group.variants.set(text, { count: (own?.count ?? 0) + 1, block: own?.block ?? block });
    groups.set(`${zone}:${key}`, group);
  };
  let hr = 0, en = 0, firstHr = -1, firstEn = -1;
  for (const b of doc.blocks) {
    if (b.kind === "heading") {
      const n = normalize(b.text);
      if (HEADING_TERMS.hr.some((t) => n.includes(t))) { hr += 1; if (firstHr < 0) firstHr = b.index; }
      else if (HEADING_TERMS.en.some((t) => n.includes(t))) { en += 1; if (firstEn < 0) firstEn = b.index; }
    }
    for (const m of b.text.matchAll(ACRONYM)) add("abbreviation", compact(m[0]), m[0], b.index);
    for (const m of b.text.matchAll(PHRASE)) {
      const words = normalize(m[0]).split(" ");
      if (words.some((w) => ORGANIZATION_SUFFIXES.has(w))) add("institution", compact(m[0]), m[0], b.index);
    }
    for (const [hrLabel, alt] of ELEMENT_LABELS) {
      for (const m of b.text.matchAll(new RegExp(`\\b(${hrLabel}|${alt})\\b`, "giu"))) {
        // Capitalised label of a caption or a reference; the variant is the label word itself.
        add("element-label", hrLabel, m[1] as string, b.index);
      }
    }
  }
  const out: CoreFinding[] = [];
  for (const group of groups.values()) {
    // Only spellings that differ after the case is folded away count for labels; "Tablica" and "tablica" are one word.
    const variants = group.zone === "element-label" ? mergeCase(group.variants) : group.variants;
    if (variants.size < 2) continue;
    const ordered = [...variants.entries()].sort((a, b) => b[1].count - a[1].count);
    out.push({ area: "consistency", id: `variants-${group.zone}`, status: "deviation", values: { variants: ordered.map(([t]) => t).join(" / "), n: ordered.length }, block: ordered[1]?.[1].block });
  }
  if (hr > 0 && en > 0) out.push({ area: "consistency", id: "heading-language", status: "deviation", values: { hr, en }, block: firstEn });
  if (out.length === 0) out.push({ area: "consistency", id: "consistency-ok", status: "ok", values: {} });
  return out;
}

function mergeCase(variants: Seen["variants"]): Seen["variants"] {
  const out: Seen["variants"] = new Map();
  for (const [text, info] of variants) {
    const key = text.toLocaleLowerCase("hr");
    const own = out.get(key);
    out.set(key, { count: (own?.count ?? 0) + info.count, block: own?.block ?? info.block });
  }
  return out;
}
