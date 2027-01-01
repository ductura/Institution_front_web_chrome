/**
 * The fields of lists and sections, document v5 (docs/contracts/document-schema-v5.md §2.19 to §2.22): a list
 * item's own marker and checkbox, the term or description of a paragraph and the `section` a heading starts. The
 * checks are the server's: nothing is repaired and nothing is filled in.
 */
import { isPlainObject } from "../json";
import { isAllowedText } from "./forbidden";
import type { ValidationError } from "./validate";

/** The added fields by the block that carries them, names sorted. */
export const LIST_AND_SECTION_FIELDS = [
  ["paragraph", ["definition"]],
  ["heading", ["section"]],
  ["bulletItem", ["checked", "marker"]],
] as const;

export const PARAGRAPH_DEFINITIONS = ["term", "description"] as const;
export const RUNNING_PAGES = ["default", "first", "even"] as const;
export const RUNNING_SLOTS = ["left", "center", "right"] as const;
export const RUNNING_FIELDS = ["chapter", "pageNumber", "pageCount"] as const;
export const MAX_RUNNING_PARTS = 8;
export const MAX_RUNNING_TEXT_CODE_POINTS = 200;
export const PAGE_NUMBER_FORMATS = ["decimal", "lowerRoman", "upperRoman"] as const;
export const PAGE_NUMBER_START_BOUNDS = [1, 32_767] as const;
export const PAGE_ORIENTATIONS = ["portrait", "landscape"] as const;
/** In twentieths of a point. */
export const GUTTER_BOUNDS = [0, 2268] as const;

export type ParagraphDefinition = (typeof PARAGRAPH_DEFINITIONS)[number];
export type RunningPart = { type: "text"; text: string } | { type: (typeof RUNNING_FIELDS)[number] };
export type RunningLine = Partial<Record<(typeof RUNNING_SLOTS)[number], RunningPart[]>>;
/** A header or a footer: `{}` is an empty one; without `first` or `even` those pages have `default`. */
export type RunningPages = Partial<Record<(typeof RUNNING_PAGES)[number], RunningLine>>;
/** At least one key. */
export type DocumentSection = {
  headers?: RunningPages;
  footers?: RunningPages;
  pageNumbering?: { format: (typeof PAGE_NUMBER_FORMATS)[number]; start?: number };
  orientation?: (typeof PAGE_ORIENTATIONS)[number];
  gutter?: number;
};

/** One visible sign: one code point that is a letter, a number, punctuation or a symbol. */
export const isListMarker = (value: unknown): value is string =>
  typeof value === "string" && /^[\p{L}\p{N}\p{P}\p{S}]$/u.test(value);

const SECTION_FIELDS = ["footers", "gutter", "headers", "orientation", "pageNumbering"];
const isIn = (list: readonly unknown[], value: unknown): boolean => list.includes(value);
const isWithin = (value: unknown, [min, max]: readonly [number, number]): boolean =>
  Number.isInteger(value) && !Object.is(value, -0) && (value as number) >= min && (value as number) <= max;

type Raw = Record<string, unknown>;

function unknownFields(raw: Raw, allowed: readonly string[], path: string, errors: ValidationError[]): void {
  for (const key of Object.keys(raw)) {
    if (!allowed.includes(key)) errors.push({ path: `${path}.${key}`, code: "UNKNOWN_FIELD" });
  }
}

/** An object of the given keys, each optional; an empty one is an empty header, footer or page. */
function closedObject(
  raw: unknown, fields: readonly string[], path: string, errors: ValidationError[], read: (value: unknown, path: string) => unknown,
): Raw | undefined {
  if (!isPlainObject(raw)) {
    errors.push({ path, code: "SECTION_RUNNING_INVALID" });
    return undefined;
  }
  unknownFields(raw, fields, path, errors);
  const out: Raw = {};
  for (const key of [...fields].sort()) if (Object.hasOwn(raw, key)) out[key] = read(raw[key], `${path}.${key}`);
  return out;
}

/** Text of one line; spaces at its ends stay, as in "Stranica " before a number. */
const isRunningText = (value: unknown): boolean =>
  isAllowedText(value, MAX_RUNNING_TEXT_CODE_POINTS) && !/[\u2028\u2029]/u.test(value);

/** What stands at one place of a header or footer, in reading order; an empty place is left out. */
function runningParts(raw: unknown, path: string, errors: ValidationError[]): RunningPart[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_RUNNING_PARTS) {
    errors.push({ path, code: "SECTION_RUNNING_INVALID" });
    return [];
  }
  return Array.from(raw as unknown[], (part, i): RunningPart => {
    const at = `${path}[${i}]`;
    const isText = isPlainObject(part) && part.type === "text";
    if (!isPlainObject(part) || !(isText || isIn(RUNNING_FIELDS, part.type))) {
      errors.push({ path: at, code: "SECTION_RUNNING_INVALID" });
      return { type: "chapter" };
    }
    unknownFields(part, isText ? ["text", "type"] : ["type"], at, errors);
    if (!isText) return { type: part.type as (typeof RUNNING_FIELDS)[number] };
    if (!isRunningText(part.text)) errors.push({ path: `${at}.text`, code: "SECTION_RUNNING_INVALID" });
    return { text: part.text as string, type: "text" };
  });
}

function pageNumbering(raw: unknown, path: string, errors: ValidationError[]): Raw | undefined {
  if (!isPlainObject(raw)) {
    errors.push({ path, code: "SECTION_VALUE_INVALID" });
    return undefined;
  }
  unknownFields(raw, ["format", "start"], path, errors);
  const refuse = (key: string) => errors.push({ path: `${path}.${key}`, code: "SECTION_VALUE_INVALID" });
  if (!isIn(PAGE_NUMBER_FORMATS, raw.format)) refuse("format");
  const hasStart = Object.hasOwn(raw, "start");
  if (hasStart && !isWithin(raw.start, PAGE_NUMBER_START_BOUNDS)) refuse("start");
  return { format: raw.format, ...(hasStart ? { start: raw.start } : {}) };
}

/** A closed object with at least one key; a copy with sorted keys, or null when anything is wrong. */
export function validateSection(value: unknown, path: string, errors: ValidationError[]): DocumentSection | null {
  if (!isPlainObject(value) || Object.keys(value).length === 0) {
    errors.push({ path, code: "SECTION_INVALID" });
    return null;
  }
  const before = errors.length;
  unknownFields(value, SECTION_FIELDS, path, errors);
  const section: Raw = {};
  for (const key of SECTION_FIELDS) {
    if (!Object.hasOwn(value, key)) continue;
    const item = value[key];
    const at = `${path}.${key}`;
    if (key === "headers" || key === "footers") {
      section[key] = closedObject(item, RUNNING_PAGES, at, errors, (line, page) =>
        closedObject(line, RUNNING_SLOTS, page, errors, (parts, slot) => runningParts(parts, slot, errors)));
    } else if (key === "pageNumbering") {
      section[key] = pageNumbering(item, at, errors);
    } else {
      const ok = key === "gutter" ? isWithin(item, GUTTER_BOUNDS) : isIn(PAGE_ORIENTATIONS, item);
      if (!ok) errors.push({ path: at, code: "SECTION_VALUE_INVALID" });
      section[key] = item;
    }
  }
  return errors.length > before ? null : (section as DocumentSection);
}
