/**
 * An optional attribute a mark does not have is absent from a step, never `null` (contract v4 §9: the server refuses
 * `sourceId: null` of `paste` with `invalid_mark`, for good). ProseMirror writes every attribute with its default, so
 * a step passes `withoutEmptyMarkAttrs` before it is stored and `withMarkDefaults` before ProseMirror compares it.
 * Blocks are not touched: their absent fields are `null` in a slice.
 */
import type { Schema } from "@tiptap/pm/model";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

function each(items: readonly unknown[], change: (item: unknown) => unknown): readonly unknown[] {
  const next = items.map(change);
  return next.some((item, i) => item !== items[i]) ? next : items;
}

/** `step` with every mark of its slice and its own mark changed; the same object when none changes. */
function mapMarks<T extends Json>(step: T, change: (mark: unknown) => unknown): T {
  const ofNode = (node: unknown): unknown => {
    if (!isObject(node)) return node;
    const marks = Array.isArray(node.marks) ? each(node.marks, change) : node.marks;
    const content = Array.isArray(node.content) ? each(node.content, ofNode) : node.content;
    return marks === node.marks && content === node.content
      ? node
      : { ...node, ...(marks !== undefined && { marks }), ...(content !== undefined && { content }) };
  };
  const slice = ofNode(step.slice);
  const mark = change(step.mark);
  if (slice === step.slice && mark === step.mark) return step;
  return { ...step, ...(slice !== undefined && { slice }), ...(mark !== undefined && { mark }) };
}

/** `step` with no `null` attribute on any mark. */
export function withoutEmptyMarkAttrs<T extends Json>(step: T): T {
  return mapMarks(step, (mark) => {
    if (!isObject(mark) || !isObject(mark.attrs) || !Object.values(mark.attrs).includes(null)) return mark;
    return { ...mark, attrs: Object.fromEntries(Object.entries(mark.attrs).filter(([, value]) => value !== null)) };
  });
}

/** `step` with `null` for every optional attribute a mark leaves out, as the marks of `schema` hold it. */
export function withMarkDefaults<T extends Json>(schema: Schema, step: T): T {
  return mapMarks(step, (mark) => {
    if (!isObject(mark) || !isObject(mark.attrs) || typeof mark.type !== "string") return mark;
    const attrs = mark.attrs;
    const absent = Object.entries(schema.marks[mark.type]?.spec.attrs ?? {})
      .filter(([name, spec]) => spec.default === null && !Object.hasOwn(attrs, name));
    return absent.length === 0 ? mark : { ...mark, attrs: { ...attrs, ...Object.fromEntries(absent.map(([name]) => [name, null])) } };
  });
}
