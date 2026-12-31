// NAR-10: the two changes of the work's structure that are offered back at once. Read from the two documents, so it
// does not matter which button, menu or key made the change.
import type { Node as PmNode } from "@tiptap/pm/model";

export type StructureChange = "tableRemoved" | "chapterMoved";

export function structureChange(before: PmNode, after: PmNode): StructureChange | null {
  const was = topLevel(before);
  const now = topLevel(after);
  if (now.tables < was.tables) return "tableRemoved";
  // A move keeps the very same heading nodes and only changes their order; typing in a heading makes a new node.
  const same = new Set(was.headings);
  const moved = now.headings.length === was.headings.length && now.headings.every((h) => same.has(h))
    && now.headings.some((h, i) => h !== was.headings[i]);
  return moved ? "chapterMoved" : null;
}

function topLevel(doc: PmNode) {
  const headings: PmNode[] = [];
  let tables = 0;
  doc.forEach((node) => {
    if (node.type.name === "heading") headings.push(node);
    else if (node.type.name === "table") tables += 1;
  });
  return { headings, tables };
}
