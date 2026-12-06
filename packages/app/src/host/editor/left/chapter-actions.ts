import type { Editor } from "@tiptap/core";

/** Where a heading's subtree ends: the next heading of the same or a higher rank, else the end of the document. */
export function subtreeEnd(editor: Editor, from: number, level: number): number {
  let end = editor.state.doc.content.size;
  let found = false;
  editor.state.doc.forEach((node, offset) => {
    if (!found && offset > from && node.type.name === "heading" && Number(node.attrs.level) <= level) { end = offset; found = true; }
  });
  return end;
}

/** Prototype `hSub`: an empty heading one rank below the chapter, after its last line, with the cursor in it. */
export function addSubheading(editor: Editor, from: number, level: number): void {
  const end = subtreeEnd(editor, from, level);
  editor.chain().insertContentAt(end, { type: "heading", attrs: { level: Math.min(3, level + 1) } }).setTextSelection(end + 1).focus().run();
}
