// R-43. The sheet is a projection. Never modify the verified nodes or the recorded origins.
import { nodeText, replayBlockWith, replayListWith, replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";
import type { ReportedEvent } from "./narrowing";
import type { TextLineage } from "./text-lineage";

/** A change may span several blocks. Never present a partial removal as the whole change. */
function uncertain(nodes: readonly DocumentNodeV3[] | undefined, lineage: TextLineage, reports: readonly ReportedEvent[]) {
  // A recovery can reintroduce existing text on any step of the reported event.
  const blocked = new Set<number>();
  for (const { before, last } of reports) {
    for (let i = before; i <= last; i++) blocked.add(i);
  }
  if (!nodes) return blocked;
  const byId = new Map<string, DocumentNodeV3 | null>();
  for (const node of nodes) byId.set(node.id, byId.has(node.id) ? null : node);
  for (const [id, writers] of lineage.writers) {
    const node = byId.get(id);
    const text = lineage.texts.get(id);
    if (!node || text?.length !== writers.length || nodeText(node) !== text) {
      for (const writer of writers) blocked.add(writer);
    }
  }
  return blocked;
}

// Only the paragraph's own text contributes offsets. A citation in a formatted
// footnote, for example, has no position in this paragraph's text lineage.
function filterRuns(writers: readonly number[], change: number) {
  let offset = 0;
  return function keep<T extends { type: string; text?: string }>(runs: readonly T[]): T[] {
    const kept: T[] = [];
    for (const run of runs) {
      if (run.type !== "text" || !run.text) { kept.push(run); continue; }
      let text = "";
      for (let i = 0; i < run.text.length; i++) if (writers[offset++] !== change) text += run.text[i]!;
      if (text) kept.push({ ...run, text });
    }
    return kept;
  };
}

function copyRich(block: DocumentNodeV4, writers: readonly number[], change: number): DocumentNodeV4 {
  const keep = filterRuns(writers, change);
  if (block.type === "box") return { ...block, children: block.children.map(p => ({ ...p, children: keep(p.children) })) };
  if (block.type === "heading") return { ...block, children: keep(block.children) };
  if (block.type === "codeBlock") return { ...block, children: keep(block.children) };
  return "children" in block ? { ...block, children: keep(block.children) } : block;
}

export function withoutChange(nodes: readonly DocumentNodeV3[], lineage: TextLineage, change: number, reports: readonly ReportedEvent[] = []) {
  if (change <= 0 || lineage.missing === null || uncertain(nodes, lineage, reports).has(change)) return null;
  let found = false;
  const left: DocumentNodeV3[] = [];
  for (const node of nodes) {
    const writers = lineage.writers.get(node.id);
    if (!writers?.includes(change)) { left.push(node); continue; }
    found = true;
    const children = filterRuns(writers, change)(node.children);
    if (!children.length) continue;
    const rich = replayRichBlock(node);
    left.push(replayBlockWith(node, children, rich && copyRich(rich, writers, change)));
  }
  return found ? replayListWith(nodes, left) : null;
}

export const LEAST_INSERT = 20;

export function insertsIn(lineage: TextLineage, id: string, nodes?: readonly DocumentNodeV3[], reports: readonly ReportedEvent[] = []) {
  if (lineage.missing === null) return [];
  const writers = lineage.writers.get(id) ?? [], text = lineage.texts.get(id) ?? "";
  if (text.length !== writers.length) return [];
  const own = new Map<number, string>();
  writers.forEach((change, unit) => { if (change !== 0) own.set(change, (own.get(change) ?? "") + text[unit]!); });
  const blocked = uncertain(nodes, lineage, reports);
  return [...own].filter(([change, words]) => !blocked.has(change) && [...words.trim()].length >= LEAST_INSERT)
    .map(([change, words]) => ({ change, text: words })).sort((a, b) => a.change - b.change);
}

/** Zero-width marks, in sheet order (history order can differ after a move).
 * A whole missing paragraph is marked at the nearest preceding text boundary. */
export function placesOf(left: readonly DocumentNodeV3[], lineage: TextLineage, change: number, nodes: readonly DocumentNodeV3[]) {
  const places = new Map<string, { from: number; to: number; kind: "removed"; atomBoundary?: number }[]>();
  const put = (id: string, at: number, atomBoundary?: number) => {
    let own = places.get(id);
    if (!own) places.set(id, own = []);
    const last = own.at(-1);
    if (last?.from !== at || last.atomBoundary !== atomBoundary)
      own.push({ from: at, to: at, kind: "removed", ...(atomBoundary === undefined ? {} : { atomBoundary }) });
  };
  const kept = new Map<string, DocumentNodeV3>(left.map(node => [node.id, node]));
  let before: DocumentNodeV3 | undefined;
  let leading = false;
  for (const original of nodes) {
    const { id } = original;
    const node = kept.get(id);
    if (!node) {
      if (before) put(before.id, nodeText(before).length);
      else leading = true;
      continue;
    }
    const writers = lineage.writers.get(id);
    if (leading && nodeText(node)) { put(id, 0); leading = false; }
    // With only atoms left all text offsets are zero. Count the retained children
    // to tell an omission before a citation from one after it.
    if (writers?.length && writers.every(writer => writer === change)) {
      let boundary = 0;
      for (const run of original.children) {
        if (run.type === "text" && run.text) put(id, 0, boundary);
        else boundary++;
      }
      continue;
    }
    let at = 0;
    for (const writer of writers ?? []) {
      if (writer === change) put(id, at); else at++;
    }
    if (at || (!writers && nodeText(node))) before = node;
  }
  return places;
}
