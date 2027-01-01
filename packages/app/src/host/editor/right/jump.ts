import type { EditorState } from "@tiptap/pm/state";
import { cssZoomOf } from "@ductura/ui";

import type { useLocalEditor } from "@/components/editor/LocalDocument";
import { closeDrawer } from "../../../../../../src/components/editor/layout-prefs/open-panel";
import { scrollBoxOf } from "../ogl-alati/TypewriterHost";
import { QUIET_SELECTION } from "../selection-bubble/bubble-model";
import { headingPosition } from "../../../../../editor-core/src/outline/index.ts";
import { chapterRange, onlyChapterKey } from "../left/only-chapter";
import { nextHole } from "../praznine/holes";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

/**
 * Selects a place and brings it to the upper third of the visible sheet, with the text around it. The focus comes first,
 * because leaving the panel takes the page's selection with it. The student did not mark this text, so no bubble opens over it.
 */
function showInText(editor: Editor, selection: Parameters<Editor["commands"]["setTextSelection"]>[0]): void {
  closeDrawer();
  editor.view.focus();
  editor.chain().setTextSelection(selection).setMeta(QUIET_SELECTION, true).run();
  const stage = scrollBoxOf(editor.view.dom);
  if (!stage) return;
  const box = stage.getBoundingClientRect();
  const away = editor.view.coordsAtPos(editor.state.selection.from).top - box.top - box.height / 3;
  stage.scrollBy({ ["top"]: away / (cssZoomOf(stage) || 1), behavior: "instant" });
}

/** Puts the cursor in the block at `pos` (a position of the document when it was read, checked again now). */
export function jumpToBlock(editor: Editor, pos: number): boolean {
  if (editor.isDestroyed || pos < 0 || pos >= editor.state.doc.content.size) return false;
  showInText(editor, pos + 1);
  return true;
}

/** Selects a range the caller has just found in the document as it is now. */
export function jumpToRange(editor: Editor, range: { readonly from: number; readonly to: number }): boolean {
  if (editor.isDestroyed || range.from < 0 || range.to > editor.state.doc.content.size) return false;
  showInText(editor, range);
  return true;
}

/** A temporarily missing heading must not send the cursor into a hidden chapter. */
export function visibleHoleScope(state: EditorState) {
  const key = onlyChapterKey(state);
  if (key === null) return null;
  const pos = headingPosition(state, key);
  return (pos === null ? null : chapterRange(state.doc, pos)) ?? { start: 0, end: 0 };
}

/** Selects the next place marked [?] or [izvor] after the cursor (prototype `railNext`), ready to be written over. */
export function jumpToNextHole(editor: Editor): boolean {
  if (editor.isDestroyed) return false;
  const { state } = editor;
  const hole = nextHole(state.doc, state.selection.to, visibleHoleScope(state));
  if (hole === null) return false;
  showInText(editor, hole);
  return true;
}
