import { deriveChapters } from "../../../../../editor-core/src/document/document/chapters";
import type { NodeId } from "../../../../../editor-core/src/document/document/schema";

// PRIKAZ-RADA-GRAF: the structure of the work, the headings of the text on screen in their order and level, as the
// teacher view on the public page shows it. Pure; reads only the document the live reader already holds.
export type OutlineEntry = { readonly id: string; readonly level: 1 | 2 | 3; readonly text: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const textOf = (node: Record<string, unknown>): string =>
  Array.isArray(node.children)
    ? node.children.map((c) => (isRecord(c) && c.type === "hardBreak" ? " " : isRecord(c) && c.type === "text" && typeof c.text === "string" ? c.text : isRecord(c) ? textOf(c) : "")).join("")
    : "";

/** The headings of a document, outermost first in reading order; empty headings are left out. */
export function outlineOf(document: unknown): readonly OutlineEntry[] {
  if (!isRecord(document) || !Array.isArray(document.nodes)) return [];
  const out: OutlineEntry[] = [];
  const walk = (nodes: readonly unknown[]): void => {
    for (const node of nodes) {
      if (!isRecord(node)) continue;
      if (node.type === "heading" && typeof node.id === "string") {
        const text = textOf(node).trim();
        const level = node.level === 2 || node.level === 3 ? node.level : 1;
        if (text !== "") out.push({ id: node.id, level, text });
        continue;
      }
      if (Array.isArray(node.children)) walk(node.children as readonly unknown[]);
    }
  };
  walk(document.nodes as readonly unknown[]);
  return out;
}

/** Match the student's chapter numbering while keeping the live document's stable destinations. */
export function readerHeadings(entries: readonly OutlineEntry[]) {
  const nodes = entries.map(({ id, level }) => ({ type: "heading" as const, id: id as NodeId, level, children: [] }));
  return deriveChapters({ schemaVersion: 1, nodes }).chapters.map(({ blockId, level, number }, pos) => ({
    id: blockId, level, number, title: entries[pos]!.text, pos,
  }));
}
