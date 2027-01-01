// The measures of the paper, one place for every sheet drawn as pages: the editor's (PagedSheet) and the replay's (shared/work-paper/pages.ts).
// They are set as `--pg-*` on the sheet (`article[data-pages]`) and the look follows from those (Paged.module.css).
import { PAGE_WIDTH_CM, type PageFormat } from "@/components/editor/pages/page-format";
import { cssZoomOf } from "@ductura/ui";

import { fontOf, geometryOf } from "./paged";

const VARS = ["--pg-w", "--pg-mt", "--pg-mb", "--pg-ml", "--pg-mr", "--pg-fs", "--pg-lh", "--pg-font", "--pg-h", "--pg-gap", "--pg-after", "--pg-single"] as const;
/** The prototype's 26 px band between two sheets and the 6 pt after a paragraph (pages.js `applyCss`). */
const GAP_PX = 26;
/** Below this sheet width the band narrows with the page, down to a thin line of the canvas. */
const FULL_WIDTH_PX = 640;
const MIN_GAP_PX = 10;
const PT_CM = 0.03528;

export type SheetGeometry = {
  readonly width: number;
  /** The height of the text on one page. */
  readonly height: number;
  /** The phone sheet's top and bottom margin. */
  readonly margin: number;
  readonly font: string;
};

function setSheetVar(sheet: HTMLElement, name: (typeof VARS)[number], value: string) {
  if (sheet.style.getPropertyValue(name) !== value) sheet.style.setProperty(name, value);
}

export function clearSheetGeometry(sheet: HTMLElement) {
  delete sheet.dataset.pages;
  delete sheet.dataset.paged;
  VARS.forEach((name) => sheet.style.removeProperty(name));
}

/** Marks the sheet as an A4 page or as a phone's reflowed paper, before its width is read. */
export function markSheet(sheet: HTMLElement, a4: boolean) {
  if (a4) sheet.dataset.paged = "";
  else delete sheet.dataset.paged;
  sheet.dataset.pages = a4 ? "a4" : "paper";
}

/** Sets the page's margins and the faculty's type from the sheet's width; null while the sheet has none (it is not drawn). */
export function setSheetGeometry(
  sheet: HTMLElement, format: PageFormat, a4: boolean, width = sheet.clientWidth, phoneCoverText?: HTMLElement,
): SheetGeometry | null {
  if (!(width > 0)) return null;
  const { top, bottom, left, right } = format.margins;
  const px = width / PAGE_WIDTH_CM;
  const g = geometryOf(format, (width * (PAGE_WIDTH_CM - left - right)) / PAGE_WIDTH_CM);
  const margin = width < 600 ? 42 : 60;
  const height = a4 ? g.textHeight : Math.max(700, Math.round(width * 29.7 / 21)) - 2 * margin;
  setSheetVar(sheet, "--pg-w", width + "px");
  setSheetVar(sheet, "--pg-h", height + "px");
  setSheetVar(sheet, "--pg-mt", (a4 ? top * px : margin) + "px");
  setSheetVar(sheet, "--pg-mb", (a4 ? bottom * px : margin) + "px");
  setSheetVar(sheet, "--pg-gap", (a4 ? Math.max(MIN_GAP_PX, Math.round(GAP_PX * Math.min(1, width / FULL_WIDTH_PX))) : width < 600 ? 16 : GAP_PX) + "px");
  if (a4) {
    setSheetVar(sheet, "--pg-ml", left * px + "px");
    setSheetVar(sheet, "--pg-mr", right * px + "px");
    setSheetVar(sheet, "--pg-fs", g.fontSize + "px");
    setSheetVar(sheet, "--pg-lh", String(g.lineHeight));
    // Paragraph line spacing (§2.18) is a multiple of this font's single line.
    setSheetVar(sheet, "--pg-single", String(fontOf(format.font).single));
    setSheetVar(sheet, "--pg-font", g.font);
    setSheetVar(sheet, "--pg-after", 6 * PT_CM * px + "px");
  } else {
    // Mobile covers use the faculty font and the body's current size. Removing and restoring
    // both variables around a computed style read invalidates the sheet on every measurement.
    setSheetVar(sheet, "--pg-lh", "");
    setSheetVar(sheet, "--pg-single", "");
    setSheetVar(sheet, "--pg-after", "");
    setSheetVar(sheet, "--pg-font", phoneCoverText ? g.font : "");
    setSheetVar(sheet, "--pg-fs", phoneCoverText ? getComputedStyle(phoneCoverText).fontSize : "");
  }
  return { width, height, margin, font: g.font };
}

/** On a phone the side margins are the reflowed sheet's own, read from where the text stands, so the gaps run from edge to edge. */
export function setPhoneSides(sheet: HTMLElement, text: HTMLElement) {
  const paper = sheet.getBoundingClientRect();
  const box = text.getBoundingClientRect();
  const scale = cssZoomOf(text) || 1;
  setSheetVar(sheet, "--pg-ml", (box.left - paper.left) / scale + "px");
  setSheetVar(sheet, "--pg-mr", (paper.right - box.right) / scale + "px");
}
