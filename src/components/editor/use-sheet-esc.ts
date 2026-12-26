import { useEffect } from "react";
import type { Editor } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";

import { addEscFinal, passEscFromSheet } from "./esc-layers";

// Only sheets with the writing selection shortcuts opt in. Keep the final
// action here so modals, editor tools, focus and reading always go first.
const blockEscape = new WeakSet<HTMLElement>();
export function enableBlockEscape(sheet: HTMLElement) {
  blockEscape.add(sheet);
  return () => { blockEscape.delete(sheet); };
}

/**
 * The end of the sample's Esc chain (ogledni-rad app.js:212) for the student's sheet: with nothing open and focus mode
 * off (EditorPanelLayout takes that step before), Esc leaves reading, optionally selects a block, then leaves the sheet.
 */
export function useSheetEsc(editor: Editor | null, reading: boolean, leaveReading: () => void): void {
  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const key = new PluginKey("sheetEsc");
    // Registered after the editor's own plugins, so it hears only the Esc none of them used.
    editor.registerPlugin(new Plugin({ key, props: {
      handleDOMEvents: {
        // ProseMirror skips handleKeyDown while composing. Keep Escape out of
        // the page's bubbling shortcuts without cancelling the IME's default.
        keydown(view, event) {
          if (event.target !== view.dom || event.key !== "Escape" ||
              !(view.composing || event.isComposing || event.keyCode === 229)) return false;
          event.stopPropagation();
          return true;
        },
      },
      handleKeyDown(_view, event) {
        if (event.key === "Escape") passEscFromSheet(event);
        return false;
      },
    } }));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(key); };
  }, [editor]);

  useEffect(() => addEscFinal((event) => {
    if (reading) {
      leaveReading();
      return true;
    }
    // Only an Esc pressed in the sheet: one that has just brought the focus back from the toolbar must not take it away.
    if (!editor || editor.isDestroyed || event.target !== editor.view.dom || !editor.view.hasFocus()) return false;
    const { empty, $from } = editor.state.selection;
    if (blockEscape.has(editor.view.dom) && empty && editor.isEditable && !editor.view.composing &&
        !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey &&
        $from.parent.isTextblock && !$from.parent.type.spec.code && $from.parent.content.size > 0) {
      return editor.commands.setTextSelection({ from: $from.start(), to: $from.end() });
    }
    editor.view.dom.blur();
    return true;
  }), [editor, reading, leaveReading]);
}
