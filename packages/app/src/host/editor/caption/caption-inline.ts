// The title and the source of a table or a picture and the title of a listing are written on the sheet itself: a click on
// the line turns its words (never the number or "Izvor:", which the sheet writes) into a field. Enter, Tab or a click elsewhere keeps them, Esc gives up.
// While they are written they go into the work after each short pause and when the page is left, so that a reload or a
// flat battery takes no more of a title than it takes of the text.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";

import { CAPTION_EDIT, chooseText } from "../../../../../editor-core/src/editor/table-view";
import { WORK_TEXT_FIELD } from "../../../../../editor-core/src/editor/paste-claim";
import { sourceLine } from "../../../../../editor-core/src/document/source-line";
import { codeBlockHr } from "../code-block/messages.hr";
import { captionPlace, captionValues, isSheetCleared, saveCaption, type CaptionKind, type CaptionValues } from "./caption-edit";
import { captionHr as t } from "./messages.hr";

export type InlineField = "title" | "source" | "caption" | "alt";
/** Where each field that is written on the sheet stands; the description has a temporary place on selected pictures. */
const DRAWN: Record<CaptionKind, Partial<Record<InlineField, string>>> = {
  table: { title: "caption", source: "[data-table-source]" },
  image: { title: "figcaption", source: "small", alt: "[data-image-alt]" },
  codeBlock: { caption: "[data-code-title]" },
};
const drawnAs = (node: PmNode, field: string): string | undefined => DRAWN[node.type.name as CaptionKind]?.[field as InlineField];
export const isInlineField = (node: PmNode, field: string): field is InlineField => drawnAs(node, field) !== undefined;

/** The pause after which the letters go into the work; the work itself is saved after the same one. */
const PAUSE_MS = 400;

type Point = { readonly x: number; readonly y: number };

/** What the sheet writes before the words, and the words as they are shown. */
function partsOf(place: HTMLElement, field: InlineField, value: string): { before: string; words: string } {
  if (field === "alt") return { before: "", words: value };
  if (field === "source") return { before: "Izvor: ", words: value.replace(/^\s*izvor\s*:\s*/iu, "") };
  if (field === "caption") return { before: `${place.querySelector("b")?.textContent ?? ""} `, words: value };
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
export function writeCaptionInPlace(editor: Editor, pos: number, field: InlineField, at: Point | null, refused: (values: CaptionValues, pos: number, node: PmNode) => void): boolean {
  const node = editor.state.doc.nodeAt(pos);
  const place = captionPlace(editor, pos, field), block = editor.view.nodeDOM(pos);
  if (!node || !isInlineField(node, field) || !place || !(block instanceof HTMLElement) || !place.matches(drawnAs(node, field)!)) return false;
  if (place.querySelector(`[${CAPTION_EDIT}]`)) return true;
  const kind = node.type.name as CaptionKind;
  const label = field === "alt" ? t.alt : field === "source" ? t.source : t.title[kind];
  const page = place.ownerDocument, drawn = [...place.childNodes], first = captionValues(node)[field] ?? "";
  // The words the line started from and the stored text they stand for; another hand can change both.
  let stored = first, { before, words } = partsOf(place, field, stored);
  const line = page.createElement("span");
  line.setAttribute(CAPTION_EDIT, "");
  line.setAttribute(WORK_TEXT_FIELD, "");
  line.setAttribute("contenteditable", "plaintext-only");
  line.setAttribute("role", "textbox");
  line.setAttribute("aria-label", label);
  line.setAttribute("data-hint", field === "source" ? t.sourceHint : label);
  line.textContent = words;
  const empty = () => line.toggleAttribute("data-empty", (line.textContent ?? "").trim() === "");
  empty();
  place.replaceChildren(before, line);

  let last = node;
  /**
   * This very table and where it stands now, by its id: writing elsewhere (by another hand) may have moved it, or taken
   * it away. A new table gets its id a moment after it is drawn; until then its element tells it apart.
   */
  const table = (): { pos: number; node: PmNode } | null => {
    const id: unknown = last.attrs.nodeId;
    let found: { pos: number; node: PmNode } | null = null;
    editor.state.doc.forEach((one, where) => {
      if (found === null && one.type === last.type && (id == null ? editor.view.nodeDOM(where) === block : one.attrs.nodeId === id)) found = { pos: where, node: one };
    });
    if (found !== null) last = (found as { node: PmNode }).node;
    return found;
  };
  /** Shows the line as it stood, with what changed around it since: its number, or the words themselves. */
  const showAgain = () => {
    const now = captionValues(table()?.node ?? last)[field] ?? "";
    const number = (line.previousSibling?.textContent ?? "").trimEnd();
    if (field === "alt") { place.replaceChildren(...drawn); return; }
    if (now === first) {
      place.replaceChildren(...drawn);
      // The text above may have gained or lost a numbered block meanwhile.
      const shownNumber = field === "source" || !number ? null : field === "caption" ? place.querySelector("b") : place.firstChild;
      if (shownNumber) shownNumber.textContent = (shownNumber.textContent ?? "").replace(before.trimEnd(), () => number);
      return;
    }
    if (field === "caption") {
      const bold = page.createElement("b"), none = page.createElement("i");
      bold.textContent = number;
      none.textContent = codeBlockHr.untitled;
      place.replaceChildren(bold, " ", now || none);
      return;
    }
    place.textContent = field === "source" ? now && sourceLine(now) : `${number} ${now}`.trim();
    if (kind !== "table" && field !== "source") place.hidden = place.textContent === "";
    else if (now) place.removeAttribute("data-empty-caption"); else place.setAttribute("data-empty-caption", label);
  };
  let done = false;
  /** What the work holds of this line: the words as last written into it, and the stored text they became. */
  let written = words, kept: string | null = null;
  let writing = false, composing = false;
  let pause: ReturnType<typeof setTimeout> | undefined;
  const leaving = new AbortController();
  const holds = (one: PmNode) => captionValues(one)[field] ?? "";
  /** Writes the words as they are now into the work, if they are not there yet; false when it does not take them. */
  const write = (text: string): boolean => {
    const now = table();
    // Words that went away with their table are not in the work any more, nor are those another hand has replaced.
    if (text.trim() === written.trim() && (kept === null || (now !== null && holds(now.node) === kept))) return true;
    if (!now) return false;
    writing = true;
    try {
      if (!saveCaption(editor, now, { ...captionValues(last), [field]: text.trim() === words.trim() ? stored : text })) return false;
    } finally { writing = false; }
    written = text;
    kept = captionValues(table()?.node ?? last)[field] ?? "";
    return true;
  };
  const writeSoFar = () => { clearTimeout(pause); if (!done && !editor.isDestroyed) write(line.textContent ?? ""); };
  const stop = () => { clearTimeout(pause); leaving.abort(); editor.off("transaction", follow); editor.off("update", follow); editor.off("destroy", closing); locked.disconnect(); };
  /** The editor goes away with the line open (another page of the app): the letters since the last pause go in first. */
  const closing = () => { writeSoFar(); stop(); };
  /** Ends the writing; the words go into the work unless they are the ones that stood there. */
  const end = (keep: boolean): boolean => {
    if (done) return true;
    done = true;
    stop();
    if (isSheetCleared(editor)) return true;
    const text = line.textContent ?? "";
    // First the line as it was: the sheet draws the new words itself.
    if (place.contains(line) && !editor.isDestroyed) showAgain();
    if (editor.isDestroyed) return true;
    if (!keep) {
      // Giving up takes back what the pauses have written, unless another hand has changed it since.
      const now = table();
      if (now && kept !== null && captionValues(now.node)[field] === kept) saveCaption(editor, now, { ...captionValues(now.node), [field]: stored });
      return true;
    }
    if (write(text)) return true;
    const now = table(), values = { ...captionValues(last), [field]: text };
    // Without its table the words belong nowhere: the end of the work is no block, so the window can write them into none.
    refused(values, now?.pos ?? editor.state.doc.content.size, last);
    return false;
  };
  /**
   * The table is gone, drawn anew without this field, or the work is closed for writing: the writing ends with the words
   * kept. A change by another hand (or Undo) shows in the line, unless it has words that are not in the work yet.
   */
  const follow = () => {
    const now = table();
    if (now === null || !line.isConnected || !editor.isEditable) { end(true); return; }
    const text = line.textContent ?? "", value = holds(now.node);
    if (writing || composing || value === (kept ?? stored) || text.trim() !== written.trim()) return;
    stored = value;
    kept = null;
    words = written = partsOf(place, field, value).words;
    if (stood !== words) past.push(stood);
    ahead.length = 0;
    line.textContent = stood = words;
    letters = false;
    empty();
    if (page.activeElement === line) caretInto(line, null);
  };
  const locked = new MutationObserver(() => { if (!done && !editor.isDestroyed) follow(); });
  editor.on("transaction", follow);
  // Tiptap's setEditable announces "update", or nothing at all (the lock of the work): then only its attribute tells.
  editor.on("update", follow);
  locked.observe(editor.view.dom, { attributes: true, attributeFilter: ["contenteditable"] });
  editor.on("destroy", closing);
  // Before the work's own listeners, which save what it holds and ask whether to leave.
  for (const name of ["beforeunload", "pagehide"]) page.defaultView?.addEventListener(name, writeSoFar, { capture: true, signal: leaving.signal });
  page.addEventListener("visibilitychange", () => { if (page.visibilityState === "hidden") writeSoFar(); }, { capture: true, signal: leaving.signal });
  const soon = () => { clearTimeout(pause); pause = setTimeout(writeSoFar, PAUSE_MS); };
  const leave = (back: boolean) => {
    const cells = block.querySelectorAll<HTMLElement>("[data-row]");
    // A table's title leads into the table, a listing's into its code, and anything else into the text after the block;
    // Shift+Tab the other way.
    const cell = field === "title" ? (back ? null : cells[0]) : (back ? cells[cells.length - 1] : null);
    if (cell) { cell.focus({ preventScroll: true }); caretInto(cell, null); return; }
    const from = table()?.pos, { doc, tr } = editor.state;
    if (from === undefined) return;
    const selection = back ? TextSelection.near(doc.resolve(from), -1) : field === "caption" ? TextSelection.create(doc, from + 1) : TextSelection.near(doc.resolve(from + (doc.nodeAt(from)?.nodeSize ?? 0)), 1);
    editor.view.dispatch(tr.setSelection(selection));
    editor.view.focus();
  };
  // The line keeps its own undo: the browser's has one history for the whole page, so a step it does not know (a cut
  // written here) or one too many would take back the writing in the work around the table.
  const past: string[] = [], ahead: string[] = [];
  let stood = words, letters = false;
  const changed = (joins: boolean) => {
    const text = line.textContent ?? "";
    if (text !== stood) {
      if (!(joins && letters)) past.push(stood);
      ahead.length = 0;
      stood = text;
      soon();
    }
    letters = joins;
    empty();
  };
  const step = (from: string[], to: string[]) => {
    const text = from.pop();
    if (text === undefined) return;
    to.push(stood);
    line.textContent = stood = text;
    letters = false;
    empty();
    soon();
    caretInto(line, null);
  };
  const undo = () => step(past, ahead), redo = () => step(ahead, past);
  line.addEventListener("compositionstart", () => { composing = true; });
  line.addEventListener("compositionend", () => { composing = false; });
  // Letters of one word are one step, as in the work itself.
  line.addEventListener("input", (event) => changed(event instanceof InputEvent && event.inputType === "insertText" && /\S/u.test(event.data ?? "")));
  // The page's own menu asks the browser for it.
  line.addEventListener("beforeinput", (event) => {
    if (event.inputType !== "historyUndo" && event.inputType !== "historyRedo") return;
    event.preventDefault();
    if (event.inputType === "historyUndo") undo(); else redo();
  });
  // Written here and not by the browser, so that the host can say which work the letters come from (as in a cell).
  const copy = (event: ClipboardEvent) => {
    const chosen = page.getSelection();
    if (!event.clipboardData || !chosen || chosen.isCollapsed || !line.contains(chosen.getRangeAt(0).commonAncestorContainer)) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", chosen.toString().replace(/\u00a0/gu, " "));
    if (event.type === "cut") { chosen.getRangeAt(0).deleteContents(); changed(false); }
  };
  line.addEventListener("copy", copy);
  line.addEventListener("cut", copy);
  line.addEventListener("focusout", () => { if (page.activeElement !== line) end(true); });
  line.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const letter = (event.ctrlKey || event.metaKey) && !event.altKey ? event.key.toLowerCase() : "";
    if (letter === "a") { event.preventDefault(); chooseText(line); return; }
    if (letter === "z" || letter === "y") {
      event.preventDefault();
      event.stopPropagation();
      if (letter === "y" || event.shiftKey) redo(); else undo();
      return;
    }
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
