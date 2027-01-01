// ED-POB-23: Ductura's own advice on the key words, beside Lekta's checks. The customary range applies where the
// work is read in the editor; a faculty's own range stays with Lekta's analysis of the document. Only "info" and
// "ok": it never counts as a deviation and never holds a submission. The counting follows Lekta's `keywordLine`
// (scoring/evaluate/keywords.ts), which does not compile under the app's stricter settings.
import type { CoreDoc, CoreFinding } from "./types";

export const KEYWORDS_MIN = 3;
export const KEYWORDS_MAX = 5;

const LABELS = {
  hr: /^\s*(?:\d+(?:\.\d+)*\.?\s+)?ključne\s+riječi(?:\s*[:–—-]|\s*$)/iu,
  en: /^\s*(?:\d+(?:\.\d+)*\.?\s+)?key\s*words(?:\s*[:–—-]|\s*$)/iu,
} as const;

/** The first such line: the terms after the label, or in the next block when the label stands alone as a heading. */
function keywordLine(doc: CoreDoc, label: RegExp): { count: number; index: number } | null {
  for (const [i, block] of doc.blocks.entries()) {
    const match = label.exec(block.text);
    if (!match) continue;
    let { index } = block;
    let text = block.text.slice(match[0].length).trim();
    const next = doc.blocks[i + 1];
    if (!text && next && /[,;•]/.test(next.text)) ({ text, index } = next);
    const count = text.split(/[,;•]/).filter((term) => /\p{L}/u.test(term)).length;
    if (count > 0) return { count, index };
  }
  return null;
}

/** A work without a recognised line of key words gets nothing: whether it must have one is the faculty's rule. */
export function checkKeywords(doc: CoreDoc): CoreFinding[] {
  const found = (["hr", "en"] as const).flatMap((language) => {
    const line = keywordLine(doc, LABELS[language]);
    return line ? [{ language, ...line }] : [];
  });
  if (found.length === 0) return [];
  const out: CoreFinding[] = found
    .filter((l) => l.count < KEYWORDS_MIN || l.count > KEYWORDS_MAX)
    .map((l) => ({ area: "keywords", id: `keywords-count-${l.language}`, status: "info", values: { n: l.count, min: KEYWORDS_MIN, max: KEYWORDS_MAX }, block: l.index }));
  const [hr, en] = found;
  if (hr && en && hr.count !== en.count) out.push({ area: "keywords", id: "keywords-mismatch", status: "info", values: { hr: hr.count, en: en.count }, block: en.index });
  return out.length > 0 ? out : [{ area: "keywords", id: "keywords-ok", status: "ok", values: { min: KEYWORDS_MIN, max: KEYWORDS_MAX } }];
}
