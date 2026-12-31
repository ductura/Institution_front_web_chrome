/**
 * How `layout` (§2.18) looks on a sheet, for the editor and every read view. Camel-case CSS declarations; only the keys
 * the block has, so everything absent stays as the faculty profile says. The page breaking flags are not drawn here.
 */
import { BORDER_SIDES, type DocumentColor, type ParagraphLayoutValue } from "./layout-v5";

/** The shades of each colour name, as the server publishes them (`colors` in document-format-v5.json). */
export const DOCUMENT_COLOR_SHADES: Record<DocumentColor, { readonly text: string; readonly fill: string }> = {
  yellow: { text: "#655c0b", fill: "#fcf6c5" }, orange: { text: "#854e0f", fill: "#fce2c5" },
  red: { text: "#b31e14", fill: "#fcc9c5" }, pink: { text: "#ae1354", fill: "#fcc5dc" },
  purple: { text: "#9215bc", fill: "#eec5fc" }, blue: { text: "#1849dc", fill: "#c5d3fc" },
  lightBlue: { text: "#0e607c", fill: "#c5eefc" }, teal: { text: "#0b6559", fill: "#c5fcf5" },
  green: { text: "#0c6a23", fill: "#c5fcd3" }, lime: { text: "#35650b", fill: "#dffcc5" },
  brown: { text: "#7e4f30", fill: "#fcdbc5" }, gold: { text: "#6e540c", fill: "#fcedc5" },
  grey: { text: "#595959", fill: "#ebebeb" },
};

const BORDER_CSS = { single: "solid", double: "double", dotted: "dotted", dashed: "dashed" } as const;

/** A length of the printed page on the sheet: 21 cm is its width, and 49.6em of 12 pt type where it has none (a phone). */
const onPage = (twips: number): string => `calc(var(--pg-w, 49.6em) * ${Number((twips * 2.54 / 1440 / 21).toFixed(6))})`;

export function layoutCss(layout: ParagraphLayoutValue | null | undefined): Record<string, string> {
  const css: Record<string, string> = {};
  if (!layout) return css;
  const { lineSpacing, spaceBefore, spaceAfter, firstLineIndent, border, shading } = layout;
  // 100 is the font's own single line (`--pg-single`, set by the paged sheet).
  if (lineSpacing !== undefined) css.lineHeight = `calc(var(--pg-single, 1.15) * ${lineSpacing / 100})`;
  if (spaceBefore !== undefined) css.marginBlockStart = onPage(spaceBefore);
  if (spaceAfter !== undefined) css.marginBlockEnd = onPage(spaceAfter);
  // A numbered item sets `--indent-floor: 0px`: its number already hangs, so a hanging indent would cover it.
  if (firstLineIndent !== undefined) css.textIndent = firstLineIndent < 0 ? `max(var(--indent-floor, -99em), ${onPage(firstLineIndent)})` : onPage(firstLineIndent);
  if (border) {
    // Eighths of a point to twentieths; never thinner than a screen can draw.
    const line = `max(1px, ${onPage(border.width * 2.5)}) ${BORDER_CSS[border.style]} ${border.color ? DOCUMENT_COLOR_SHADES[border.color].text : "currentColor"}`;
    for (const side of BORDER_SIDES) {
      if (border.sides.includes(side)) css[`border${side[0]!.toUpperCase()}${side.slice(1)}`] = line;
    }
    // Word keeps 1 pt above and below and 4 pt beside the text. A numbered item's number keeps its room
    // (`--list-gutter`) on the left.
    css.paddingBlock = onPage(20);
    css.paddingInlineEnd = onPage(80);
    css.paddingInlineStart = `calc(var(--list-gutter, 0px) + ${onPage(80)})`;
  }
  if (shading) {
    css.backgroundColor = DOCUMENT_COLOR_SHADES[shading].fill;
    css.color = "#191917";
  }
  return css;
}

/** The same declarations as the text of a `style` attribute. */
export function layoutCssText(layout: ParagraphLayoutValue | null | undefined): string {
  return Object.entries(layoutCss(layout))
    .map(([key, value]) => `${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}: ${value};`)
    .join(" ");
}
