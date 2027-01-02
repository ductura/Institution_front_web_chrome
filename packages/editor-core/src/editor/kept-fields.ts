/**
 * Fields of document v5 that the editor keeps but does not set (`appendix` and
 * `unnumbered` of a heading, the highlights, origin and role of a code block, the group, usage
 * right, scale and marks of an image, the lines, note and formulas of a table, the form of a cross
 * reference, the id of a footnote, the words of an index entry). ProseMirror writes every
 * attribute, so an absent one is left out of the recorded steps and of the
 * removed ranges: a work without these fields is recorded byte for byte as by a
 * schema that does not know them.
 */
type Json = { type?: unknown; attrs?: Record<string, unknown>; content?: unknown; marks?: unknown };

/** By node type; the fields of one group are written together or not at all. */
export const KEPT_ATTRS: Readonly<Record<string, readonly (readonly string[])[]>> = {
  heading: [["appendix"], ["unnumbered"]],
  codeBlock: [["highlightLines", "origin", "role"]],
  image: [["group"], ["usageRight"], ["license"], ["scale", "annotations"]],
  table: [["lineStyle", "note"], ["cellFormulas"], ["columnFormats"], ["slantedHeaders"]],
  crossReference: [["form"]],
  footnote: [["id"]],
};
export const INDEX_TERM_ATTRS = ["term", "sub", "see", "seeAlso"] as const;

export const keptNames = (type: string): string[] => (KEPT_ATTRS[type] ?? []).flat();

/** The JSON of a removed range without the groups no node of the range has a value in. */
export function withoutUnusedKeptAttrs(slice: unknown): unknown {
  const used = new Set<readonly string[]>();
  const groupsOf = (node: Json) => (typeof node.type === "string" && node.attrs ? KEPT_ATTRS[node.type] ?? [] : []);
  const read = (node: Json) => {
    for (const group of groupsOf(node)) if (group.some((name) => node.attrs![name] != null)) used.add(group);
    if (Array.isArray(node.content)) (node.content as Json[]).forEach(read);
  };
  // A copy: ProseMirror's JSON holds the attributes of the document itself.
  const copy = (node: Json): Json => {
    const unused = groupsOf(node).filter((group) => !used.has(group)).flat();
    return {
      ...node,
      ...(unused.length > 0 ? { attrs: Object.fromEntries(Object.entries(node.attrs!).filter(([name]) => !unused.includes(name))) } : {}),
      ...(Array.isArray(node.content) ? { content: (node.content as Json[]).map(copy) } : {}),
    };
  };
  if (typeof slice !== "object" || slice === null) return slice;
  read(slice as Json);
  return copy(slice as Json);
}

/** The attributes with the marks of a chapter the heading may no longer have taken off, or `null` if all fit. */
export function misplacedChapterMarks(attrs: Readonly<Record<string, unknown>>): Record<string, null> | null {
  const off: Record<string, null> = {};
  if (attrs.level !== 1 && attrs.appendix != null) off.appendix = null;
  // v5 §2.36: a chapter is never both an appendix and without a number.
  if ((attrs.level !== 1 || attrs.appendix != null) && attrs.unnumbered != null) off.unnumbered = null;
  return Object.keys(off).length > 0 ? off : null;
}

/**
 * A slice about to be recorded: a heading that stops being a chapter, or becomes
 * an appendix, loses the marks that no longer fit in the same step, or the step
 * would be refused.
 */
export function withoutMisplacedAppendix(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutMisplacedAppendix);
  if (typeof value !== "object" || value === null) return value;
  const node = value as Json;
  const off = node.type === "heading" && node.attrs ? misplacedChapterMarks(node.attrs) : null;
  if (off) return { ...node, attrs: { ...node.attrs, ...off } };
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutMisplacedAppendix(item)]));
}

type Attributes = Readonly<Record<string, unknown>>;

/** The same lines in another order: a reference of a formula would then name another place. */
function moved(before: readonly string[], after: readonly string[]): boolean {
  return before.join("\n") !== after.join("\n") && [...before].sort().join("\n") === [...after].sort().join("\n");
}

/**
 * `next` attributes of a changed table with the formulas that still hold. A
 * formula names cells by their place and nothing rewrites it yet, so all go
 * once rows or columns are added, removed or moved, or cells are merged. A cell
 * whose text changed loses its own: the author's text wins over the formula.
 */
export function withKeptFormulas<T extends Attributes>(before: Attributes, next: T): T {
  const formulas = before.cellFormulas as readonly { row: number; column: number }[] | null | undefined;
  if (!formulas) return next;
  const old = before.rows as readonly (readonly string[])[];
  const rows = next.rows as readonly (readonly string[])[];
  const merges = (attrs: Attributes) => JSON.stringify((attrs.merges as unknown[] | null)?.length ? attrs.merges : null);
  const columns = (grid: typeof rows) => grid[0]!.map((_, column) => JSON.stringify(grid.map((row) => row[column])));
  const lines = (grid: typeof rows) => grid.map((row) => JSON.stringify(row));
  const reshaped = old.length !== rows.length || old[0]!.length !== rows[0]!.length || merges(before) !== merges(next) ||
    moved(lines(old), lines(rows)) || moved(columns(old), columns(rows));
  const kept = reshaped ? [] : formulas.filter(({ row, column }) => old[row]![column] === rows[row]![column]);
  return kept.length === formulas.length ? next : { ...next, cellFormulas: kept.length > 0 ? kept : null };
}
