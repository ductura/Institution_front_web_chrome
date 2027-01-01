/**
 * The formatting of a paragraph, document v5 (docs/contracts/document-schema-v5.md §2.18): line spacing, the space
 * before and after, the first line, a border, shading and how the block breaks over pages. An absent key means
 * "as the faculty profile says", so `false` is a value of its own and nothing is ever filled in.
 */
import { isPlainObject } from "../json";
import type { ValidationError } from "./validate";

export const LAYOUT_BLOCKS = ["paragraph", "heading", "bulletItem", "orderedItem", "quote"] as const;
export const DOCUMENT_COLORS = [
  "yellow", "orange", "red", "pink", "purple", "blue", "lightBlue", "teal", "green", "lime", "brown", "gold", "grey",
] as const;
export const BORDER_SIDES = ["top", "right", "bottom", "left"] as const;
export const BORDER_STYLES = ["single", "double", "dotted", "dashed"] as const;
/** Lowest and highest value of each number: percent, or twentieths of a point. */
export const LAYOUT_NUMBERS = {
  lineSpacing: [50, 500], spaceBefore: [0, 2880], spaceAfter: [0, 2880], firstLineIndent: [-2835, 2835],
} as const;
/** In eighths of a point. */
export const BORDER_WIDTHS = [2, 48] as const;
export const LAYOUT_FLAGS = ["keepTogether", "keepWithNext", "pageBreakBefore", "widowControl"] as const;

export type DocumentColor = (typeof DOCUMENT_COLORS)[number];
export type ParagraphBorder = {
  sides: (typeof BORDER_SIDES)[number][];
  style: (typeof BORDER_STYLES)[number];
  width: number;
  color?: DocumentColor;
};
export type ParagraphLayoutValue = Partial<Record<keyof typeof LAYOUT_NUMBERS, number>>
  & Partial<Record<(typeof LAYOUT_FLAGS)[number], boolean>>
  & { border?: ParagraphBorder; shading?: DocumentColor };

const BORDER_KEYS = ["sides", "style", "width", "color"];
const isIn = (list: readonly unknown[], value: unknown): boolean => list.includes(value);
const isWithin = (value: unknown, [min, max]: readonly [number, number]): boolean =>
  Number.isInteger(value) && !Object.is(value, -0) && (value as number) >= min && (value as number) <= max;

function validateBorder(value: unknown, path: string, errors: ValidationError[]): void {
  const fail = (at: string) => errors.push({ path: at, code: "LAYOUT_BORDER_INVALID" });
  if (!isPlainObject(value)) return void fail(path);
  for (const key of Object.keys(value)) if (!BORDER_KEYS.includes(key)) errors.push({ path: `${path}.${key}`, code: "UNKNOWN_FIELD" });
  const { sides, style, width, color } = value;
  // Each side once, always in the order of BORDER_SIDES.
  const ranks = Array.isArray(sides) ? sides.map((side) => (BORDER_SIDES as readonly unknown[]).indexOf(side)) : [];
  if (ranks.length === 0 || ranks.some((rank, i) => rank < 0 || (i > 0 && rank <= ranks[i - 1]!))) fail(`${path}.sides`);
  if (!isIn(BORDER_STYLES, style)) fail(`${path}.style`);
  if (!isWithin(width, BORDER_WIDTHS)) fail(`${path}.width`);
  if (Object.hasOwn(value, "color") && !isIn(DOCUMENT_COLORS, color)) fail(`${path}.color`);
}

/** A closed object with at least one key; a copy of it, or null when anything is wrong. */
export function validateLayout(value: unknown, path: string, errors: ValidationError[]): ParagraphLayoutValue | null {
  const before = errors.length;
  if (!isPlainObject(value) || Object.keys(value).length === 0) {
    errors.push({ path, code: "LAYOUT_INVALID" });
    return null;
  }
  for (const [key, item] of Object.entries(value)) {
    const at = `${path}.${key}`;
    if (key === "border") validateBorder(item, at, errors);
    else if (Object.hasOwn(LAYOUT_NUMBERS, key)) {
      if (!isWithin(item, LAYOUT_NUMBERS[key as keyof typeof LAYOUT_NUMBERS])) errors.push({ path: at, code: "LAYOUT_VALUE_INVALID" });
    } else if (key === "shading" || (LAYOUT_FLAGS as readonly string[]).includes(key)) {
      if (key === "shading" ? !isIn(DOCUMENT_COLORS, item) : typeof item !== "boolean") errors.push({ path: at, code: "LAYOUT_VALUE_INVALID" });
    } else errors.push({ path: at, code: "UNKNOWN_FIELD" });
  }
  // Plain objects of this realm, so a later check of the copy sees what this one saw.
  return errors.length > before ? null : JSON.parse(JSON.stringify(value)) as ParagraphLayoutValue;
}
