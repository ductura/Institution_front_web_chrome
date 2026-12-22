import { editOf, nodeText } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { wordDiff } from "../n11/model";

/** `change` is the number the list shows for the change behind this piece and `tone` its kind, when the record tells them. */
export type Highlight = { from: number; to: number; kind: "added" | "removed"; change?: number; tone?: string };

// Keep common prefixes and suffixes, including a partially typed word. Within a
// rewrite, use the same bounded word alignment as the submitted-version reader.
export function difference(before: string, after: string) {
  const removed: Highlight[] = [];
  const added: Highlight[] = [];
  if (before === after) return { removed, added };
  const edit = editOf(before, after, after)!;
  let left = [...before].slice(0, edit.start).join("").length;
  let right = left;
  const parts = edit.removed && edit.inserted ? wordDiff(edit.removed, edit.inserted) : null;
  if (!parts) {
    if (edit.removed) removed.push({ from: left, to: left + edit.removed.length, kind: "removed" });
    if (edit.inserted) added.push({ from: right, to: right + edit.inserted.length, kind: "added" });
    return { removed, added };
  }
  for (const { kind, text } of parts) {
    if (kind === "removed") removed.push({ from: left, to: left + text.length, kind });
    if (kind === "added") added.push({ from: right, to: right + text.length, kind });
    if (kind !== "added") left += text.length;
    if (kind !== "removed") right += text.length;
  }
  return { removed, added };
}

export function comparePages(before: readonly DocumentNodeV3[], after: readonly DocumentNodeV3[]) {
  const left = new Map<string, Highlight[]>();
  const right = new Map<string, Highlight[]>();
  const previous = new Map(before.map(node => [node.id, node]));
  for (const node of after) {
    const old = previous.get(node.id);
    previous.delete(node.id);
    if (old === node) continue;
    const { removed, added } = difference(old ? nodeText(old) : "", nodeText(node));
    if (removed.length) left.set(node.id, removed);
    if (added.length) right.set(node.id, added);
  }
  for (const node of previous.values()) {
    const to = nodeText(node).length;
    if (to) left.set(node.id, [{ from: 0, to, kind: "removed" }]);
  }
  return { left, right };
}

// A single key should still look like typing. Give a word or rewrite a longer
// reading beat, bounded even for a whole pasted chapter.
export const comparisonBeat = (size: number) => size <= 1 ? 200 : Math.min(1600, 480 + 42 * size);
