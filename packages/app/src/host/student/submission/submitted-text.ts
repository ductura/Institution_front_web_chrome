// The blocks of a submitted canonical document for the read-only view, keeping what the text carries: headings with
// their level, bullet items, quotes and the bold, italic, superscript and subscript marks. Anything else is shown as
// plain text of its block, never dropped silently and never invented.
import { breakAsText } from "@/domain/document";
import { bulletMarker, listLevelOf, orderedListNumbers } from "../../../../../editor-core/src/lists/numbering";

export type SubmittedRun = { readonly text: string; readonly bold: boolean; readonly italic: boolean; readonly sup: boolean; readonly sub: boolean };
export type SubmittedBlock = {
  readonly id: string;
  readonly kind: "heading" | "paragraph" | "bullet" | "quote";
  readonly level: number;
  readonly runs: readonly SubmittedRun[];
  /** v5 only (ED-OGL-POPISI): the list level (1 to 8) of a list item and the number of a numbered one. */
  readonly listLevel?: number;
  readonly number?: string;
  readonly bullet?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

function markNames(marks: unknown): ReadonlySet<string> {
  const out = new Set<string>();
  if (!Array.isArray(marks)) return out;
  for (const mark of marks) {
    if (typeof mark === "string") out.add(mark);
    else if (isRecord(mark) && typeof mark.type === "string") out.add(mark.type);
  }
  return out;
}

export function submittedBlocksOf(document: unknown): readonly SubmittedBlock[] | null {
  if (!isRecord(document) || !Array.isArray(document.nodes)) return null;
  const out: SubmittedBlock[] = [];
  const v5 = document.schemaVersion === 5;
  const top = document.nodes as readonly unknown[];
  const numbers = v5 ? orderedListNumbers(top.map((node) => (isRecord(node) ? { type: String(node.type), level: node.level, start: node.start, listStyle: node.listStyle } : { type: "" })), { levels: true }) : [];
  const numberOf = new Map<unknown, string>();
  top.forEach((node, i) => { if (numbers[i]) numberOf.set(node, numbers[i]!); });
  const walk = (nodes: readonly unknown[]): void => {
    for (const node of nodes) {
      if (!isRecord(node) || !Array.isArray(node.children)) continue;
      const children = node.children as readonly unknown[];
      if (children.some((child) => isRecord(child) && Array.isArray(child.children))) { walk(children); continue; }
      if (typeof node.id !== "string") continue;
      const runs: SubmittedRun[] = [];
      for (const raw of children) {
        const child: unknown = isRecord(raw) ? breakAsText(raw) : raw;
        if (!isRecord(child) || child.type !== "text" || typeof child.text !== "string" || child.text === "") continue;
        const names = markNames(child.marks);
        runs.push({ text: child.text, bold: names.has("bold"), italic: names.has("italic"), sup: names.has("sup"), sub: names.has("sub") });
      }
      const kind = node.type === "heading" ? "heading" : node.type === "bulletItem" ? "bullet" : node.type === "quote" ? "quote" : "paragraph";
      const level = typeof node.level === "number" && node.level >= 1 && node.level <= 6 ? node.level : 1;
      const isItem = node.type === "bulletItem" || node.type === "orderedItem";
      const listLevel = v5 && isItem ? listLevelOf(node.level) : 0;
      const number = numberOf.get(node);
      const bullet = v5 && node.type === "bulletItem" && bulletMarker(node.listStyle, node.level);
      out.push({ id: node.id, kind, level, runs, ...(bullet && { bullet }), ...(listLevel ? { listLevel } : {}), ...(number ? { number } : {}) });
    }
  };
  walk(document.nodes as readonly unknown[]);
  return out;
}

export function wordsOf(blocks: readonly SubmittedBlock[]): number {
  let n = 0;
  for (const block of blocks) {
    const text = block.runs.map((run) => run.text).join("").trim();
    if (text !== "") n += text.split(/\s+/).length;
  }
  return n;
}
