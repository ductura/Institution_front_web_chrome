import { nodeText } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { sentenceTrail, type Sentence } from "./sentence-history";
import type { Histories } from "./video";

export interface Portion {
  value: string;
  label: string;
  steps: number[];
  baseline: number | null;
}

export function chaptersOf(nodes: readonly DocumentNodeV3[]) {
  const chapters: { value: string; label: string; level: number; ids: Set<string> }[] = [];
  const parents: typeof chapters = [];
  for (const node of nodes) {
    if (node.type === "heading") {
      while (parents.length && parents.at(-1)!.level >= node.level) parents.pop();
      const label = nodeText(node).trim();
      if (label) {
        const chapter = { value: "c:" + node.id, label, level: node.level, ids: new Set<string>() };
        chapters.push(chapter);
        parents.push(chapter);
      }
    }
    for (const parent of parents) parent.ids.add(node.id);
  }
  return chapters;
}

// Only emitted text contributes to nodeText. Ignore struck deletions, list counters,
// footnote numbers and other decorations, even when a selection crosses them.
export function selectedSteps(sheet: HTMLElement, range: Range, nodes: readonly DocumentNodeV3[], histories: Histories, at: number) {
  const indices = new Set<number>();
  let partial = false;
  const blocks = new Map<string, DocumentNodeV3>(nodes.map(node => [node.id, node]));
  for (const block of sheet.querySelectorAll<HTMLElement>("[data-node-id]")) {
    if (!range.intersectsNode(block)) continue;
    const node = blocks.get(block.dataset.nodeId!);
    if (!node) continue;
    let text = "";
    let selected: Sentence | undefined;
    for (const run of block.querySelectorAll<HTMLElement>("[data-replay-text]")) {
      const offset = text.length;
      text += run.textContent;
      if (!range.intersectsNode(run)) continue;
      const clipped = document.createRange();
      clipped.selectNodeContents(run);
      if (range.compareBoundaryPoints(Range.START_TO_START, clipped) > 0) clipped.setStart(range.startContainer, range.startOffset);
      if (range.compareBoundaryPoints(Range.END_TO_END, clipped) < 0) clipped.setEnd(range.endContainer, range.endOffset);
      const part = clipped.toString();
      if (!part) continue;
      const prefix = clipped.cloneRange();
      prefix.setStart(run, 0);
      const to = offset + prefix.toString().length;
      selected = { from: selected?.from ?? to - part.length, to, text: "" };
    }
    if (!selected) continue;
    const history = histories.get(node.id);
    if (text !== nodeText(node) || !history) { partial = true; continue; }
    selected.text = text.slice(selected.from, selected.to);
    const trail = sentenceTrail(history, at, text, selected);
    partial ||= trail.partial || !trail.steps.length;
    for (const step of trail.steps) indices.add(step.entry.index);
  }
  return { indices: [...indices].sort((a, b) => a - b), partial };
}
