// Contract v4 §2.2: the number of a numbered-list item is never stored. It is the
// item's position in a run of consecutive `orderedItem` blocks, from 1; any other
// block ends the run, so the next item starts at 1 again. The editor draws it and
// the export writes it from this one function, so the two always agree.
//
// Document v5 (ED-OGL-POPISI) adds the item's `level` (absent = 0, then 1 to 8).
// With `levels`, each level counts on its own: "1." on level 0, "a)" on level 1,
// "i." on level 2 (as the sample's `ol ol` and `ol ol ol`), then again. Going up a level
// (back to a lower number) resets every deeper level, so a new sublevel starts
// at 1; a bullet item ends the numbered run of its own level only; any block
// that is not a list item ends them all. A jump (level 2 right after level 0)
// is numbered from 1, never refused. Without `levels` (v1 to v4) a level is
// ignored and the result is exactly the v4 numbering.

import { INDENT_STEP_CM } from "./indent-step";
import { MAX_LIST_START } from "../document/document/schema";
import { isListMarker } from "../document/document/section-v5";

/** A top-level block as numbering sees it. */
export type NumberedBlock = { type: string; level?: unknown; listStyle?: unknown; start?: unknown };

/** The deepest level a list item can have (document v5). */
export const MAX_NUMBERING_LEVEL = 8;

/** One number per block in order: "1." for an item, `null` for every other block. */
export function orderedListNumbers(
  blocks: readonly NumberedBlock[],
  options: { levels?: boolean } = {},
): (string | null)[] {
  const counters = new Array<number>(MAX_NUMBERING_LEVEL + 1).fill(0);
  return blocks.map((block) => {
    const isItem = block.type === "orderedItem" || block.type === "bulletItem";
    if (!isItem) {
      counters.fill(0);
      return null;
    }
    const level = options.levels ? listLevelOf(block.level) : 0;
    for (let deeper = level + 1; deeper < counters.length; deeper += 1) counters[deeper] = 0;
    if (block.type !== "orderedItem") {
      counters[level] = 0;
      return null;
    }
    const start = options.levels ? block.start : null;
    counters[level] = typeof start === "number" && Number.isSafeInteger(start) && start >= 1 && start <= MAX_LIST_START
      ? start : (options.levels ? counters[level]! % MAX_LIST_START : counters[level]!) + 1;
    const n = counters[level]!;
    switch (options.levels && block.listStyle) {
      case "decimalDot": return `${n}.`;
      case "decimalParen": return `${n})`;
      case "lowerLetterParen": return `${wordLetters(n)})`;
      case "upperLetterDot": return `${wordLetters(n).toUpperCase()}.`;
      case "lowerRomanDot": return `${roman(n)}.`;
      case "upperRomanDot": return `${roman(n).toUpperCase()}.`;
      case "lowerRomanParens": return `(${roman(n)})`;
      // 1.1: the numbers of the items above, always arabic; a level with none counts as 1.
      case "decimalMultilevel": return counters.slice(0, level + 1).map((value) => Math.max(value, 1)).join(".");
      default: return label(n, level);
    }
  });
}

/** The list level a field holds: 0 when it is absent. */
export function listLevelOf(raw: unknown): number {
  return typeof raw === "number" && Number.isInteger(raw) && raw > 0 ? Math.min(raw, MAX_NUMBERING_LEVEL) : 0;
}

/** "1." on level 0, "a)" on level 1, "i." on level 2, and again in that order below, as in the export. */
export function label(position: number, level: number): string {
  if (level % 3 === 1) return `${letters(position)})`;
  if (level % 3 === 2) return `${roman(position)}.`;
  return `${position}.`;
}

/** a, b, ..., z, aa, ab, ... as a spreadsheet column, in lower case. */
function letters(position: number): string {
  let out = "";
  for (let n = position; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(97 + ((n - 1) % 26)) + out;
  return out;
}

/** Word's letter counters repeat one letter. §2.17 starts over after 30 z's. */
export const letterPosition = (position: number) => (position - 1) % (26 * 30) + 1;

function wordLetters(position: number): string {
  const index = letterPosition(position) - 1;
  return String.fromCharCode(97 + index % 26).repeat(Math.floor(index / 26) + 1);
}

const ROMAN: readonly [number, string][] = [
  [1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"],
  [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"],
];

/** Lower-case Roman numerals (i, ii, iii, iv, ...). */
function roman(position: number): string {
  let out = "";
  let rest = position;
  for (const [value, digits] of ROMAN) {
    while (rest >= value) {
      out += digits;
      rest -= value;
    }
  }
  return out;
}

/** The bullet of one V5 item. An explicit marker overrides the default at its level. */
export function bulletMarker(style: unknown, level?: unknown): string | undefined {
  switch (style) {
    case "disc": return "•";
    case "circle": return "◦";
    case "square": return "▪";
    case "dash": return "–";
    default: return level ? ["•", "◦", "▪"][listLevelOf(level) % 3] : undefined;
  }
}

/** The sign of a bullet item: the student's own one (v5 §2.19) goes before the style and the level. */
export function itemMarker(item: { checked?: unknown; marker?: unknown; listStyle?: unknown }, level?: unknown): string | undefined {
  // §2.20: the checkbox goes before the student's own sign, which goes before the style. The export writes the same two.
  if (typeof item.checked === "boolean") return item.checked ? "☒" : "☐";
  return isListMarker(item.marker) ? item.marker : bulletMarker(item.listStyle, level);
}

/** A sign as the inside of a quoted CSS string. */
export const cssSign = (sign: string): string => sign.replace(/["'\\]/g, "\\$&");

/** §2.21, a list of definitions: how its two kinds of paragraph look. A description stands two steps in, as in the export. */
export function definitionStyle(definition: unknown): { fontWeight?: number; paddingInlineStart?: string } | undefined {
  if (definition === "term") return { fontWeight: 700 };
  return definition === "description" ? { paddingInlineStart: `${(2 * INDENT_STEP_CM).toFixed(2)}cm` } : undefined;
}
