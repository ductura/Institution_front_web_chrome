// ED-06 (NF2-P23): "Pregled ispisa" in the toolbar's "Izvezi" menu opens the very print preview the page owns
// (WorkPrintExport in EditorPageWork). The toolbar asks through a cancelable DOM event; the page answers by
// cancelling it, so the toolbar knows whether anyone opened the preview.
export const PRINT_PREVIEW_EVENT = "ductura:print-preview";
export const DOWNLOAD_WORD_EVENT = "ductura:download-word";

let previewHosts = 0;
/** ED-OGL-6: a page that answers PRINT_PREVIEW_EVENT says so, so an entry without one is not offered (no dead control). */
export function offerPrintPreview(): () => void {
  previewHosts += 1;
  let taken = false;
  return () => { if (!taken) { taken = true; previewHosts -= 1; } };
}
export const printPreviewOffered = () => previewHosts > 0;

export const askedUncited = (event: Event): string | undefined => (event as CustomEvent<UncitedAsk | null>).detail?.uncited;

/** ED-POB-115: true when this one export leaves out the colors of the marker. */
export const askedPlain = (event: Event): boolean => (event as CustomEvent<UncitedAsk | null>).detail?.plain === true;

/** ED-POB-129: true when this one Word file also prints the lists of tables, figures, listings and formulas. */
export const askedLists = (event: Event): boolean => (event as CustomEvent<UncitedAsk | null>).detail?.lists === true;

/**
 * ED-POB-106: the uncited sources one export also lists, as the query `uncited` names them: "all" or ids.
 * ED-POB-115: `plain` leaves out the colors of the marker.
 */
export type UncitedAsk = { readonly uncited?: string; readonly plain?: boolean; readonly lists?: boolean };

/** Asks the page to open its print preview; true when the page answered. */
export function askPrintPreview(target: EventTarget = document, uncited?: string, plain?: boolean): boolean {
  const event = new CustomEvent<UncitedAsk>(PRINT_PREVIEW_EVENT, { cancelable: true, detail: { uncited, plain } });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

export function askWordDownload(target: EventTarget = document, uncited?: string, plain?: boolean, lists?: boolean): boolean {
  const event = new CustomEvent<UncitedAsk>(DOWNLOAD_WORD_EVENT, { cancelable: true, detail: { uncited, plain, lists } });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}
