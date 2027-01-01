import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";

import { blockAtomToAttrs } from "../../../../../editor-core/src/editor/interop-v4";
import { validBlockAtom } from "../../../../../editor-core/src/editor/extensions-v4";
import { appChange } from "../../../../../../src/components/editor/origin/origin-tracker";
import { smithHr as t, smithMenuLabel } from "./messages.hr";

/** The picture and, under it, its steps as ordinary paragraphs, after the block the caret is in; one undo step. */
export function insertSmith(editor: Editor, stored: { attachmentId: string; attachmentSha256: string }, steps: readonly string[]): boolean {
  if (editor.isDestroyed || !editor.isEditable || !editor.schema.nodes.image) return false;
  const figure = validBlockAtom("image", { ...stored, title: smithMenuLabel, source: t.source, widthPercent: 90, align: "center", landscape: false });
  if (!figure) return false;
  const { $from, to } = editor.state.selection;
  const at = $from.depth ? $from.after(1) : to;
  const attrs = blockAtomToAttrs(figure);
  const before = editor.state.doc;
  editor.chain()
    .command(appChange())
    .command(({ tr }) => { closeHistory(tr); return true; })
    .insertContentAt(at, [
      { type: "image", attrs },
      ...steps.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
    ])
    .run();
  return editor.state.doc !== before;
}
