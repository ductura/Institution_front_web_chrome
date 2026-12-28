import type { Editor } from "@tiptap/core";

/** A schema with a locally registered mark is insufficient until the service accepts it for this work. */
export function hasUnderline(editor: Editor | null, available?: boolean, version?: number): editor is Editor {
  return available === true && (version === 4 || version === 5) && !!editor && !editor.isDestroyed && !!editor.schema.marks.underline;
}

/** Returning focus without a position keeps the current text selection (also after picking Više). */
export function toggleUnderline(editor: Editor | null, available?: boolean, version?: number): void {
  if (hasUnderline(editor, available, version) && editor.isEditable) {
    editor.chain().focus().toggleMark("underline").run();
  }
}

/** Scope Mod+U to the editing surface. Leave dialogs, other inputs and system shortcuts alone. */
export function listenUnderlineKey(editor: Editor, toggle: () => void): () => void {
  const root = editor.view.dom;
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey || event.ctrlKey === event.metaKey
      || event.key.toLowerCase() !== "u" || editor.isDestroyed || !editor.isEditable) return;
    if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable=false]")) return;
    event.preventDefault();
    if (!event.repeat) toggle();
  };
  // The list advertises this shortcut only while this editor handles it, even on mobile.
  root.dataset.underlineShortcut = "true";
  root.addEventListener("keydown", onKey);
  // The same decision lets a paste bring its underline.
  const storage = (editor.storage as unknown as { underline?: { paste: boolean } } | undefined)?.underline;
  if (storage) storage.paste = true;
  return () => {
    if (storage) storage.paste = false;
    root.removeEventListener("keydown", onKey);
    delete root.dataset.underlineShortcut;
  };
}
