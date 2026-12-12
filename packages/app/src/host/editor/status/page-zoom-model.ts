import { statusHostHr as t } from "./messages.hr.ts";

/** The status bar's page and zoom wording, pure so it is tested without a DOM (ED-STATUS-ISPOD). */

/** The page the caret is on, from the paged sheet's breaks (last break at or before it, page 1 before the first). */
export function currentPage(breaks: readonly { readonly pos: number; readonly page: number }[], pos: number): number {
  let page = 1;
  for (const b of breaks) { if (b.pos <= pos) page = b.page; else break; }
  return page;
}

/** "Stranica 2 od 5"; null while the sheet is not paged. */
export function pageLabel(page: number, total: number): string | null {
  return total > 0 ? t.page(Math.min(Math.max(page, 1), total), total) : null;
}

/** The text zoom in percent as the toolbar left it on the root (`data-text-size`); 100 when it is not set or not a number. */
export function readZoomPercent(value: string | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 50 && n <= 300 ? Math.round(n) : 100;
}

/** "Veličina teksta 115 %". */
export function zoomLabel(percent: number): string {
  return t.zoom(percent);
}
