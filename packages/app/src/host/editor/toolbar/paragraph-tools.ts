import type { Editor } from "@tiptap/core";
import { Fragment } from "@tiptap/pm/model";

import { asCarry } from "@/components/editor/origin/origin-tracker";

export function currentParagraph(editor: Editor | null) {
  if (!editor || editor.isDestroyed || !editor.isEditable) return null;
  const { $from, $to } = editor.state.selection;
  if ($from.depth !== 1 || !$from.sameParent($to) || $from.parent.type.name !== "paragraph") return null;
  return { node: $from.parent, pos: $from.before(), from: $from.start(), to: $from.end() };
}

export function addParagraphVariant(editor: Editor) {
  const current = currentParagraph(editor);
  if (!current || !current.node.textContent.trim() || !Object.hasOwn(current.node.attrs, "variantGroup")) return false;
  const { node, pos } = current;
  const group = node.attrs.variantGroup ?? crypto.randomUUID();
  const attrs = { ...node.attrs, variantGroup: group };
  const tr = editor.state.tr.setNodeMarkup(pos, undefined, attrs)
    .insert(pos + node.nodeSize, node.type.create({ ...attrs, nodeId: crypto.randomUUID() }, node.content));
  // The variant is a copy of the paragraph: its text keeps the kinds of the original (ORIG-PREMJESTI-WEB).
  editor.view.dispatch(asCarry(tr, [{ from: pos + 1, to: pos + 1 + node.content.size, at: pos + node.nodeSize + 1 }]));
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
