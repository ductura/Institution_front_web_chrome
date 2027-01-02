import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import type { CellPlace } from "@/domain/citation/cited-on";

/** Brings the citation at `pos` into view with the cursor beside it; one of a table's cell (R-79) with the cursor in that cell. */
export function showCitation(editor: Editor, pos: number, cell?: CellPlace): void {
  const table = cell ? editor.view.nodeDOM(pos) : null;
  const place = table instanceof HTMLElement ? table.querySelector<HTMLElement>(`[data-row="${cell!.row}"][data-col="${cell!.column}"]`) : null;
  if (place) {
    place.scrollIntoView({ block: "center" });
    place.focus({ preventScroll: true });
    return;
  }
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(pos))).scrollIntoView());
  editor.commands.focus();
}
