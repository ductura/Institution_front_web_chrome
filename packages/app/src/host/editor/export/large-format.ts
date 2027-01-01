/**
 * Checks of an A3 or A2 drawing before it is printed (TEH-117). Every limit names its source.
 */
import type { PageFacts } from "../../../../../../src/components/editor/sources/proofs/pdf-facts";

const MM = 25.4 / 72;
/** ISO 216 sheet sizes in millimetres, short side first. */
export const SHEETS = { A3: [297, 420], A2: [420, 594] } as const;
export type SheetName = keyof typeof SHEETS;
/** ISO 128-2: the thinnest line width of the series used on technical drawings. */
export const MIN_LINE_MM = 0.13;
/** WCAG 2.1, 1.4.11: contrast of a line that carries information against white paper. */
export const MIN_CONTRAST = 3;
/** ISO 5457: the border is 20 mm wide on the left edge (filing) and 10 mm on the others. */
export const MARGIN_LEFT_MM = 20;
export const MARGIN_MM = 10;
/** A difference a plotter's or a program's rounding gives. */
const SIZE_SLACK_MM = 3;
const SLACK_MM = 0.5;

export function sheetOf(facts: Pick<PageFacts, "width" | "height">): SheetName | null {
  const [short, long] = [facts.width * MM, facts.height * MM].sort((a, b) => a - b) as [number, number];
  return (Object.keys(SHEETS) as SheetName[]).find((name) =>
    Math.abs(short - SHEETS[name][0]) <= SIZE_SLACK_MM && Math.abs(long - SHEETS[name][1]) <= SIZE_SLACK_MM) ?? null;
}

/** Contrast of "#rrggbb" against white; a grey print keeps exactly this lightness. */
export function contrastOnWhite(hex: string): number {
  const channel = (at: number) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 1.05 / (0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) + 0.05);
}

export type CheckId = "lines" | "grey" | "margins" | "fonts";
export type Report = {
  /** The large sheets of the file, by their page number. */
  readonly sheets: readonly { readonly page: number; readonly name: SheetName }[];
  /** For each check, the pages that fail it. */
  readonly failed: Readonly<Record<CheckId, readonly number[]>>;
  /** The size "fit to page" gives on an A4 printer, in percent, per sheet size in the file. */
  readonly fitted: readonly { readonly name: SheetName; readonly percent: number }[];
};

function outside(facts: PageFacts): boolean {
  const box = facts.box;
  if (box === null) return false;
  return box.left * MM < MARGIN_LEFT_MM - SLACK_MM || box.top * MM < MARGIN_MM - SLACK_MM
    || (facts.width - box.right) * MM < MARGIN_MM - SLACK_MM || (facts.height - box.bottom) * MM < MARGIN_MM - SLACK_MM;
}

const FAILS: Record<CheckId, (facts: PageFacts) => boolean> = {
  // Rounded to a hundredth, so that a line set to exactly 0,13 mm does not fail by the file's own rounding.
  lines: (f) => f.thinnest !== null && Math.round(f.thinnest * MM * 100) / 100 < MIN_LINE_MM,
  grey: (f) => f.lightest !== null && contrastOnWhite(f.lightest) < MIN_CONTRAST,
  margins: outside,
  fonts: (f) => f.missingFonts > 0,
};

export function checkLargeFormat(pages: readonly PageFacts[]): Report {
  const large = pages.flatMap((facts, i) => {
    const name = sheetOf(facts);
    return name ? [{ page: i + 1, name, facts }] : [];
  });
  const failed = Object.fromEntries((Object.keys(FAILS) as CheckId[])
    .map((id) => [id, large.filter((s) => FAILS[id](s.facts)).map((s) => s.page)])) as Record<CheckId, number[]>;
  const fitted = [...new Set(large.map((s) => s.name))].map((name) => ({ name, percent: Math.round((210 / SHEETS[name][0]) * 100) }));
  return { sheets: large.map(({ page, name }) => ({ page, name })), failed, fitted };
}
