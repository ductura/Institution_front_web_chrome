import type { Editor } from "@tiptap/core";
import { Fragment, type Node } from "@tiptap/pm/model";

import { asCarry } from "@/components/editor/origin/origin-tracker";

export function currentParagraph(editor: Editor | null) {
  if (!editor || editor.isDestroyed || !editor.isEditable) return null;
  const { $from, $to } = editor.state.selection;
  if ($from.depth !== 1 || !$from.sameParent($to) || $from.parent.type.name !== "paragraph") return null;
  return { node: $from.parent, pos: $from.before(), from: $from.start(), to: $from.end() };
}

/** The paragraphs with text that the selection covers; none when it also covers another kind of block. */
function variantTargets(editor: Editor) {
  if (editor.isDestroyed || !editor.isEditable) return [];
  const { from, to, empty } = editor.state.selection;
  const found: { node: Node; pos: number }[] = [];
  let other = false;
  editor.state.doc.forEach((node, pos) => {
    // A selection that only touches the edge of a block does not cover it.
    const covered = empty ? from > pos && from < pos + node.nodeSize : from < pos + node.nodeSize - 1 && to > pos + 1;
    if (!covered) return;
    if (node.type.name !== "paragraph" || !Object.hasOwn(node.attrs, "variantGroup")) other = true;
    else if (node.textContent.trim()) found.push({ node, pos });
  });
  return other ? [] : found;
}

/**
 * Puts a second version below every selected paragraph. Each pair has its own group, so the student compares
 * them in place and keeps one version per paragraph.
 */
export function addParagraphVariant(editor: Editor) {
  const targets = variantTargets(editor);
  if (!targets.length) return false;
  const tr = editor.state.tr;
  const carried: { from: number; to: number; at: number }[] = [];
  let added = 0;
  for (const { node, pos } of targets) {
    const attrs = { ...node.attrs, variantGroup: node.attrs.variantGroup ?? crypto.randomUUID() };
    const here = pos + added;
    tr.setNodeMarkup(here, undefined, attrs)
      .insert(here + node.nodeSize, node.type.create({ ...attrs, nodeId: crypto.randomUUID() }, node.content));
    // The variant is a copy of the paragraph: its text keeps the kinds of the original (ORIG-PREMJESTI-WEB).
    carried.push({ from: pos + 1, to: pos + 1 + node.content.size, at: here + node.nodeSize + 1 });
    added += node.nodeSize;
  }
  editor.view.dispatch(asCarry(tr, carried));
  return true;
}

export function keepParagraphVariant(editor: Editor) {
  const current = currentParagraph(editor);
  const group = current?.node.attrs.variantGroup;
  if (!current || typeof group !== "string") return false;
  const { node, pos } = current;
  const others: { from: number; to: number }[] = [];
  editor.state.doc.forEach((sibling, offset) => {
    if (offset !== pos && sibling.attrs.variantGroup === group) others.push({ from: offset, to: offset + sibling.nodeSize });
  });
  const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, variantGroup: null });
  for (const { from, to } of others.reverse()) tr.delete(from, to);
  editor.view.dispatch(tr);
  return true;
}

export function quoteToParagraph(editor: Editor) {
  const { $from } = editor.state.selection;
  const paragraph = editor.schema.nodes.paragraph;
  if (!editor.isEditable || $from.depth !== 1 || $from.parent.type.name !== "quote" || !paragraph) return false;
  const node = $from.parent;
  const content = Fragment.from(editor.schema.text("„")).append(node.content).append(Fragment.from(editor.schema.text("”")));
  if (!paragraph.validContent(content)) return false;
  const tr = editor.state.tr.replaceWith($from.before(), $from.after(), paragraph.create(node.attrs, content));
  // The quote's text stays the same text inside its new quotation marks (ORIG-PREMJESTI-WEB).
  const moved = [{ from: $from.start(), to: $from.end(), at: $from.before() + 2 }];
  editor.view.dispatch(asCarry(tr, moved).scrollIntoView());
  editor.commands.focus();
  return true;
}
