/**
 * Fields of document v5 that the editor keeps but does not set (`appendix` of a
 * heading, the highlights, origin and role of a code block, the group, usage
 * right, scale and marks of an image, the lines and note of a table, the words of an index entry). ProseMirror writes every
 * attribute, so an absent one is left out of the recorded steps and of the
 * removed ranges: a work without these fields is recorded byte for byte as by a
 * schema that does not know them.
 */
type Json = { type?: unknown; attrs?: Record<string, unknown>; content?: unknown; marks?: unknown };

/** By block type; the fields of one group are written together or not at all. */
export const KEPT_ATTRS: Readonly<Record<string, readonly (readonly string[])[]>> = {
  heading: [["appendix"]],
  codeBlock: [["highlightLines", "origin", "role"]],
  image: [["group"], ["usageRight"], ["license"], ["scale", "annotations"]],
  table: [["lineStyle", "note"]],
};
export const INDEX_TERM_ATTRS = ["term", "sub", "see", "seeAlso"] as const;

export const keptNames = (type: string): string[] => (KEPT_ATTRS[type] ?? []).flat();

/** The JSON of a removed range without the groups no block of the range has a value in. */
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

/**
 * A slice about to be recorded: a heading that stops being a chapter stops
 * being an appendix in the same step, or the step would be refused.
 */
export function withoutMisplacedAppendix(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutMisplacedAppendix);
  if (typeof value !== "object" || value === null) return value;
  const node = value as Json;
  if (node.type === "heading" && node.attrs?.appendix != null && node.attrs.level !== 1) {
    return { ...node, attrs: { ...node.attrs, appendix: null } };
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutMisplacedAppendix(item)]));
}
