import { layersOf, layers, hasLayer, type Layer } from "./replay-layers";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";

export type RecordPlayer = Extract<ReplayPlayer, { ok: true }>;
/** Only events with a checked replay step. One event can change several layers.
 * Within each verified segment steps of one event are consecutive. Numbering
 * can start over after a gap, so never use the sequence number alone. */
export function replayContents(record: Pick<RecordPlayer, "entries">) {
  const counts: Record<Layer, number> = { content: 0, structure: 0, format: 0, sources: 0, citations: 0, explanations: 0 };
  const counted = new Set<Layer>();
  const add = (layer: Layer) => {
    if (counted.has(layer)) return;
    counted.add(layer);
    counts[layer]++;
  };
  let segment = -1, sequence = -1, events = 0, gaps = 0;
  let known = true, reported = false;
  for (const entry of record.entries) {
    if (entry.entry === "gap") {
      gaps++;
      continue;
    }
    const change = entry.change;
    if (change.stepsNotReceived) reported = true;
    if (change.sequence === undefined || !Number.isSafeInteger(change.sequence) || change.sequence < 1) {
      known = false;
      continue;
    }
    if (segment !== change.segment || sequence !== change.sequence) {
      events++;
      counted.clear();
      segment = change.segment;
      sequence = change.sequence;
    }
    const mask = layersOf(change);
    for (const layer of layers) if (hasLayer(mask, layer)) add(layer);
  }
  return { gaps, reported, checked: known ? { events, counts } : null };
}
