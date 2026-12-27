// ED-KRUG-01: whether the cursor was in the text itself. A table's cell, a title, a source and the title of a code block
// have a cursor of their own, and while the student writes there the editor still holds the selection left in the text.
// A command that deletes, moves or writes over the selection would then change text the student does not see marked, so
// each asks here first. The answer outlives the window or menu the command is chosen from, which takes the focus.
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";

import { tableInUse } from "./table/table-edit";

/** Where the cursor was last. `block` is the sheet's block around it, null outside the sheet; `field` has its own cursor. */
type Place = { readonly block: Element | null; readonly field: boolean };
const places = new WeakMap<Editor, Place | "text">();

const EDITABLE = "[contenteditable]:not([contenteditable='false'])";
const WINDOW = "dialog, [role='dialog'], [role='menu'], [role='listbox']";

const isField = (el: Element, dom: Element): boolean => {
  if (el.matches("textarea, select, input:not([type='checkbox'], [type='radio'], [type='button'], [type='range'], [type='color'])")) return true;
  const nearest = el.closest("[contenteditable]");
  return nearest !== null && nearest !== dom && nearest.matches(EDITABLE);
};

/** Remembers the last place on the page that takes writing. Buttons, menus and windows leave it as it was. */
export function trackTextFocus(editor: Editor): () => void {
  const { dom } = editor.view;
  const page = dom.ownerDocument;
  const remember = (el: EventTarget | null) => {
    if (!(el instanceof Element)) return;
    if (el === dom) { places.set(editor, "text"); return; }
    if (!dom.contains(el)) {
      if (!el.closest(WINDOW) && !el.matches("select") && isField(el, dom)) places.set(editor, { block: null, field: true });
      return;
    }
    let block = el;
    while (block.parentElement && block.parentElement !== dom) block = block.parentElement;
    places.set(editor, { block, field: isField(el, dom) });
  };
  const onFocusIn = (event: FocusEvent) => remember(event.target);
  if (dom.contains(page.activeElement)) remember(page.activeElement);
  page.addEventListener("focusin", onFocusIn);
  return () => { page.removeEventListener("focusin", onFocusIn); places.delete(editor); };
}

/** The picked block (a table, a picture, a formula) is the one the cursor was in. */
function picked(editor: Editor, place: Place): boolean {
  const { selection } = editor.state;
  if (place.block === null || !(selection instanceof NodeSelection)) return false;
  const drawn = editor.view.nodeDOM(selection.from);
  return drawn !== null && (place.block.contains(drawn) || drawn.contains(place.block));
}

/** The editor's selection is the one the student sees: the cursor was in the text, or on the picked block and in no field of it. */
export function selectionInUse(editor: Editor): boolean {
  const place = places.get(editor);
  return place === undefined || place === "text" || (!place.field && picked(editor, place));
}

/** An insertion would write over text marked elsewhere. With nothing marked it only adds, so it needs no cursor in the text. */
export const writesOverHidden = (editor: Editor): boolean => !editor.state.selection.empty && !selectionInUse(editor);

/** The cursor is in a field beside the sheet: nothing on the sheet is in use, whichever cell was the last one. */
function besideSheet(editor: Editor): boolean {
  const place = places.get(editor);
  return typeof place === "object" && place.block === null;
}

/** The same for a command on whole blocks, which from a cell or a title of the picked block acts on that block. */
export function blockInUse(editor: Editor): boolean {
  if (besideSheet(editor)) return false;
  if (selectionInUse(editor) || tableInUse(editor) !== null) return true;
  const place = places.get(editor);
  return typeof place === "object" && picked(editor, place);
}

/** The picked table or picture is the one the cursor was in: from a cell of another table, or a field beside the sheet, it is left alone. */
export function objectInUse(editor: Editor): boolean {
  if (besideSheet(editor)) return false;
  const table = tableInUse(editor);
  const { selection } = editor.state;
  return table === null ? blockInUse(editor) : !(selection instanceof NodeSelection) || selection.from === table.target.pos;
}
