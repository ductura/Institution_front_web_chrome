// R-74: the chosen layers of changes, kept for this visit of the browser tab, so closing "Istraži" or the replay does not lose them.
import { layers } from "./replay-layers";
import type { FilterLayer } from "./LayerFilter";

// Under the replay position's prefix, so that sign-out removes it with the rest of the visit.
const CHOSEN = "ductura.replay.step.layers";
const known = (name: string): name is FilterLayer => name === "note" || layers.some(layer => layer === name);

/** Only layers this release knows; nothing where the browser refuses storage. */
export function keptLayers(): FilterLayer[] {
  try { return [...new Set((sessionStorage.getItem(CHOSEN) ?? "").split(","))].filter(known); } catch { return []; }
}

export function keepLayers(selection: readonly FilterLayer[]) {
  try {
    if (selection.length) sessionStorage.setItem(CHOSEN, selection.join(","));
    else sessionStorage.removeItem(CHOSEN);
  } catch { /* The choice then lasts while "Istraži" is open. */ }
}
