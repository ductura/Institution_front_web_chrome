// PRIKAZ-RADA-GRAF: the structure of the work, the headings of the text on screen in their order and level, as the
// teacher view on the public page shows it. Pure; reads only the document the live reader already holds.
export type OutlineEntry = { readonly id: string; readonly level: 1 | 2 | 3; readonly text: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const textOf = (node: Record<string, unknown>): string =>
  Array.isArray(node.children)
    ? node.children.map((c) => (isRecord(c) && c.type === "text" && typeof c.text === "string" ? c.text : isRecord(c) ? textOf(c) : "")).join("")
    : "";

/** A chapter of "Sadržaj rada": the heading, its number ("2", "2.1") and the comments placed under it (null: none). */
export type Chapter = OutlineEntry & { readonly number: string; readonly count: number | null };

/**
 * NAST-1: the chapters with their numbers, and how many of the given comment blocks lie under each heading. A block belongs
 * to the nearest heading at or before it; one before the first heading (or not in the text) is counted in `unplaced` only.
 * Pure; the comments are the ones the page already holds.
 */
export function chaptersOf(document: unknown, outline: readonly OutlineEntry[], blockIds: readonly (string | null)[]): { chapters: readonly Chapter[]; unplaced: number } {
  const order: string[] = [];
  if (isRecord(document) && Array.isArray(document.nodes)) {
    const walk = (nodes: readonly unknown[]): void => {
      for (const node of nodes) {
        if (!isRecord(node)) continue;
        if (typeof node.id === "string") order.push(node.id);
        if (Array.isArray(node.children)) walk(node.children as readonly unknown[]);
      }
    };
    walk(document.nodes as readonly unknown[]);
  }
  const position = new Map(order.map((id, i) => [id, i] as const));
  const starts = outline.map((e) => position.get(e.id) ?? -1);
  const counts = new Map<string, number>();
  let unplaced = 0;
  for (const id of blockIds) {
    const at = id === null ? undefined : position.get(id); // a comment without an anchor is counted in the total only
    let owner = -1;
    if (at !== undefined) starts.forEach((s, i) => { if (s >= 0 && s <= at) owner = i; });
    const entry = owner < 0 ? undefined : outline[owner];
    if (entry === undefined) unplaced += 1;
    else counts.set(entry.id, (counts.get(entry.id) ?? 0) + 1);
  }
  const level = [0, 0, 0];
  const chapters = outline.map((e) => {
    level[e.level - 1] = (level[e.level - 1] ?? 0) + 1;
    for (let l = e.level; l < 3; l += 1) level[l] = 0;
    const number = level.slice(0, e.level).map((n) => Math.max(n, 1)).join(".");
    return { ...e, number, count: counts.get(e.id) ?? null };
  });
  return { chapters, unplaced };
}

/** NAST-1: the text of the heading a block lies under (the card header shows it); null when the block is before the first heading or unknown. */
export function chapterTitleOf(document: unknown, outline: readonly OutlineEntry[], blockId: string | null): string | null {
  if (blockId === null) return null;
  const owner = chaptersOf(document, outline, [blockId]).chapters.find((c) => c.count !== null);
  return owner?.text ?? null;
}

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
