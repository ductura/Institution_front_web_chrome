import type { Fragment as PmFragment, Slice as PmSlice } from "@tiptap/pm/model";
import { ReplaceStep, type Transform } from "@tiptap/pm/transform";

/**
 * Enter at `at`, as `tr.split(at, 1, [{ type: paragraph, attrs: { nodeId: null } }])` makes it, then the identifier of the new
 * paragraph. The step is built from the classes of the document's own copy of prosemirror-model: `tr.split` of the transform
 * package in src/client works with another copy of it, and that one cannot take the node types of the root schema.
 */
export function splitWith(tr: Transform, at: number, nodeId: string | null): void {
  const Slice = tr.doc.slice(0, 0).constructor as typeof PmSlice;
  const Fragment = tr.doc.content.constructor as typeof PmFragment;
  const parent = tr.doc.resolve(at).parent;
  const fresh = parent.type.create({ ...parent.attrs, nodeId });
  tr.step(new ReplaceStep(at, at, new Slice(Fragment.from([parent.copy(), fresh]), 1, 1), true));
}

/** The same, the identifier set by a step of its own after the split. */
export function enterAt(tr: Transform, at: number, nodeId: string): void {
  splitWith(tr, at, null);
  tr.setNodeAttribute(at + 1, "nodeId", nodeId);
}
