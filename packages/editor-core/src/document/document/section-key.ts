/**
 * The section key of a heading's text (ED-OGL-2). Pure, no DOM. It follows the sample work's
 * `sectionKey` (ogledni-rad/model.js): the text is folded (no diacritics, lower case, hyphens as
 * spaces), a leading number is dropped and the heading is named by its kind.
 */

const fold = (text: string): string =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

export function sectionKeyOf(text: string): string {
  const x = fold(text)
    .replace(/^\s*\d+(\.\d+)*\.?\s*/, "")
    .replaceAll("-", " ");
  if (/^(popis )?(literatur|izvori i lit|bibliograf|references)/.test(x)) return "refs";
  if (/izjav|originality/.test(x)) return "declaration";
  if (/^(sadrzaj|table of contents)/.test(x)) return "toc";
  if (/naslovn/.test(x)) return "cover";
  if (/^(sazetak|sazetci)/.test(x)) return "abstract";
  if (/^(kljucne rijeci)/.test(x)) return "keywords";
  if (/^(zakljuc|conclusion)/.test(x)) return "end";
  if (/^(metod|materijal|ispitanici i metod|izvori podataka i met)/.test(x)) return "methods";
  if (/^(rezultati|nalazi)/.test(x)) return "results";
  if (/^teorijski/.test(x)) return "theory";
  if (/^(summary|keywords|popis ilustracija|popis tablica|popis slika|zadatak |zahval|zivotopis|prilozi|dodaci)/.test(x)) {
    return `extra-${x}`;
  }
  return x;
}

const UNNUMBERED_KEYS = new Set(["declaration", "toc", "cover", "abstract", "keywords", "refs"]);

/** Front and back matter that a chapter number skips: the sample's rule (workspace.js numbering). */
export function isUnnumberedSection(text: string): boolean {
  const key = sectionKeyOf(text);
  return UNNUMBERED_KEYS.has(key) || key.startsWith("extra-");
}
