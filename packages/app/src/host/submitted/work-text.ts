// A submitted work's text as the reader takes it: chapters with their blocks in reading order, plain text by block for
// quotes and the comparison, and how a block is drawn. Offsets count the text nodes only, as every anchor does.
import { blockText, commentBlocks, type LiveTextDocument } from "@/components/teacher/comment-place";
import { deriveChapters } from "../../../../editor-core/src/document/document/chapters";
import type { ReaderData } from "./reader-model";

/** `whole`: a table, a figure or a formula, drawn as our engine draws it and without text to mark. */
export type BlockLook = { readonly tag: "p" | "h3" | "div"; readonly marker?: string; readonly level?: number; readonly quote?: boolean; readonly whole?: boolean };
export type WorkText = { readonly chapters: ReaderData["chapters"]; readonly text: ReadonlyMap<string, string>; readonly look: ReadonlyMap<string, BlockLook> };

export const textOf = (document: LiveTextDocument): ReadonlyMap<string, string> =>
  new Map(commentBlocks(document).map((block) => [block.id as string, blockText(block)] as const).filter(([, text]) => text.trim() !== ""));

export function workText(document: LiveTextDocument): WorkText {
  const text = textOf(document), look = new Map<string, BlockLook>();
  const headings = document.nodes.flatMap((node) => (node.type === "heading" ? [node] : []));
  const shallowest = Math.min(3, ...headings.map((node) => node.level));
  const numbers = new Map(deriveChapters({ schemaVersion: 1, nodes: headings.map(({ id, level }) => ({ type: "heading" as const, id, level, children: [] })) })
    .chapters.map(({ blockId, number }) => [blockId as string, number]));
  const chapters: { id?: string; title: string; blocks: string[] }[] = [];
  const last = () => { if (!chapters.length) chapters.push({ title: "", blocks: [] }); return chapters.at(-1)!; };
  const add = (id: string, shape: BlockLook) => { look.set(id, shape); last().blocks.push(id); };
  let counts: number[] = [];
  for (const node of document.nodes) {
    const id: string = node.id, level = "level" in node && typeof node.level === "number" ? node.level : 0;
    if (node.type !== "orderedItem") counts = [];
    if (node.type === "pageBreak" || node.type === "horizontalRule") continue;
    if (node.type === "heading") {
      if (!text.has(id)) continue;
      const number = numbers.get(id), title = text.get(id)!.trim();
      // A number the author typed stays the only one.
      if (node.level === shallowest) chapters.push({ id, title: number && !/^\d/.test(title) ? `${number}. ${title}` : title, blocks: [] });
      else add(id, { tag: "h3" });
    } else if (node.type === "box") {
      for (const child of node.children) if (text.has(child.id)) add(child.id, { tag: "p" });
    } else if (node.type === "bulletItem") {
      if (text.has(id)) add(id, { tag: "p", marker: "•", level });
    } else if (node.type === "orderedItem") {
      counts = counts.slice(0, level + 1); counts[level] = (counts[level] ?? 0) + 1;
      if (text.has(id)) add(id, { tag: "p", marker: counts[level] + ".", level });
    } else if (node.type === "paragraph" || node.type === "quote") {
      if (text.has(id)) add(id, { tag: "p", quote: node.type === "quote" });
    } else add(id, { tag: "div", whole: true });
  }
  return { chapters, text, look };
}
