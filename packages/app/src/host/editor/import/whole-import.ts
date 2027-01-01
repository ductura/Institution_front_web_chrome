/**
 * ED-POB-62: the content of a Word file as the server prepared it, with its tables, pictures, formulas, footnotes, lists
 * and marks, made ready for the editor. What the editor of this version does not hold is taken out and counted, so the
 * student is told. Pure.
 */
import type { DocxReview, WholeImport } from "@/client/import";
import type { CanonicalDocumentV5, ParagraphStyle } from "../../../../../editor-core/src/document/document/schema";
import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4";
import { canonicalToTiptapV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { mergeStyles } from "./word-styles";

type Raw = Record<string, unknown>;
/** What the editor does not hold yet, as kinds of `formattingOmitted`. */
export type NotHeld = { kind: "horizontalRule" | "tabStops"; count: number }[];

const withoutTabStops = <T extends object>(item: T): T => {
  const { layout, ...rest } = item as { layout?: Raw };
  if (layout === undefined || !("tabStops" in layout)) return item;
  const { tabStops: _, ...kept } = layout;
  return { ...rest, ...(Object.keys(kept).length > 0 && { layout: kept }) } as T;
};
const hasTabStops = (item: object) => ((item as { layout?: Raw }).layout?.tabStops) !== undefined;

/** Counted for the preview, from the review of the same file. */
export function notHeld({ nodes }: DocxReview["content"]): NotHeld {
  const list = nodes as readonly { type: string }[];
  return ([["horizontalRule", list.filter(({ type }) => type === "horizontalRule").length], ["tabStops", list.filter(hasTabStops).length]] as const)
    .flatMap(([kind, count]) => count > 0 ? [{ kind, count }] : []);
}

/** The document the editor can hold, or null when even that is not one the work could be saved with. */
export function heldContent(content: WholeImport["content"]): CanonicalDocumentV5 | null {
  const { nodes, paragraphStyles, ...rest } = content as unknown as { nodes: { type: string }[]; paragraphStyles?: object[] };
  const kept = nodes.filter(({ type }) => type !== "horizontalRule").map(withoutTabStops);
  const outcome = validateDocumentV5({ ...rest, nodes: kept, ...(paragraphStyles && { paragraphStyles: paragraphStyles.map(withoutTabStops) }) });
  return outcome.ok && kept.length > 0 ? outcome.doc : null;
}

/** Citations anywhere in the content point at the sources the student settled on. */
function pointed(value: unknown, target: ReadonlyMap<string, string>): unknown {
  if (Array.isArray(value)) return value.map((item) => pointed(item, target));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, own]) =>
    [key, key === "sourceId" && typeof own === "string" ? target.get(own) ?? own : pointed(own, target)]));
}

/** Editor content of the whole file, and the list of paragraph styles of the work when it grew. */
export function wholeContent(held: CanonicalDocumentV5, target: ReadonlyMap<string, string>, own: readonly ParagraphStyle[]) {
  const used = new Set(held.nodes.flatMap((node) => node.type === "paragraph" && node.style !== undefined ? [node.style] : []));
  const styles = mergeStyles(own, held.paragraphStyles ?? [], used);
  const nodes = held.nodes.map((node) => {
    if (node.type !== "paragraph" || node.style === undefined) return node;
    const { style, ...rest } = node;
    const settled = styles.target.get(style);
    return settled === undefined ? rest : { ...rest, style: settled };
  });
  const { content } = canonicalToTiptapV5({ ...held, nodes: pointed(nodes, target) as CanonicalDocumentV5["nodes"] });
  return { content, ...(styles.list && { paragraphStyles: styles.list }) };
}

/** Comments of the file with the index of their block among the inserted ones. */
export const wholeComments = (comments: WholeImport["comments"], held: CanonicalDocumentV5) => comments.map(({ nodeId, quote, text, shortened }) => {
  const block = held.nodes.findIndex(({ id }) => id === nodeId);
  return { block: block < 0 ? null : block, quote, text, shortened };
});
