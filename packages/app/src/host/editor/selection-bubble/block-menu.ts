// NAR-5: what the right-click menu adds on a table, a picture and a citation. Every name is the one the same command
// already has on its own bar or window.
import type { MenuEntry } from "@ductura/ui";
import type { Editor } from "@tiptap/core";

import { tableImageMessages as names } from "../../../../../../src/components/editor/rich/table-image/messages.hr";
import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { askForCaption } from "../caption/caption-edit";
import { captionHr } from "../caption/messages.hr";
import { IMAGE_ACTION_EVENT, type ImageAction } from "../image/image-action-event";
import { imageHostHr } from "../image/messages.hr";
import { cellOfTarget, editAtCell, gridTarget, selectedTableState, writeTable, type CellEdit } from "../table/table-edit";
import { toolbarBehaviourHr } from "../toolbar/messages.hr";
import type { MenuObject } from "./object-at-menu";

/** The cell a menu was opened in, with the grid it stands in. */
export type MenuCell = { readonly grid: HTMLElement; readonly row: number; readonly column: number };

export function cellAtMenu(editor: Editor, target: EventTarget | null): MenuCell | null {
  const cell = cellOfTarget(target);
  const grid = target instanceof Element ? target.closest<HTMLElement>('[data-atom="table"]') : null;
  return cell && grid && editor.view.dom.contains(grid) ? { grid, row: cell.row, column: cell.column } : null;
}

const item = (id: string, label: string, disabled = false): MenuEntry => ({ kind: "item", id, label, disabled });
const CELL_EDITS: readonly (readonly [CellEdit, string])[] = [
  ["rowAdd", names.rowAfterTitle], ["columnAdd", names.columnAfterTitle], ["rowDelete", names.rowDelete], ["columnDelete", names.columnDelete],
];

/** Rows, columns and the header for the cell the menu stands in; what the table cannot take is off. */
export function cellEntries(editor: Editor, cell: MenuCell | null): MenuEntry[] {
  const table = cell && selectedTableState(editor, gridTarget(editor, cell.grid));
  if (!cell || !table) return [];
  return [...CELL_EDITS.map(([id, label]) => item(id, label, editAtCell(table, id, cell) === null)),
    item("tableHeader", `${names.header}: ${table.header ? "isključi" : "uključi"}`)];
}

export const captionEntry = item("caption", captionHr.open);

export function objectEntries({ node }: MenuObject): MenuEntry[] {
  if (node.type.name === "image") {
    return [captionEntry, item("placement", imageHostHr.placement),
      ...(node.attrs.attachmentId ? [item("replace", imageHostHr.replace)] : [])];
  }
  return node.type.name === "citation" ? [item("editCite", toolbarBehaviourHr.contextCiteOpen)] : [];
}

/** Runs one of the items above; false when the id is another one. `pos` is the block the menu stands on. */
export function runBlockAction(editor: Editor, id: string, pos: number | null, cell: MenuCell | null): boolean {
  if (id === "editCite") requestDialog("cite");
  else if (id === "caption") { if (pos !== null) askForCaption(editor.view.dom, { pos }); }
  else if (id === "placement" || id === "replace") {
    editor.view.dom.dispatchEvent(new CustomEvent<ImageAction>(IMAGE_ACTION_EVENT, { detail: id }));
  } else if (id === "tableHeader" || CELL_EDITS.some(([edit]) => edit === id)) {
    const target = cell && gridTarget(editor, cell.grid);
    const table = target && selectedTableState(editor, target);
    if (!cell || !table) return true;
    const next = id === "tableHeader" ? { ...table, header: !table.header } : editAtCell(table, id as CellEdit, cell)?.table;
    if (next) writeTable(editor, next, target);
  } else return false;
  return true;
}
