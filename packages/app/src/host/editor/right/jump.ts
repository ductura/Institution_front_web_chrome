import type { useLocalEditor } from "@/components/editor/LocalDocument";
import { closeDrawer } from "../../../../../../src/components/editor/layout-prefs/open-panel";
import { nextHole } from "../praznine/holes";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

/** Focus comes first: ProseMirror skips the scroll while the page's selection is still in the panel. */
function showInText(editor: Editor, selection: Parameters<Editor["commands"]["setTextSelection"]>[0]): void {
  closeDrawer();
  editor.view.focus();
  editor.chain().setTextSelection(selection).scrollIntoView().run();
}

/** Puts the cursor in the block at `pos` (a position of the document when it was read, checked again now). */
export function jumpToBlock(editor: Editor, pos: number): boolean {
  if (editor.isDestroyed || pos < 0 || pos >= editor.state.doc.content.size) return false;
  showInText(editor, pos + 1);
  return true;
}

/** Selects the next place marked [?] or [izvor] after the cursor (prototype `railNext`), ready to be written over. */
export function jumpToNextHole(editor: Editor): boolean {
  const hole = editor.isDestroyed ? null : nextHole(editor.state.doc, editor.state.selection.to);
  if (hole === null) return false;
  showInText(editor, hole);
  return true;
}
