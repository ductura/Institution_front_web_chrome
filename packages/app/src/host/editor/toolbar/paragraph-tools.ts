import type { Editor } from "@tiptap/core";
import { Fragment, type Node } from "@tiptap/pm/model";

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
  editor.view.dispatch(tr);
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

export function selectionToQuote(editor: Editor) {
  const current = currentParagraph(editor);
  const quote = editor.schema.nodes.quote;
  const { from, to, empty } = editor.state.selection;
  if (!current || !quote || empty) return false;
  const nodes: Node[] = [];
  current.node.content.cut(from - current.from, to - current.from).forEach((node) => nodes.push(node));
  const removeQuote = (index: number, pattern: RegExp) => {
    const node = nodes[index];
    if (!node?.isText || !node.text) return;
    const text = node.text.replace(pattern, "");
    if (text) nodes[index] = editor.schema.text(text, node.marks);
    else nodes.splice(index, 1);
  };
  removeQuote(0, /^\s*[„"“]/u);
  removeQuote(nodes.length - 1, /[”"](\s*)$/u);
  const content = Fragment.from(nodes);
  if (!content.size || !quote.validContent(content)) return false;

  const tr = editor.state.tr.delete(from, to);
  const after = tr.mapping.map(current.pos + current.node.nodeSize);
  const selected = quote.create({ nodeId: crypto.randomUUID() }, content);
  editor.view.dispatch(tr.insert(after, selected).scrollIntoView());
  editor.commands.focus();
  return true;
}

export function quoteToParagraph(editor: Editor) {
  const { $from } = editor.state.selection;
  const paragraph = editor.schema.nodes.paragraph;
  if (!editor.isEditable || $from.depth !== 1 || $from.parent.type.name !== "quote" || !paragraph) return false;
  const node = $from.parent;
  const content = Fragment.from(editor.schema.text("„")).append(node.content).append(Fragment.from(editor.schema.text("”")));
  if (!paragraph.validContent(content)) return false;
  editor.view.dispatch(editor.state.tr.replaceWith($from.before(), $from.after(), paragraph.create(node.attrs, content)).scrollIntoView());
  editor.commands.focus();
  return true;
}
