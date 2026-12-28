// IDE-R2: the sources already cited in the chapter where a source is asked for, so they can be offered first.
import type { Node as PmNode } from "@tiptap/pm/model";

/** Ids of the sources cited in the chapter that holds `pos`, the nearest first; none in a work without headings. */
export function chapterSourceIds(doc: PmNode, pos: number): string[] {
  const headings: { at: number; level: number }[] = [];
  doc.forEach((node, at) => { if (node.type.name === "heading") headings.push({ at, level: Number(node.attrs.level) || 1 }); });
  // A chapter starts at a heading of the highest level the work uses.
  const shallowest = Math.min(...headings.map((h) => h.level));
  const starts = headings.filter((h) => h.level === shallowest).map((h) => h.at);
  if (starts.length === 0) return [];
  const from = starts.filter((at) => at <= pos).at(-1) ?? 0;
  const to = starts.find((at) => at > pos) ?? doc.content.size;
  const cited: { id: string; far: number }[] = [];
  doc.nodesBetween(from, to, (node, at) => {
    if (node.type.name === "citation" && typeof node.attrs.sourceId === "string") cited.push({ id: node.attrs.sourceId, far: Math.abs(at - pos) });
  });
  return [...new Set(cited.sort((a, b) => a.far - b.far).map((c) => c.id))];
}
