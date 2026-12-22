// ED-PARITET-STUDENT: a faculty rule's value in words, for "Zahtjevi rada". The package gives numbers, lists and
// objects by check; the student reads "2,5 cm" and "od 30 do 50 stranica", never the stored form. Pure.
import { rulesHr as t } from "./messages.hr";

const v = t.values;

/** Checks a package may name; the longest match wins, since "page-number-start-at-intro" also begins "page". */
const CHECKS = [
  "font", "font-size", "line-spacing", "margins", "justify", "paper-size", "page-numbers", "page-number-start-at-intro",
  "page-number-title-suppression", "toc", "citation-style", "required-sections", "required-section-rules", "required-abstracts",
  "page-count", "word-count", "lines-per-page", "reference-count", "footnote-size", "footnote-spacing", "footnote-font",
  "footnote-justify", "bibliography-rules", "citation-sync-rules", "section-surgery-rules", "heading-rules",
  "legal-footnote-repair-rules", "element-caption-rules", "table-figure-rescue-rules",
] as const;
export type CheckId = (typeof CHECKS)[number];

/** The check behind a rule id ("fakultet--margins", "margins-2"), or null for one this window does not know. */
export function checkIdOf(ruleId: string): CheckId | null {
  const last = ruleId.split("--").at(-1) ?? "";
  let best: CheckId | null = null;
  for (const id of CHECKS) if ((last === id || last.startsWith(`${id}-`)) && id.length > (best?.length ?? 0)) best = id;
  return best;
}

type Bag = Readonly<Record<string, unknown>>;
type Forms = readonly [one: string, few: string, many: string];

const isBag = (value: unknown): value is Bag => typeof value === "object" && value !== null && !Array.isArray(value);
const bagOf = (value: unknown): Bag => (isBag(value) ? value : {});
const numberOf = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const decimal = (n: number) => String(n).replace(".", ",");
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Croatian plural: 1 stranica, 2 stranice, 5 stranica, 11 stranica, 21 stranica. */
function counted(n: number, forms: Forms): string {
  const ten = n % 10, hundred = n % 100;
  if (!Number.isInteger(n)) return forms[1];
  if (ten === 1 && hundred !== 11) return forms[0];
  return ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? forms[1] : forms[2];
}

function rangeText(value: unknown, forms: Forms): string | null {
  const exact = numberOf(value);
  if (exact !== null) return `${v.atLeast} ${decimal(exact)} ${counted(exact, forms)}`;
  if (!isBag(value)) return null;
  const cards = numberOf(value.kartice), signs = numberOf(value.znakovaPoKartici);
  if (cards !== null) return `${cards} ${counted(cards, v.cards)}${signs === null ? "" : `, ${signs} ${v.signsPerCard}`}`;
  const unit = value.unit === "kartica" ? v.cards : forms;
  // A lower bound of 0 is no lower bound.
  const min = numberOf(value.min) || null, max = numberOf(value.max), target = numberOf(value.target);
  if (min !== null && max !== null) return min === max ? `${decimal(min)} ${counted(min, unit)}` : `Od ${decimal(min)} do ${decimal(max)} ${counted(max, unit)}`;
  if (min !== null) return `${v.atLeast} ${decimal(min)} ${counted(min, unit)}`;
  if (max !== null) return `${v.atMost} ${decimal(max)} ${counted(max, unit)}`;
  return target === null ? null : `${v.about} ${decimal(target)} ${counted(target, unit)}`;
}

function sizeText(value: unknown): string | null {
  const one = numberOf(value);
  if (one !== null) return `${decimal(one)} pt`;
  if (Array.isArray(value)) {
    const sizes = value.map(numberOf);
    return sizes.length > 0 && sizes.every((n) => n !== null) ? `${sizes.map((n) => decimal(n)).join(" / ")} pt` : null;
  }
  const { min, max } = bagOf(value);
  const from = numberOf(min), to = numberOf(max);
  if (from !== null && to !== null) return `Od ${decimal(from)} do ${decimal(to)} pt`;
  return from !== null ? `${v.atLeast} ${decimal(from)} pt` : to !== null ? `${v.atMost} ${decimal(to)} pt` : null;
}

function marginText(value: unknown): string | null {
  const m = bagOf(value);
  const upperEdge = numberOf(m.top), right = numberOf(m.right), bottom = numberOf(m.bottom), left = numberOf(m.left);
  if (upperEdge === null || right === null || bottom === null || left === null) return null;
  const lead = m.minimum === true ? `${v.atLeast} ` : "";
  if (upperEdge === right && upperEdge === bottom) {
    return upperEdge === left ? `${lead}${decimal(upperEdge)} ${v.eachSide}` : upper(`${lead}${v.left} ${decimal(left)} cm, ${v.others} ${decimal(upperEdge)} cm`);
  }
  const sides = `${v.upper} ${decimal(upperEdge)}, ${v.right} ${decimal(right)}, ${v.bottom} ${decimal(bottom)}, ${v.left} ${decimal(left)} cm`;
  return upper(`${lead}${sides}`);
}

const words = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((x) => (typeof x === "string" ? x : typeof x === "number" ? decimal(x) : typeof bagOf(x).label === "string" ? String(bagOf(x).label) : "")).filter(Boolean) : [];

function headingText(value: unknown): string | null {
  const levels = Object.entries(bagOf(bagOf(value).levels)).map(([level, raw]) => {
    const h = bagOf(raw), size = numberOf(h.size);
    const parts = [size === null ? "" : `${decimal(size)} pt`, h.bold === true ? v.bold : "", h.italic === true ? v.italic : "", h.uppercase === true ? v.uppercase : ""].filter(Boolean);
    return parts.length > 0 ? `${level}. ${v.level}: ${parts.join(", ")}` : "";
  }).filter(Boolean);
  if (levels.length > 0) return levels.join("; ");
  const size = numberOf(bagOf(value).size);
  return size === null ? null : `${decimal(size)} pt`;
}

function captionText(value: unknown): string | null {
  const { captionPosition, sourceRequired } = bagOf(value);
  const at = (what: string, place: unknown) => (place === "above" ? `${v.above} ${what}` : place === "below" ? `${v.below} ${what}` : "");
  const parts = [at(v.table, bagOf(captionPosition).table), at(v.figure, bagOf(captionPosition).figure), sourceRequired === true ? v.sourceRequired : ""].filter(Boolean);
  return parts.length > 0 ? upper(parts.join(", ")) : null;
}

function numberingText(value: unknown): string | null {
  const front = bagOf(bagOf(value).frontMatter), main = bagOf(bagOf(value).mainMatter);
  const start = numberOf(main.startAt);
  const parts = [front.removePageNumberFromTitlePage === true ? v.titlePlain : "", start === null ? "" : `${v.mainFrom} ${start}`].filter(Boolean);
  return parts.length > 0 ? upper(parts.join(", ")) : null;
}

function orderText(value: unknown): string | null {
  const labels = bagOf(bagOf(value).labels);
  const order = Array.isArray(bagOf(value).order) ? (bagOf(value).order as unknown[]) : Object.keys(labels);
  const names = order.map((key) => (typeof key === "string" && typeof labels[key] === "string" ? String(labels[key]) : "")).filter(Boolean);
  return names.length > 0 ? names.join(", ") : null;
}

/** Name of a citation style; an id this app does not know stays as given. */
export const styleText = (id: string): string => {
  const names: Readonly<Record<string, string>> = { ...t.styles, ...v.styles };
  return names[id] ?? id;
};

function byCheck(check: CheckId, value: unknown): string | null {
  switch (check) {
    case "font": case "footnote-font": return words(value).join(" / ") || null;
    case "font-size": case "footnote-size": return sizeText(value);
    case "margins": return marginText(value);
    case "justify": case "footnote-justify": return value === true ? v.justified : null;
    case "paper-size": return value === true ? "A4" : null;
    case "page-count": return rangeText(value, v.pages);
    case "word-count": return rangeText(value, v.words);
    case "lines-per-page": return rangeText(value, v.lines);
    case "reference-count": return rangeText(value, v.references);
    case "citation-style": return typeof value === "string" ? styleText(value) : words(value).map(styleText).join(" / ") || null;
    case "heading-rules": return headingText(value);
    case "element-caption-rules": return captionText(value);
    case "table-figure-rescue-rules": return [bagOf(bagOf(value).table).align, bagOf(bagOf(value).figure).align].every((a) => a === "center") ? v.centered : null;
    case "bibliography-rules": return bagOf(value).sort === "alphabetical" ? v.alphabetical : null;
    case "citation-sync-rules": return bagOf(value).mode === "author-year" ? (bagOf(value).requirePageForDirectQuotes === true ? v.authorYearPage : v.authorYear) : null;
    case "section-surgery-rules": return numberingText(value);
    case "required-section-rules": return orderText(value);
    case "legal-footnote-repair-rules": return bagOf(value).mode === "legal-notes" ? v.legalNotes : null;
    default: return null;
  }
}

/** A rule's value as plain text; "" when there is none. A form this window does not know points to the document. */
export function valueText(value: unknown, ruleId = ""): string {
  if (value === null || value === undefined) return "";
  const check = checkIdOf(ruleId);
  const known = check ? byCheck(check, value) : null;
  if (known !== null) return known;
  if (typeof value === "string") return value;
  if (typeof value === "number") return decimal(value);
  if (typeof value === "boolean") return value ? v.yes : v.no;
  const listed = words(value);
  if (listed.length > 0) return listed.join(", ");
  if (bagOf(value).required === true) return v.required;
  return v.seeDocument;
}
