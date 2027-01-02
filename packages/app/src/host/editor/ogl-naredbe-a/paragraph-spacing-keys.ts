import type { ParagraphStyle } from "../../../../../editor-core/src/document/document/schema";
import { LAYOUT_FLAGS, type ParagraphLayoutValue } from "../../../../../editor-core/src/document/document/layout-v5";

/** ED-POB-118: the parts of `layout` (§2.18) that are chosen from a list; the rest are the page breaking flags. */
export const SPACING_KEYS = ["lineSpacing", "spaceBefore", "spaceAfter", "firstLineIndent", "border", "shading"] as const;
export type SpacingKey = (typeof SPACING_KEYS)[number];
export type Flag = (typeof LAYOUT_FLAGS)[number];
/** The value in force: `undefined` when nothing says, `null` when the selected paragraphs differ. */
export type Spacing = { [Key in SpacingKey]: ParagraphLayoutValue[Key] | null };
export type Flags = Record<Flag, boolean | null>;

/** What a paragraph does when neither it nor its style says: only single lines are held back. */
const FLAG_DEFAULT: Record<Flag, boolean> = { keepTogether: false, keepWithNext: false, pageBreakBefore: false, widowControl: true };

export const flagOf = (flag: Flag, own: ParagraphLayoutValue | null | undefined, style: ParagraphStyle | undefined) =>
  own?.[flag] ?? style?.layout?.[flag] ?? FLAG_DEFAULT[flag];

export const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The paragraph's own layout with the changes; only what differs from its style or the default is written. */
export function withLayout(own: ParagraphLayoutValue | null, style: ParagraphStyle | undefined, changed: readonly (readonly [Flag | SpacingKey | "tabStops", unknown])[]) {
  const next: Record<string, unknown> = { ...own };
  for (const [key, value] of changed) {
    const inherited = (LAYOUT_FLAGS as readonly string[]).includes(key) ? flagOf(key as Flag, null, style) : style?.layout?.[key as SpacingKey | "tabStops"];
    if (value === undefined || sameValue(value, inherited)) delete next[key];
    else next[key] = value;
  }
  return Object.keys(next).length ? (next as ParagraphLayoutValue) : null;
}
