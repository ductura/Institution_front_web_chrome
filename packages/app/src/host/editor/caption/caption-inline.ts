// The title and the source of a table are written on the sheet itself: a click on the line turns its words (never the
// number or "Izvor:", which the sheet writes) into a field. Enter, Tab or a click elsewhere keeps them, Esc gives up.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";

import { CAPTION_EDIT, chooseText } from "../../../../../editor-core/src/editor/table-view";
import { WORK_TEXT_FIELD } from "../../../../../editor-core/src/editor/paste-claim";
import { captionPlace, captionValues, saveCaption, type CaptionValues } from "./caption-edit";
import { captionHr as t } from "./messages.hr";

export type InlineField = "title" | "source";
export const isInlineField = (node: PmNode, field: string): field is InlineField => node.type.name === "table" && (field === "title" || field === "source");

type Point = { readonly x: number; readonly y: number };

/** What the sheet writes before the words, and the words as they are shown. */
function partsOf(place: HTMLElement, field: InlineField, value: string): { before: string; words: string } {
  if (field === "source") return { before: "Izvor: ", words: value.replace(/^\s*izvor\s*:\s*/iu, "") };
  const shown = place.textContent ?? "";
  const number = /^\S+\s+\d+\./u.exec(shown)?.[0] ?? "";
  return { before: number && `${number} `, words: value };
}

function caretInto(field: HTMLElement, at: Point | null): void {
  const page = field.ownerDocument, selection = page.getSelection();
  if (!selection) return;
  const here = at && typeof page.caretRangeFromPoint === "function" ? page.caretRangeFromPoint(at.x, at.y) : null;
  const range = here && field.contains(here.startContainer) ? here : page.createRange();
  if (range !== here) { range.selectNodeContents(field); range.collapse(false); }
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * Opens the line for writing; false when it cannot be (the caller then opens the window). `refused` gets the text the
 * document does not take, so that nothing written is lost.
 */
export function writeCaptionInPlace(editor: Editor, pos: number, field: InlineField, at: Point | null, refused: (values: CaptionValues) => void): boolean {
  const node = editor.state.doc.nodeAt(pos);
  const place = captionPlace(editor, pos, field), block = editor.view.nodeDOM(pos);
  if (!node || !isInlineField(node, field) || !place || !(block instanceof HTMLElement) || !place.matches(field === "title" ? "caption" : "[data-table-source]")) return false;
  if (place.querySelector(`[${CAPTION_EDIT}]`)) return true;
  const page = place.ownerDocument, shown = place.textContent;
  const { before, words } = partsOf(place, field, captionValues(node)[field] ?? "");
  const line = page.createElement("span");
  line.setAttribute(CAPTION_EDIT, "");
  line.setAttribute(WORK_TEXT_FIELD, "");
  line.setAttribute("contenteditable", "plaintext-only");
  line.setAttribute("role", "textbox");
  line.setAttribute("aria-label", field === "title" ? t.title.table : t.source);
  line.setAttribute("data-hint", field === "title" ? t.title.table : t.sourceHint);
  line.textContent = words;
  const empty = () => line.toggleAttribute("data-empty", (line.textContent ?? "").trim() === "");
  empty();
  place.replaceChildren(before, line);

  let done = false;
  /** Ends the writing; the words go into the work unless they are the ones that stood there. */
  const end = (keep: boolean): boolean => {
    if (done) return true;
    done = true;
    const text = line.textContent ?? "";
    // First the line as it was: the sheet draws the new words itself.
    if (place.contains(line)) place.textContent = shown;
    if (!keep || text.trim() === words.trim() || editor.isDestroyed) return true;
    const now = editor.state.doc.nodeAt(posOf());
    const values = { ...captionValues(now ?? node), [field]: text };
    if (saveCaption(editor, { pos: posOf(), node }, values)) return true;
    refused(values);
    return false;
  };
  /** Text written elsewhere in the meantime (by another hand) may have moved the table. */
  const posOf = () => {
    let found = pos;
    editor.state.doc.descendants((one, where) => { if (editor.view.nodeDOM(where) === block) found = where; return !one.isTextblock; });
    return found;
  };
  const leave = (back: boolean) => {
    const cells = block.querySelectorAll<HTMLElement>("[data-row]");
    // The title leads into the table and the source into the text after it; Shift+Tab the other way.
    const cell = field === "title" ? (back ? null : cells[0]) : (back ? cells[cells.length - 1] : null);
    if (cell) { cell.focus({ preventScroll: true }); caretInto(cell, null); return; }
    const from = posOf(), { doc, tr } = editor.state;
    const selection = back ? TextSelection.near(doc.resolve(from), -1) : TextSelection.near(doc.resolve(from + (doc.nodeAt(from)?.nodeSize ?? 0)), 1);
    editor.view.dispatch(tr.setSelection(selection));
    editor.view.focus();
  };
  line.addEventListener("input", empty);
  // Written here and not by the browser, so that the host can say which work the letters come from (as in a cell).
  const copy = (event: ClipboardEvent) => {
    const chosen = page.getSelection();
    if (!event.clipboardData || !chosen || chosen.isCollapsed || !line.contains(chosen.getRangeAt(0).commonAncestorContainer)) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", chosen.toString().replace(/\u00a0/gu, " "));
    if (event.type === "cut") { chosen.getRangeAt(0).deleteContents(); empty(); }
  };
  line.addEventListener("copy", copy);
  line.addEventListener("cut", copy);
  line.addEventListener("focusout", () => { if (page.activeElement !== line) end(true); });
  line.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const letter = (event.ctrlKey || event.metaKey) && !event.altKey ? event.key.toLowerCase() : "";
    if (letter === "a") { event.preventDefault(); chooseText(line); return; }
    // The browser's undo keeps to these letters; with none written it would reach into the work around them.
    if (letter === "z" && !event.shiftKey && line.textContent === words) { event.preventDefault(); return; }
    const keep = event.key === "Enter" || event.key === "Tab";
    if (!keep && event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (end(keep)) leave(event.key === "Tab" && event.shiftKey);
  });
  line.focus({ preventScroll: at !== null });
  caretInto(line, at);
  return true;
}
