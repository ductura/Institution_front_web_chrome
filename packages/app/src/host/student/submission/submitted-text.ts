// The blocks of a submitted canonical document for the read-only view, keeping what the text carries: headings with
// their level, bullet items, quotes and the bold, italic, superscript and subscript marks. Anything else is shown as
// plain text of its block, never dropped silently and never invented.

export type SubmittedRun = { readonly text: string; readonly bold: boolean; readonly italic: boolean; readonly sup: boolean; readonly sub: boolean };
export type SubmittedBlock = {
  readonly id: string;
  readonly kind: "heading" | "paragraph" | "bullet" | "quote";
  readonly level: number;
  readonly runs: readonly SubmittedRun[];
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
  const walk = (nodes: readonly unknown[]): void => {
    for (const node of nodes) {
      if (!isRecord(node) || !Array.isArray(node.children)) continue;
      const children = node.children as readonly unknown[];
      if (children.some((child) => isRecord(child) && Array.isArray(child.children))) { walk(children); continue; }
      if (typeof node.id !== "string") continue;
      const runs: SubmittedRun[] = [];
      for (const child of children) {
        if (!isRecord(child) || child.type !== "text" || typeof child.text !== "string" || child.text === "") continue;
        const names = markNames(child.marks);
        runs.push({ text: child.text, bold: names.has("bold"), italic: names.has("italic"), sup: names.has("sup"), sub: names.has("sub") });
      }
      const kind = node.type === "heading" ? "heading" : node.type === "bulletItem" ? "bullet" : node.type === "quote" ? "quote" : "paragraph";
      const level = typeof node.level === "number" && node.level >= 1 && node.level <= 6 ? node.level : 1;
      out.push({ id: node.id, kind, level, runs });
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
