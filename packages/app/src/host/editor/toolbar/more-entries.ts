// ED-SVI-ALATI (Daniel 20. 12.): as in the sample, the bar's "⋯" opens "Svi alati" and no longer a Više menu. What Više
// listed (the folded tools, the bar's own extras, the phone's extras) still runs from there: the bar offers its entries
// here while it is drawn, and the palette reads them when it opens. Same pattern as palette-request.ts.

export type MoreEntry = { id: string; label: string; hint?: string; disabled?: boolean; run: () => void };

let provider: (() => readonly MoreEntry[]) | null = null;

/** The bar's side: offers its entries; the returned function withdraws them (only if they are still the ones offered). */
export function offerMoreEntries(read: () => readonly MoreEntry[]): () => void {
  provider = read;
  return () => {
    if (provider === read) provider = null;
  };
}

/** The palette's side: what the bar offers now; empty without a bar. */
export function moreEntries(): readonly MoreEntry[] {
  return provider?.() ?? [];
}
