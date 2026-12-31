/**
 * NAR-6: Ctrl+Alt+0–3 on a Windows layout with AltGr (the Croatian one). There the digit keys give other
 * characters, so the editor's own Mod-Alt-digit keys do not match; the physical key is read instead.
 * AltGr itself (and a dead key, which precedes composition) stays with typing.
 */
import type { Editor } from "@tiptap/core";

import { editorShortcutsOn } from "@/components/editor/commands/shortcut-settings";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/u.test(navigator.platform ?? "");
const STYLES = { Digit0: "paragraph", Digit1: "heading1", Digit2: "heading2", Digit3: "heading3" } as const;

export type HeadingKeyStyle = (typeof STYLES)[keyof typeof STYLES];

/** The block style the chord asks for, or null when the key is typing or the editor's own keymap answers it. */
export function headingOfKey(event: KeyboardEvent, mac = IS_MAC): HeadingKeyStyle | null {
  if (mac || event.defaultPrevented || event.isComposing) return null;
  if (!event.ctrlKey || !event.altKey || event.metaKey || event.shiftKey) return null;
  if (event.key === "Dead" || event.getModifierState?.("AltGraph")) return null;
  // With the digit itself the editor's keymap already answers; answering again would toggle it back.
  if (event.code === `Digit${event.key}`) return null;
  return Object.hasOwn(STYLES, event.code) ? STYLES[event.code as keyof typeof STYLES] : null;
}

/** Listens on the editor's text; returns the way to stop. */
export function listenHeadingKey(editor: Editor, run: (style: HeadingKeyStyle) => void, mac = IS_MAC): () => void {
  const dom = editor.view.dom;
  const onKey = (event: KeyboardEvent) => {
    const style = headingOfKey(event, mac);
    if (!style || !editorShortcutsOn() || editor.state.selection.$from.parent.type.spec.code) return;
    event.preventDefault();
    run(style);
  };
  // Before ProseMirror, which skips an event already answered.
  dom.addEventListener("keydown", onKey, true);
  return () => dom.removeEventListener("keydown", onKey, true);
}
