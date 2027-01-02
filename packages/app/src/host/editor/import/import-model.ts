import type { ConfirmResult, DocxReview, ImportBlock, ImportPreview, PreviewResult } from "../../../../../../src/client/import.ts";

import { importHostHr as t } from "./messages.hr";
import { ipynbHr } from "./ipynb/messages.hr";
import { parseIpynb } from "./ipynb/parse";
import { notebookToBlocks, type IpynbBlock } from "./ipynb/to-blocks";

/** The import dialog as a small state machine: file → preview → confirmed, never text before the student confirms. */
export type ImportState =
  | { step: "choose"; error?: string }
  | { step: "reading" }
  | { step: "preview"; preview: ImportPreview; error?: string }
  | { step: "confirming"; preview: ImportPreview }
  | { step: "notebook"; fileName: string; blocks: IpynbBlock[]; discarded: number; error?: string; busy?: true }
  | { step: "done"; words: number };

export const START: ImportState = { step: "choose" };

export function afterPreview(result: PreviewResult): ImportState {
  if (result.kind === "preview") return { step: "preview", preview: result.preview };
  if (result.kind === "refused") return { step: "choose", error: t.refused[result.reason] };
  return { step: "choose", error: t[result.kind] };
}

export function afterConfirm(state: ImportState, result: ConfirmResult): ImportState {
  if (state.step !== "confirming") return state;
  if (result.kind === "confirmed") return { step: "done", words: state.preview.words };
  if (result.kind === "expired" || result.kind === "changed") return { step: "choose", error: t[result.kind] };
  return { step: "preview", preview: state.preview, error: t[result.kind] };
}

type ReviewNode = DocxReview["content"]["nodes"][number];
type ReviewList = Extract<ReviewNode, { type: "bulletItem" | "orderedItem" }>;

/** Neighbouring underlined runs are one underlined part: Word splits a run wherever another property changes. */
const underlinedParts = (node: Extract<ReviewNode, { children: unknown }>) =>
  node.children.filter((child, at, all) => isUnderlined(child) && !isUnderlined(all[at - 1])).length;
const isUnderlined = (child: { type: string; marks?: readonly unknown[] } | undefined) =>
  child?.type === "text" && child.marks?.includes("underline") === true;

export function summarizeDocxReview({ content, omitted }: DocxReview) {
  const present = { heading: 0, footnote: 0, table: 0, paragraph: 0, bulletItem: 0, orderedItem: 0, quote: 0, underline: 0, formula: 0, image: 0, citation: 0 };
  const lists: ReviewList[] = [];
  for (const node of content.nodes as readonly ReviewNode[]) {
    if (node.type === "horizontalRule") continue;
    present[node.type] += 1;
    if (!("children" in node)) continue;
    present.footnote += node.children.filter((child) => child.type === "footnote").length;
    present.formula += node.children.filter((child) => child.type === "inlineFormula").length;
    present.citation += node.children.filter((child) => child.type === "citation").length;
    present.underline += underlinedParts(node);
    if (node.type === "bulletItem" || node.type === "orderedItem") lists.push(node);
  }
  return { present, omitted, lists: listFacts(lists) };
}

/** What the file says of its lists beyond the usual markers: the deepest level (from 1), the other markers and the numbers they start from. */
function listFacts(items: readonly ReviewList[]) {
  const styles = new Set<NonNullable<Extract<ReviewList, { listStyle?: unknown }>["listStyle"]>>();
  const starts: number[] = [];
  let levels = 0;
  for (const item of items) {
    levels = Math.max(levels, ("level" in item ? item.level ?? 0 : 0) + 1);
    if ("listStyle" in item && item.listStyle !== undefined) styles.add(item.listStyle);
    if ("start" in item && item.start !== undefined) starts.push(item.start);
  }
  return { levels, styles: [...styles], starts };
}

/** What of this file the import cannot save yet, by name; the v4 review keeps its own sentence. */
export function notSaved(review: DocxReview): (keyof typeof t.docxReview.notSavedNames)[] {
  if (review.content.schemaVersion !== 5) return [];
  const { present, omitted, lists } = summarizeDocxReview(review);
  const lost = {
    underline: present.underline > 0,
    formula: present.formula > 0,
    lists: present.orderedItem > 0 || lists.levels > 1 || lists.styles.length > 0,
    image: present.image > 0 || omitted.some(({ omittedKind }) => omittedKind === "image"),
  };
  return (Object.keys(lost) as (keyof typeof lost)[]).filter((kind) => lost[kind]);
}

type LostFormat = keyof typeof t.docxReview.formatNames;

/**
 * What of the look of the file the review says is left out, in the order of the names. Characters of a symbol font,
 * gone or left without their font, change what is read, and hidden text
 * enters the work as ordinary text, so both stand apart; a kind without a name here is counted, never dropped.
 */
export function lostFormatting(found: DocxReview["formattingOmitted"] = []) {
  const counts = new Map<LostFormat | "other" | "symbol" | "hiddenText", number>();
  for (const { kind, count } of found) {
    const name = kind === "symbol" || kind === "hiddenText" ? kind : Object.hasOwn(t.docxReview.formatNames, kind) ? kind as LostFormat : "other";
    counts.set(name, (counts.get(name) ?? 0) + count);
  }
  const named = (Object.keys(t.docxReview.formatNames) as LostFormat[]).map((kind) => [t.docxReview.formatNames[kind], counts.get(kind) ?? 0] as const);
  return {
    symbols: counts.get("symbol") ?? 0,
    hidden: counts.get("hiddenText") ?? 0,
    formats: [...named, [t.docxReview.otherFormat, counts.get("other") ?? 0] as const].filter(([, count]) => count > 0),
  };
}

/** The kind of `formattingOmitted` a mark of the content is; underlining has a row of its own, and `imported` is no look. */
const MARK_KINDS = new Map<string, string | null>([
  ["bold", null], ["italic", null], ["underline", null], ["imported", null], ["strike", "strikethrough"], ["sup", "superscript"],
  ["sub", "subscript"], ["smallCaps", "caps"], ["textColor", "color"],
]);
const markKinds = (child: { type: string; marks?: readonly unknown[] } | undefined): Set<string> => new Set(
  (child?.type === "text" ? child.marks ?? [] : []).flatMap((mark) => {
    const name = typeof mark === "string" ? mark : String((mark as { type?: unknown }).type);
    const kind = MARK_KINDS.has(name) ? MARK_KINDS.get(name)! : name;
    return kind === null ? [] : [kind];
  }));

/**
 * The look the review does carry and the import still does not keep. The server leaves it out of `formattingOmitted`, so
 * without this the student would not be told. Counted as the server counts: neighbouring runs that share a look are one.
 */
export function carriedFormatting({ nodes }: DocxReview["content"]): { kind: string; count: number }[] {
  const counts = new Map<string, number>();
  const lose = (kind: string) => counts.set(kind, (counts.get(kind) ?? 0) + 1);
  for (const node of nodes as readonly ReviewNode[]) {
    if (node.type === "horizontalRule") lose("horizontalRule");
    if (!("children" in node)) continue;
    // The text of the import the student confirms has a space for both.
    for (const child of node.children) {
      if (child.type === "hardBreak") lose("lineBreak");
      else if (child.type === "text") for (let at = child.text.split("\t").length; at > 1; at -= 1) lose("tab");
    }
    let before = new Set<string>();
    for (const child of node.children) {
      if (child.type !== "text" || child.text.trim() === "") continue;
      const kinds = markKinds(child);
      for (const kind of kinds) if (!before.has(kind)) lose(kind);
      before = kinds;
    }
    if (!node.children.some((child) => child.type !== "text" || child.text.trim() !== "")) continue;
    if ("align" in node && node.align !== undefined && node.align !== "left") lose("alignment");
    if ("indent" in node && node.indent) lose("indent");
    for (const own of ["layout", "section", "definition"] as const) if (own in node && (node as Record<string, unknown>)[own] !== undefined) lose(own);
  }
  return [...counts].map(([kind, count]) => ({ kind, count }));
}

type EditorText = { type: "text"; text: string; marks?: { type: "bold" | "italic" }[] };
export type EditorBlock = { type: string; attrs?: { level: number }; content?: EditorText[] };

/** The previewed blocks as editor content; the editor gives them their own ids. */
export const editorContent = (blocks: readonly ImportBlock[]): EditorBlock[] => blocks.map((block) => {
  const content = block.children.filter((child) => child.text !== "").map(({ text, marks }): EditorText =>
    marks.length === 0 ? { type: "text", text } : { type: "text", text, marks: marks.map((type) => ({ type })) });
  return block.type === "heading" ? { type: "heading", attrs: { level: block.level }, content } : { type: block.type, content };
});

const IMPORTED = [{ type: "imported" }] as const;
const importedText = (text: string) => (text === "" ? [] : [{ type: "text", text, marks: IMPORTED }]);

/** A notebook read in the browser: the preview of its blocks, or a refusal back to the choose step. Nothing is run. */
export function afterNotebook(fileName: string, text: string): ImportState {
  const parsed = parseIpynb(text);
  if (parsed.kind === "refused") return { step: "choose", error: ipynbHr.refused[parsed.reason] };
  const { blocks, discarded } = notebookToBlocks(parsed.notebook);
  if (blocks.length === 0) return { step: "choose", error: ipynbHr.refused.empty };
  return { step: "notebook", fileName, blocks, discarded };
}

/** The notebook's blocks as editor content (schema v4), every text run carrying the `imported` mark. */
export const notebookContent = (blocks: readonly IpynbBlock[]) => blocks.map((block) =>
  block.type === "codeBlock" ? { type: "codeBlock", attrs: { language: block.language, caption: block.caption }, content: importedText(block.text) }
    : block.type === "heading" ? { type: "heading", attrs: { level: block.level }, content: importedText(block.text) }
      : { type: "paragraph", content: importedText(block.text) });
