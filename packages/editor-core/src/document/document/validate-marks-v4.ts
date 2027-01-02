/**
 * The marks of document v4 (docs/contracts/document-schema-v4.md §3): a mark
 * without attributes is a string, one with attributes an object with a closed
 * set of keys. Each type appears once, in `MARK_V4_ORDER`, and `sup` never
 * with `sub`. Nothing is repaired; a valid mark is copied with sorted keys.
 */

import { isPlainObject } from "../json";
import {
  MARK_V4_ORDER,
  MARK_V5_ORDER,
  MAX_INDEX_TERM_CODE_POINTS,
  MAX_LINK_HREF_LENGTH,
  isDocumentColor,
  isUnderlineStyle,
  MAX_LETTER_SPACING,
  MIN_LETTER_SPACING,
  isSourceId,
  markV4Type,
  type MarkV4,
} from "./schema";
import { allowedCodePointLength } from "./forbidden";
import { checkUnknownFields } from "./validate-sources";
import type { ValidationError } from "./validate";

type Raw = Record<string, unknown>;

export const STRING_MARKS = new Set(["bold", "italic", "underline", "sup", "sub", "imported"]);
/** The string marks of document v5: v4, `strike` and `smallCaps`. */
export const STRING_MARKS_V5 = new Set([...STRING_MARKS, "strike", "smallCaps"]);
/** Each mark with attributes: its required and optional attributes (§3). */
export const OBJECT_MARKS: ReadonlyMap<string, { required: string[]; optional: string[] }> = new Map([
  ["textColor", { required: ["color"], optional: [] }],
  ["underlineStyle", { required: ["style"], optional: ["color"] }],
  ["highlight", { required: ["color"], optional: [] }],
  ["lang", { required: ["lang"], optional: [] }],
  ["link", { required: ["href"], optional: [] }],
  ["paste", { required: ["pasteId"], optional: ["sourceId"] }],
  ["indexTerm", { required: [], optional: ["term", "sub", "see", "seeAlso"] }],
  ["letterSpacing", { required: ["twips"], optional: [] }],
]);
/** The marks with attributes that only document v5 takes. */
export const V5_OBJECT_MARKS: ReadonlySet<string> = new Set(["textColor", "underlineStyle", "letterSpacing", "indexTerm"]);
const COLOR = /^#[0-9a-f]{6}$/;
const LANG = /^[a-z]{2,3}$/;
const HREF = /^(?:https?:\/\/|mailto:)[\x21-\x7e]+$/;

/**
 * One line of an index entry: not blank, at most 200 code points, none of the
 * forbidden code points (surrogates included), and also no line or paragraph
 * separator and no U+FFFE or U+FFFF.
 */
const isIndexText = (value: unknown) => {
  if (typeof value !== "string" || value.trim() === "" || /[\u2028\u2029\ufffe\uffff]/.test(value)) return false;
  const length = allowedCodePointLength(value);
  return length !== null && length <= MAX_INDEX_TERM_CODE_POINTS;
};

export const ATTRIBUTE_RULES: Readonly<Record<string, (value: unknown) => boolean>> = {
  color: (value) => typeof value === "string" && COLOR.test(value),
  style: isUnderlineStyle,
  lang: (value) => typeof value === "string" && LANG.test(value),
  href: (value) =>
    typeof value === "string" && value.length <= MAX_LINK_HREF_LENGTH && HREF.test(value),
  pasteId: isSourceId,
  sourceId: isSourceId,
  term: isIndexText,
  sub: isIndexText,
  see: isIndexText,
  seeAlso: isIndexText,
  twips: (value) => Number.isInteger(value) && value !== 0
    && (value as number) >= MIN_LETTER_SPACING && (value as number) <= MAX_LETTER_SPACING,
};

/** The rule of one attribute: the color of `textColor` and `underlineStyle` is a name, that of `highlight` a hex value. */
export const attributeRule = (type: string, name: string): ((value: unknown) => boolean) =>
  name === "color" && (type === "textColor" || type === "underlineStyle") ? isDocumentColor : ATTRIBUTE_RULES[name]!;

/**
 * §3: each type once, in `MARK_V4_ORDER`, and never `sup` with `sub`. With
 * `version` 5 the marks of v5 are taken too, in `MARK_V5_ORDER`.
 */
export function validateMarksV4(
  rawMarks: unknown[],
  path: string,
  errors: ValidationError[],
  version: 4 | 5 = 4,
): MarkV4[] | null {
  const marks: MarkV4[] = [];
  const order: readonly string[] = version === 5 ? MARK_V5_ORDER : MARK_V4_ORDER;
  let ok = true;
  Array.from(rawMarks).forEach((raw, index) => {
    const markPath = `${path}[${index}]`;
    const mark = validateMark(raw, markPath, errors, version);
    if (!mark) {
      ok = false;
      return;
    }
    if (marks.some((seen) => markV4Type(seen) === markV4Type(mark))) {
      errors.push({ path: markPath, code: "MARKS_DUPLICATE" });
      ok = false;
      return;
    }
    marks.push(mark);
  });
  if (!ok) return null;
  const ranks = marks.map((mark) => order.indexOf(markV4Type(mark)));
  if (ranks.some((rank, i) => i > 0 && rank < ranks[i - 1]!)) {
    errors.push({ path, code: "MARKS_UNSORTED" });
    return null;
  }
  if ((marks.includes("sup") && marks.includes("sub"))
    || (marks.includes("underline") && marks.some((mark) => markV4Type(mark) === "underlineStyle"))) {
    errors.push({ path, code: "MARKS_EXCLUSIVE" });
    return null;
  }
  return marks;
}

function validateMark(
  raw: unknown,
  path: string,
  errors: ValidationError[],
  version: 4 | 5,
): MarkV4 | null {
  const stringMarks = version === 5 ? STRING_MARKS_V5 : STRING_MARKS;
  if (typeof raw === "string") {
    if (stringMarks.has(raw)) return raw as MarkV4;
    errors.push({ path, code: "MARK_INVALID" });
    return null;
  }
  const rule =
    isPlainObject(raw) && typeof raw.type === "string" && (version === 5 || !V5_OBJECT_MARKS.has(raw.type))
      ? OBJECT_MARKS.get(raw.type)
      : undefined;
  if (!isPlainObject(raw) || rule === undefined) {
    errors.push({ path, code: "MARK_INVALID" });
    return null;
  }
  const allowed = ["type", ...rule.required, ...rule.optional];
  checkUnknownFields(raw, new Set(allowed), path, errors);
  let ok = Object.keys(raw).every((key) => allowed.includes(key));
  // Keys in sorted order, so equal marks serialise equally (marksKey, JCS).
  const mark: Raw = {};
  for (const key of [...allowed].sort()) {
    if (key === "type") {
      mark.type = raw.type;
    } else if (Object.hasOwn(raw, key) || rule.required.includes(key)) {
      if (!attributeRule(raw.type as string, key)(raw[key])) {
        errors.push({ path: `${path}.${key}`, code: "MARK_ATTRIBUTE_INVALID" });
        ok = false;
      }
      mark[key] = raw[key];
    }
  }
  // A plain single line is `underline`; `single` here says something only with a color.
  if (ok && raw.type === "underlineStyle" && mark.style === "single" && mark.color === undefined) {
    errors.push({ path: `${path}.style`, code: "MARK_ATTRIBUTE_INVALID" });
    return null;
  }
  return ok ? (mark as MarkV4) : null;
}

/** Equal for two mark arrays exactly when the marks and their attributes are equal. */
export function marksV4Key(marks: readonly MarkV4[]): string {
  return JSON.stringify(marks);
}
