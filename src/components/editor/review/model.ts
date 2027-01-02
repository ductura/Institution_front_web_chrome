/**
 * The review model (WEB-1102): what the checks read of the open document. It
 * is a plain value (blocks with their text, chapters with their range), made
 * from the editor's document by `readReviewDoc` and from plain blocks by
 * `reviewDocOf`, so the checks, the scope and the summary are tested without
 * an editor. Nothing here changes the document or leaves the browser.
 */

import type { Node as PmNode } from "@tiptap/pm/model";
import { numberedHeadings } from "@/editor";

import { coveredCells, type TableState } from "../rich/table-image/table-ops";
import { imageIssue, looksEnglish, tableIssue, undelimited } from "./a11y";
import type { Finding } from "./checks";
import { CITATION_MARK } from "./words";

export { CITATION_MARK, wordCount } from "./words";

export type ReviewBlock = {
  /** The block id of the document, or null before the editor minted it. */
  readonly id: string | null;
  /** Position of the block in the document when it was read. */
  readonly pos: number;
  readonly kind: "heading" | "paragraph" | "quote" | "list" | "other";
  readonly text: string;
  /** Citations inside the block. */
  readonly citations: number;
  /** Heading level, 0 for a block that is not a heading. */
  readonly level: number;
  /** Index into `chapters` of the nearest heading above, -1 before the first. */
  readonly chapter: number;
  /** ED-CIJELI D65: a table or an image block, with whether it has a title (caption) and a source line. */
  readonly figure?: {
    readonly kind: "table" | "image"; readonly titled: boolean; readonly sourced: boolean;
    /** IDE-R11: a table's title as written, and how many of its cells hold nothing (`emptyCells`). */
    readonly title?: string; readonly empty?: number;
    /** OC-343: a picture that could carry a right of use (v5) and states none. */
    readonly noRight?: true;
  };
  /** ED-NOV-01: what keeps the block from being read by a screen reader (see a11y.ts). */
  readonly a11y?: "alt" | "altFromTitle" | "header" | "lang" | "math";
};

export type ReviewChapter = {
  readonly id: string | null;
  readonly pos: number;
  readonly number: string;
  readonly title: string;
  readonly level: number;
  /** Index of its heading in `blocks`. */
  readonly block: number;
  /** Index one past the last block of the chapter, subchapters included. */
  readonly end: number;
};

export type ReviewDoc = {
  readonly blocks: readonly ReviewBlock[];
  readonly chapters: readonly ReviewChapter[];
};

export type BlockInput = {
  readonly id?: string | null;
  readonly kind: ReviewBlock["kind"];
  readonly text: string;
  readonly level?: number;
  readonly citations?: number;
  readonly figure?: ReviewBlock["figure"];
  readonly a11y?: ReviewBlock["a11y"];
};

/** The model of plain blocks; chapters are numbered 1, 1.1, 1.1.1 as the editor numbers them. */
export function reviewDocOf(inputs: readonly BlockInput[]): ReviewDoc {
  const counters = [0, 0, 0];
  const blocks: ReviewBlock[] = [];
  const chapters: { -readonly [K in keyof ReviewChapter]: ReviewChapter[K] }[] = [];
  inputs.forEach((input, index) => {
    const level = input.kind === "heading" ? Math.min(3, Math.max(1, input.level ?? 1)) : 0;
    if (level > 0) {
      counters[level - 1]! += 1;
      for (let i = level; i < counters.length; i += 1) counters[i] = 0;
      chapters.push({
        id: input.id ?? null, pos: index, number: counters.slice(0, level).join("."), title: input.text.trim(),
        level, block: index, end: inputs.length,
      });
    }
    blocks.push({
      id: input.id ?? null, pos: index, kind: input.kind, text: input.text, citations: input.citations ?? 0,
      level, chapter: chapters.length - 1,
      ...(input.figure ? { figure: input.figure } : {}),
      ...(input.a11y ? { a11y: input.a11y } : {}),
    });
  });
  // A chapter runs to the next heading of the same or a higher level.
  chapters.forEach((chapter, i) => {
    const next = chapters.slice(i + 1).find((other) => other.level <= chapter.level);
    chapter.end = next ? next.block : blocks.length;
  });
  return { blocks, chapters };
}

const KIND_OF: Readonly<Record<string, ReviewBlock["kind"]>> = {
  heading: "heading", paragraph: "paragraph", quote: "quote", bulletItem: "list",
};

function textOf(node: PmNode): { text: string; citations: number } {
  let text = "";
  let citations = 0;
  node.descendants((child) => {
    if (child.type.name === "citation") { text += CITATION_MARK; citations += 1; return false; }
    if (child.isText) text += child.text ?? "";
    else if (child.type.name === "hardBreak") text += "\n";
    return true;
  });
  return { text, citations };
}

/** The words of the block that carry no language mark. */
function unmarkedText(node: PmNode): string {
  let text = "";
  node.descendants((child) => {
    if (child.isText && !child.marks.some((mark) => mark.type.name === "lang")) text += child.text ?? "";
    else if (!child.isText && !child.isInline) text += " ";
    return true;
  });
  return text;
}

function a11yOf(node: PmNode, kind: ReviewBlock["kind"]): ReviewBlock["a11y"] {
  // Only a schema that can hold a text alternative is asked for one.
  if (node.type.name === "image") return node.type.spec.attrs?.["alt"] ? imageIssue(node.attrs) ?? undefined : undefined;
  if (node.type.name === "table") return tableIssue(node.attrs) ?? undefined;
  if (node.type.name === "formula") return undelimited(String(node.attrs["tex"])) === null ? undefined : "math";
  // Only a work whose schema has the language mark is asked for one.
  return node.type.schema.marks["lang"] && kind !== "other" && kind !== "heading" && looksEnglish(unmarkedText(node)) ? "lang" : undefined;
}

/**
 * IDE-R11: cells of a table without a word in them. Not counted: a cell covered by a merge (it is always empty) and
 * the first cell of a heading row, which stands empty above the names of the rows.
 */
export function emptyCells(table: Pick<TableState, "rows" | "header" | "merges">): number {
  const covered = coveredCells(table);
  let count = 0;
  table.rows.forEach((row, r) => row.forEach((cell, c) => {
    if (cell.trim() === "" && !covered.has(`${r},${c}`) && !(table.header && r === 0 && c === 0)) count += 1;
  }));
  return count;
}

/** The model of the document the editor holds. Blocks the checks do not read (tables, images) are "other" with no text. */
export function readReviewDoc(doc: PmNode): ReviewDoc {
  const headings = numberedHeadings(doc);
  const byPos = new Map(headings.map((heading) => [heading.pos, heading]));
  const inputs: (BlockInput & { pos: number })[] = [];
  doc.forEach((node, pos) => {
    const kind = KIND_OF[node.type.name] ?? "other";
    const { text, citations } = kind === "other" ? { text: "", citations: 0 } : textOf(node);
    const heading = byPos.get(pos);
    const id = heading?.id ?? (typeof node.attrs["nodeId"] === "string" && node.attrs["nodeId"] !== "" ? (node.attrs["nodeId"] as string) : null);
    const atom: "table" | "image" | null = node.type.name === "table" ? "table" : node.type.name === "image" ? "image" : null;
    const filled = (key: string) => typeof node.attrs[key] === "string" && (node.attrs[key] as string).trim() !== "";
    const figure = atom ? { kind: atom, titled: filled("title"), sourced: filled("source"),
      ...(atom === "image" && node.type.spec.attrs?.["usageRight"] && !node.attrs["usageRight"] ? { noRight: true as const } : {}),
      ...(atom === "table" && Array.isArray(node.attrs["rows"])
        ? { title: filled("title") ? (node.attrs["title"] as string) : "", empty: emptyCells(node.attrs as TableState) } : {}) } : undefined;
    const a11y = a11yOf(node, kind);
    inputs.push({ id, kind, text, citations, level: heading?.level ?? 0, pos, ...(figure ? { figure } : {}), ...(a11y ? { a11y } : {}) });
  });
  const model = reviewDocOf(inputs);
  // Positions of the document, not indices; the numbers come from the editor's own projection.
  const blocks = model.blocks.map((block, i) => ({ ...block, pos: inputs[i]!.pos }));
  const chapters = model.chapters.map((chapter, i) => ({
    ...chapter, pos: inputs[chapter.block]!.pos, number: headings[i]?.number ?? chapter.number,
  }));
  return { blocks, chapters };
}

/** Recheck the live block on click. Do not select unrelated words when a worker's
 * answer is stale, a quote is ambiguous or an inline object interrupts the range. */
export function findingRange(block: PmNode, pos: number, finding: Finding) {
  if (!block.isTextblock) return null;
  const text = block.textBetween(0, block.content.size, "", (leaf) => (leaf.type.name === "hardBreak" ? "\n" : CITATION_MARK));
  if (text.length !== block.content.size) return null;
  const exact = finding.offset !== undefined;
  const quoted = finding.excerpt.replace(/…$/u, "").trim();
  const needle = exact ? finding.note : quoted;
  if (!needle || needle.includes(CITATION_MARK)) return null;
  const start = finding.offset ?? text.indexOf(needle);
  if (start < 0 || !text.startsWith(needle, start)) return null;
  if (!exact && text.indexOf(needle, start + 1) !== -1) return null;
  const from = pos + 1 + start;
  return { from, to: from + needle.length };
}
