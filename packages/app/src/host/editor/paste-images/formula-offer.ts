// TEH-8: a pasted picture may be a formula. The formula window belongs to the toolbar, so it says here when it can
// open; nothing reads what is in the picture.
let showWindow: (() => unknown) | null = null;

export const formulaOffered = (): boolean => showWindow !== null;
export const openPastedFormula = (): void => { showWindow?.(); };

/** Registers the formula window; the answer takes the registration back. */
export function offerFormula(open: () => unknown): () => void {
  showWindow = open;
  return () => { if (showWindow === open) showWindow = null; };
}
