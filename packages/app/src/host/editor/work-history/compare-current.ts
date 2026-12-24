// The student's comparison of one saved version with the text now in the editor. Both sides are plain
// blocks of text (the version through versionText, the editor through its own JSON), compared here by
// one longest-common-run pass over blocks and then over words; the server is only asked for the old text.
import type { DiffPart } from "@ductura/ui";

import { unchangedParagraphs } from "../../../../../../src/components/editor/diff/messages.hr.ts";
import { pairBlocks } from "../../../../../../src/components/editor/diff/pair-blocks.ts";
import type { TextBlock } from "../../student/time-machine/model";

export type CurrentComparison = {
  readonly parts: readonly DiffPart[];
  readonly changed: boolean;
  /** The same text by block, so that the unchanged ones can be left out (`onlyChangedParts`). */
  readonly blocks: readonly { readonly parts: readonly DiffPart[]; readonly unchanged: boolean }[];
};

/** The parts with every run of unchanged blocks replaced by one "N nepromijenjenih odlomaka" line; without `onlyChanged` the parts as they are. */
export function onlyChangedParts(comparison: CurrentComparison, onlyChanged: boolean): readonly DiffPart[] {
  if (!onlyChanged) return comparison.parts;
  const out: DiffPart[] = [];
  let hidden = 0;
  const flush = () => {
    if (hidden === 0) return;
    if (out.length > 0) out.push({ kind: "same", text: "\n" });
    out.push({ kind: "same", text: unchangedParagraphs(hidden) });
    hidden = 0;
  };
  for (const block of comparison.blocks) {
    if (block.unchanged) { hidden += 1; continue; }
    flush();
    if (out.length > 0) out.push({ kind: "same", text: "\n" });
    out.push(...block.parts);
  }
  flush();
  return out;
}

const words = (text: string): string[] => text.split(/\s+/).filter((w) => w !== "");

/** Word-level parts of one block pair: the words that stay, then the ones that go or come, joined with single spaces. */
function wordParts(before: string, after: string): DiffPart[] {
  const a = words(before), b = words(after);
  const parts: DiffPart[] = [];
  const push = (kind: DiffPart["kind"], text: string) => {
    if (parts.length > 0) parts.push({ kind: "same", text: " " });
    parts.push({ kind, text });
  };
  let i = 0, j = 0;
  for (const [ai, bi] of [...anchors(a, b), [a.length, b.length] as [number, number]]) {
    for (; i < ai; i++) push("removed", a[i]!);
    for (; j < bi; j++) push("added", b[j]!);
    if (ai < a.length) push("same", a[ai]!);
    i = ai + 1;
    j = bi + 1;
  }
  return parts;
}

/** Which blocks of `a` and `b` keep their exact text, as pairs of indexes in order (longest common run). */
function anchors(a: readonly string[], b: readonly string[]): [number, number][] {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  }
  const out: [number, number][] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { out.push([i++, j++]); continue; }
    if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++; else j++;
  }
  return out;
}

/** The old blocks against the current ones: equal blocks as they are, a reworded block by word, every other one removed or added whole. */
export function compareWithCurrent(old: readonly TextBlock[], current: readonly TextBlock[]): CurrentComparison {
  const before = old.map((b) => b.text), after = current.map((b) => b.text);
  const blocks: DiffPart[][] = [];
  let changed = false;
  const between = (from: number, to: number, fromNow: number, toNow: number) => {
    const removed = old.slice(from, to), added = current.slice(fromNow, toNow);
    if (removed.length > 0 || added.length > 0) changed = true;
    let r = 0, a = 0;
    for (const [toRemoved, toAdded] of [...pairBlocks(removed, added), [removed.length, added.length] as const]) {
      for (; r < toRemoved; r++) blocks.push([{ kind: "removed", text: removed[r]!.text }]);
      for (; a < toAdded; a++) blocks.push([{ kind: "added", text: added[a]!.text }]);
      if (toRemoved < removed.length) blocks.push(wordParts(removed[r++]!.text, added[a++]!.text));
    }
  };
  let i = 0, j = 0;
  for (const [ai, bi] of anchors(before, after)) {
    between(i, ai, j, bi);
    blocks.push([{ kind: "same", text: before[ai]! }]);
    i = ai + 1;
    j = bi + 1;
  }
  between(i, before.length, j, after.length);
  const parts: DiffPart[] = [];
  blocks.forEach((block, index) => {
    if (index > 0) parts.push({ kind: "same", text: "\n" });
    parts.push(...block);
  });
  return { parts, changed, blocks: blocks.map((b) => ({ parts: b, unchanged: b.every((p) => p.kind === "same") })) };
}
