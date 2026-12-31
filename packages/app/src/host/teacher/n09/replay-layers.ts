import { useSyncExternalStore } from "react";

import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { RecordPlayer } from "./replay-contents";

const bits = { content: 1, structure: 2, format: 4, sources: 8, citations: 16, explanations: 32 };
export type Layer = keyof typeof bits;
export const layers = Object.keys(bits) as Layer[];

export function layersOf(change: ReplayPlayerChange): number {
  let mask = change.kind === "format" || change.kind === "structure" ? bits[change.kind] : bits.content;
  if (change.sourceChanges || change.sourceOrder) mask |= bits.sources;
  if (change.citationChanges?.length) mask |= bits.citations;
  if (change.restore || change.suggestion || change.resolution) mask |= bits.explanations;
  return mask;
}

export const hasLayer = (mask: number, layer: Layer) => (mask & bits[layer]) !== 0;

/** One byte per shown change, not per event. Include every raw step, even an
 * identifier assignment or a source move displayed with the preceding step. */
export function shownLayers(record: Pick<RecordPlayer, "entries">, shownOf: (step: number) => number, total: number) {
  const index = new Uint8Array(total + 1);
  for (const entry of record.entries) {
    if (entry.entry !== "change") continue;
    const shown = shownOf(entry.change.index);
    index[shown] = (index[shown] ?? 0) | layersOf(entry.change);
  }
  return index;
}

/** What a layer shows or hides beside the text of a step. Unlike `layers`, these filter no changes. */
export type SheetLayer = "comments" | "declaration";
export type SheetLayers = Readonly<Record<SheetLayer, boolean>>;

// One choice for the visit: every replay opened until the page is loaded again keeps it.
let chosen: SheetLayers = { comments: true, declaration: true };
const watchers = new Set<() => void>();
const watch = (watcher: () => void) => { watchers.add(watcher); return () => { watchers.delete(watcher); }; };

export function setSheetLayer(layer: SheetLayer, shown: boolean) {
  chosen = { ...chosen, [layer]: shown };
  watchers.forEach(watcher => watcher());
}

export const useSheetLayers = () => useSyncExternalStore(watch, () => chosen, () => chosen);
