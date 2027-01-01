/**
 * ED-POB-117: the named paragraph styles of a Word file (document v5 §2.24). As with its citations, the text that enters
 * the work is that of the import the student confirms; the review only says which paragraph had which style. A style is
 * given only where the two read the same paragraph. Pure.
 */
import type { DocxReview, ImportBlock } from "@/client/import";
import { MAX_PARAGRAPH_STYLES, type ParagraphStyle } from "../../../../../editor-core/src/document/document/schema";
import { validateParagraphStyles } from "../../../../../editor-core/src/document/document/validate-paragraph-styles-v5";

const compact = (text: string) => text.normalize("NFC").replace(/[\s\u00ad]+/gu, "");

/** The styles of the file by the index of the previewed paragraph. Paragraphs that read the same pair up in their order. */
export function placeStyles(blocks: readonly ImportBlock[], content: DocxReview["content"]): ReadonlyMap<number, string> {
  const inFile = new Map<string, (string | undefined)[]>();
  for (const node of content.nodes) {
    if (node.type !== "paragraph") continue;
    // A paragraph with a citation shows it differently in the two readings, so it is never paired.
    const text = compact(node.children.map((child) => child.type === "text" ? child.text : "\u0000").join(""));
    const style = "style" in node ? node.style : undefined;
    inFile.set(text, [...inFile.get(text) ?? [], style]);
  }
  const shown = new Map<string, number[]>();
  blocks.forEach((block, index) => {
    if (block.type !== "paragraph") return;
    const text = compact(block.children.map(({ text }) => text).join(""));
    if (text !== "") shown.set(text, [...shown.get(text) ?? [], index]);
  });
  const placed = new Map<number, string>();
  for (const [text, indexes] of shown) {
    const styles = inFile.get(text);
    if (styles?.length !== indexes.length) continue;
    indexes.forEach((index, n) => { const style = styles[n]; if (style !== undefined) placed.set(index, style); });
  }
  return placed;
}

// The same key as the format check, so a name the format takes for a duplicate is never added (§2.24).
const nameKey = (name: string) => name.normalize("NFC").toLowerCase();

/**
 * The styles the work holds after the import, and the id each style of the file is written as. A style the work already
 * has, by id or by name, stays as the student has it. One that cannot be added (the list is full or it is not valid) is
 * left out, and its paragraphs enter without a style.
 */
export function mergeStyles(own: readonly ParagraphStyle[], incoming: readonly unknown[], used: ReadonlySet<string>) {
  const list = [...own];
  const target = new Map<string, string>();
  for (const raw of incoming) {
    const style = validateParagraphStyles([raw], [])?.[0];
    if (!style || !used.has(style.id)) continue;
    const held = list.find(({ id }) => id === style.id) ?? list.find(({ name }) => nameKey(name) === nameKey(style.name));
    if (held) target.set(style.id, held.id);
    else if (list.length < MAX_PARAGRAPH_STYLES) {
      list.push(style);
      target.set(style.id, style.id);
    }
  }
  return { list: list.length > own.length ? list : undefined, target };
}

type Block = { type: string; attrs?: object };

/** The content with the styles of the file written on its paragraphs, and the new list of styles when it grew. */
export function styledContent<T extends Block>(
  content: readonly T[], blocks: readonly ImportBlock[], review: DocxReview["content"] | undefined,
  own: readonly ParagraphStyle[] | undefined,
): { content: T[]; paragraphStyles?: ParagraphStyle[] } {
  const incoming = review?.schemaVersion === 5 ? (review as { paragraphStyles?: readonly unknown[] }).paragraphStyles : undefined;
  if (!review || !incoming?.length || !own) return { content: [...content] };
  const placed = placeStyles(blocks, review);
  const { list, target } = mergeStyles(own, incoming, new Set(placed.values()));
  return {
    content: content.map((block, index) => {
      const style = target.get(placed.get(index) ?? "");
      return style === undefined ? block : { ...block, attrs: { ...block.attrs, style } };
    }),
    ...(list && { paragraphStyles: list }),
  };
}
