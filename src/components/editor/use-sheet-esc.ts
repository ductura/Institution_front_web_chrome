import { useEffect } from "react";
import type { Editor } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";

import { addEscFinal, passEscFromSheet } from "./esc-layers";

/**
 * The end of the sample's Esc chain (ogledni-rad app.js:212) for the student's sheet: with nothing open and focus mode
 * off (EditorPanelLayout takes that step before), Esc leaves reading, and then the sheet itself (`ed.blur()`).
 */
export function useSheetEsc(editor: Editor | null, reading: boolean, leaveReading: () => void): void {
  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const key = new PluginKey("sheetEsc");
    // Registered after the editor's own plugins, so it hears only the Esc none of them used.
    editor.registerPlugin(new Plugin({ key, props: { handleKeyDown: (_view, event) => {
      if (event.key === "Escape") passEscFromSheet(event);
      return false;
    } } }));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(key); };
  }, [editor]);

  useEffect(() => addEscFinal((event) => {
    if (reading) {
      leaveReading();
      return true;
    }
    // Only an Esc pressed in the sheet: one that has just brought the focus back from the toolbar must not take it away.
    if (!editor || editor.isDestroyed || event.target !== editor.view.dom || !editor.view.hasFocus()) return false;
    editor.view.dom.blur();
    return true;
  }), [editor, reading, leaveReading]);
}
