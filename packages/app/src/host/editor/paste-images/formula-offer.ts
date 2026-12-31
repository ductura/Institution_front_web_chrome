// TEH-8: a pasted picture may be a formula. The formula window belongs to the toolbar, so it says here when it can
// open; nothing reads what is in the picture.
let opener: (() => unknown) | null = null;

export const formulaOffered = (): boolean => opener !== null;
export const openPastedFormula = (): void => { opener?.(); };

/** Registers the formula window; the answer takes the registration back. */
export function offerFormula(open: () => unknown): () => void {
  opener = open;
  return () => { if (opener === open) opener = null; };
}
