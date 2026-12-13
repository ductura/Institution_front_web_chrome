// WEB-LEKTA-JEZGRA: "Provjera prema pravilima fakulteta". Runs Lekta's structure analysis (headings and numbering,
// required parts, scope, contents, tables and figures, consistency) over the editor's document and gives one list of
// items the panel shows. Informative only (D-222): nothing here blocks, changes the text or leaves the browser.
import {
  analyzeConsistencyStructure, analyzeElementStructure, analyzeRequiredSectionsStructure, buildHeadingNumberingPlan,
  countText, detectHeadingStructure, parseDocumentXml,
} from "../../../../../lekta/ductura/jezgra.mjs";
import { lektaInputOf, type EditorDocument, type LektaInput } from "./adapter";

/** What the faculty asks for, as far as the server gives it (a subset of the format rules; `null`: not set). */
export type CoreRules = {
  readonly wordMin: number | null;
  readonly wordMax: number | null;
  readonly requiredSections: readonly string[];
};

export type CoreItemId = "headings" | "numbering" | "sections" | "scope" | "contents" | "elements" | "consistency";
/** `ok`: as asked; `deviation`: differs; `none`: nothing to check against; `note`: shown for information only. */
export type CoreStatus = "ok" | "deviation" | "none" | "note";
export type CoreItem = { readonly id: CoreItemId; readonly status: CoreStatus; readonly values: Readonly<Record<string, string | number>> };
export type CoreReport = { readonly items: readonly CoreItem[]; readonly deviations: number };

/** The numbering the work page keeps when the faculty names none: decimal, three levels, no trailing dot. */
const NUMBERING = { maxLevel: 3, format: "decimal", trailingDot: false } as const;
/** The heading that starts the list of sources; scope and parts leave it out of the body. */
const LITERATURE = /^(?:\d+(?:\.\d+)*\.?\s*)?(?:literatura|popis literature|bibliografija|izvori|popis izvora|reference|references)\s*$/iu;

/** Lekta's terms for the language of a chapter name (consistency-structure.ts, HEADING_TERMS). */
const HEADING_HR = ["uvod", "zakljucak", "metodologija", "rezultati", "rasprava", "literatura", "sazetak"];
const HEADING_EN = ["introduction", "conclusion", "methodology", "results", "discussion", "references", "abstract"];

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLocaleLowerCase("hr-HR");
const bare = (text: string) => fold(text.replace(/^\s*(?:\d+(?:\.\d+)*\.?|[IVXLCDM]+[.)])\s+/u, ""));

export function checkAgainstRules(document: EditorDocument, rules: CoreRules | null, input: LektaInput = lektaInputOf(document)): CoreReport {
  const { paragraphs, documentXml } = input;
  const structure = detectHeadingStructure(paragraphs.map((p) => ({ ...p })));
  const plan = buildHeadingNumberingPlan(structure, NUMBERING);
  const doc = parseDocumentXml(documentXml);
  const elements = analyzeElementStructure(doc, paragraphs.map((p) => ({ index: p.index, text: p.text })));
  const headings = paragraphs.filter((p) => p.headingLevel !== null);
  const items: CoreItem[] = [];

  // Headings: a level skipped, a heading without a parent, or a line that reads as a heading but has no heading style.
  const unmarked = structure.candidates.filter((c) => !c.existingHeading && c.confidence !== "low").length;
  const levels = structure.warnings.length;
  items.push(headings.length === 0 && unmarked === 0
    ? { id: "headings", status: "none", values: {} }
    : levels + unmarked > 0 ? { id: "headings", status: "deviation", values: { n: headings.length, levels, unmarked } }
    : { id: "headings", status: "ok", values: { n: headings.length } });

  // Numbering: numbers typed by hand in some headings and not in others.
  const manual = plan?.summary.removeManualPrefixes ?? 0;
  const numbered = plan?.mappings.filter((m) => m.numbered && m.existingHeading).length ?? 0;
  const bare0 = numbered - manual;
  items.push(headings.length === 0 ? { id: "numbering", status: "none", values: {} }
    : manual > 0 && bare0 > 0 ? { id: "numbering", status: "deviation", values: { manual, bare: bare0 } }
    : { id: "numbering", status: "ok", values: { n: numbered } });

  // Required parts: Lekta's own kinds (Sažetak, Popis slika, ...) through its analysis, any other name by its heading.
  const asked = rules?.requiredSections ?? [];
  if (asked.length === 0) items.push({ id: "sections", status: "none", values: {} });
  else {
    const known = analyzeRequiredSectionsStructure({ documentXml, paragraphs: paragraphs.map((p) => ({ ...p })), profileRequiredSections: asked.map((label) => ({ label })), elementStructure: elements });
    const knownMissing = new Set(known.candidates.filter((c) => !c.present).map((c) => fold(c.label)));
    const knownKinds = new Set(known.candidates.map((c) => fold(c.label)));
    const titles = new Set(headings.map((h) => bare(h.text)));
    if (headings.some((h) => LITERATURE.test(h.text.trim()))) titles.add("literatura");
    const missing = asked.filter((label) => {
      const key = fold(label);
      if (knownKinds.has(key)) return knownMissing.has(key);
      return !titles.has(LITERATURE.test(label.trim()) ? "literatura" : bare(label));
    });
    items.push(missing.length > 0 ? { id: "sections", status: "deviation", values: { names: missing.join(", ") } } : { id: "sections", status: "ok", values: {} });
  }

  // Scope: the body words, without headings, captions and the list of sources, against the range.
  let inSources = false;
  const body: string[] = [];
  for (const p of paragraphs) {
    if (p.headingLevel !== null) { inSources = LITERATURE.test(p.text.trim()); continue; }
    if (!inSources && p.text.trim() !== "") body.push(p.text);
  }
  const words = countText(body.join("\n\n")).words;
  const { wordMin, wordMax } = rules ?? { wordMin: null, wordMax: null };
  items.push(wordMin === null && wordMax === null ? { id: "scope", status: "note", values: { n: words } }
    : wordMin !== null && words < wordMin ? { id: "scope", status: "deviation", values: { n: words, min: wordMin } }
    : wordMax !== null && words > wordMax ? { id: "scope", status: "deviation", values: { n: words, max: wordMax } }
    : { id: "scope", status: "ok", values: { n: words } });

  // Contents: the editor builds it at export from the headings, so only how many entries it will have is said.
  const expected = plan?.tocComparison.expectedHeadingCount ?? headings.length;
  items.push({ id: "contents", status: "note", values: { n: expected } });

  // Tables and figures: each needs a caption "Tablica 1." / "Slika 1."; a reference in the text to one that is absent.
  const total = elements.summary.total;
  items.push(total === 0 ? { id: "elements", status: "none", values: {} }
    : elements.summary.missingCaption > 0 ? { id: "elements", status: "deviation", values: { n: total, missing: elements.summary.missingCaption } }
    : { id: "elements", status: "ok", values: { n: total } });

  // Consistency: the same thing written two ways (a term, a label, an abbreviation).
  const consistency = analyzeConsistencyStructure({ documentXml, paragraphs: paragraphs.map((p) => ({ ...p })), elementStructure: elements });
  // Lekta puts every chapter name it knows into one group, so two different headings (Uvod, Literatura) look like
  // variants of one thing. Only a group that holds both a Croatian and an English chapter name is a real mix.
  const mixed = (variants: readonly { text: string }[]) =>
    variants.some((v) => HEADING_HR.some((term) => fold(v.text).includes(term))) && variants.some((v) => HEADING_EN.some((term) => fold(v.text).includes(term)));
  const groups = consistency.groups.filter((group) => group.zone !== "heading-language" || mixed(group.variants));
  items.push(groups.length > 0 ? { id: "consistency", status: "deviation", values: { n: groups.length, example: groups[0]?.label ?? "" } } : { id: "consistency", status: "ok", values: {} });

  return { items, deviations: items.filter((item) => item.status === "deviation").length };
}
