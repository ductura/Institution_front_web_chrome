// @vitest-environment jsdom
// ED-CELIJA-PODRIJETLO (plan Ductus#2088): the source of each change made in a table cell, on the real table view and the
// real observer. jsdom cannot make a trusted event, so the observer is handed each event as a trusted one unless the test
// says otherwise; the real browser is in e2e/izvor-unosa-napadi.spec.ts. Invented cells.
import { Editor } from "@tiptap/core";
import { Plugin, type Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { DUCTURA_CLIPBOARD_TYPE } from "../../../../../editor-core/src/editor/paste-claim";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { SourceObserver, sourceOfChange } from "../../../../../editor-core/src/editor/source";
import { TABLE_CHOOSE_EVENT } from "../../../../../editor-core/src/editor/table-range";

const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

let editor: Editor;
let trusted = true;
let seen: string[] = [];
let claims: unknown[] = [];
afterEach(() => { editor.destroy(); document.body.innerHTML = ""; });

function open(rows: string[][] = [["ab", "cd"], ["", "e"]], version = 4) {
  trusted = true;
  seen = [];
  claims = [];
  const observer = new SourceObserver();
  const see = observer.seeInCell.bind(observer);
  observer.seeInCell = (event) => see(new Proxy(event, { get: (on, name) => {
    if (name === "isTrusted") return trusted;
    const value = Reflect.get(on, name, on) as unknown;
    return typeof value === "function" ? value.bind(on) : value;
  } }));
  const element = document.createElement("div");
  document.body.append(element);
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: [...(version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4()), observer.extension],
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: id(1) }, content: [{ type: "text", text: "Odlomak" }] },
      { type: "table", attrs: { nodeId: id(2), rows, header: true, stripes: false, landscape: false } }, { type: "paragraph", attrs: { nodeId: id(3) } }] } });
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    const took = observer.take(all);
    seen.push(sourceOfChange(all, took));
    claims.push(took.pasted);
  });
}
const endTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const at = (row: number, column: number) => editor.view.dom.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`)!;
const rowsNow = () => (editor.getJSON().content![1]!.attrs as { rows: string[][] }).rows;
const clipboard = (values: Record<string, string>) => {
  const kept = { ...values };
  return { kept, getData: (type: string) => kept[type] ?? "", setData: (type: string, value: string) => { kept[type] = value; } };
};
function fire(cell: HTMLElement, type: string, init: Record<string, unknown> = {}) {
  const Kind = type.startsWith("key") ? KeyboardEvent : type === "beforeinput" || type === "input" ? InputEvent : type.startsWith("composition") ? CompositionEvent : Event;
  const event = new Kind(type, { bubbles: true, cancelable: true, ...init });
  for (const name of ["clipboardData", "dataTransfer"]) if (init[name]) Object.defineProperty(event, name, { value: init[name] });
  cell.dispatchEvent(event);
  return event;
}
/** The caret, or a choice of letters, in the cell's own text. */
function select(cell: HTMLElement, from = (cell.textContent ?? "").length, to = from) {
  if (document.activeElement !== cell) cell.focus();
  cell.normalize();
  const node = cell.firstChild ?? cell;
  const range = document.createRange();
  range.setStart(node, from);
  range.setEnd(node, to);
  const selection = document.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}
/** What the browser does to the cell after `beforeinput`: the chosen letters go, the text comes. */
function edit(text: string) {
  const range = document.getSelection()!.getRangeAt(0);
  range.deleteContents();
  if (text === "") return;
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
}
function press(cell: HTMLElement, key: string, written = key) {
  fire(cell, "keydown", { key });
  fire(cell, "beforeinput", { inputType: "insertText", data: key });
  edit(written);
  fire(cell, "input", { inputType: "insertText", data: key });
}
async function type(cell: HTMLElement, text: string) {
  for (const key of text) { press(cell, key); await endTask(); }
}
async function backspace(cell: HTMLElement) {
  const end = (cell.textContent ?? "").length;
  fire(cell, "keydown", { key: "Backspace" });
  select(cell, end - 1, end);
  edit("");
  fire(cell, "input", { inputType: "deleteContentBackward" });
  await endTask();
}
async function paste(cell: HTMLElement, text: string, more: Record<string, string> = {}) {
  fire(cell, "paste", { clipboardData: clipboard({ "text/plain": text, ...more }) });
  await endTask();
}
const only = (...kinds: string[]) => expect(new Set(seen)).toEqual(new Set(kinds));

describe("typing in a cell", () => {
  it("a sentence with spaces is typed, each space with the letter after it", async () => {
    open();
    select(at(1, 0));
    await type(at(1, 0), "dva  mala broja");
    expect(rowsNow()[1]![0]).toBe("dva  mala broja");
    only("editor");
  });

  it("corrections at a space stay typing (plan, attack 10)", async () => {
    open([["ab", "cd"], ["ab c", ""]]);
    select(at(1, 0));
    await backspace(at(1, 0));
    await type(at(1, 0), "d");
    await type(at(1, 0), "  ");
    await backspace(at(1, 0));
    await type(at(1, 0), "e");
    expect(rowsNow()[1]![0]).toBe("ab d e");
    select(at(1, 1));
    await type(at(1, 1), " x");
    expect(rowsNow()[1]![1]).toBe("x");
    only("editor");
  });

  it("a cut word leaves its space to the next letter and to a paste", async () => {
    open([["ab cd"]]);
    select(at(0, 0), 3, 5);
    fire(at(0, 0), "cut", { clipboardData: clipboard({}) });
    await endTask();
    await paste(at(0, 0), "ef");
    expect(rowsNow()[0]![0]).toBe("ab ef");
    expect(seen).toEqual(["cut", "paste"]);
  });

  it("over chosen letters it is still typing", async () => {
    open([["ab cd"]]);
    select(at(0, 0), 0, 2);
    press(at(0, 0), "x");
    expect(rowsNow()[0]![0]).toBe("x cd");
    expect(seen).toEqual(["editor"]);
  });

  it("a space more than was typed is not explained", async () => {
    open();
    select(at(0, 0));
    await type(at(0, 0), " ");
    press(at(0, 0), "x", " x");
    expect(rowsNow()[0]![0]).toBe("ab  x");
    expect(seen).toEqual(["unattributed"]);
  });

  it("a space does not follow into another cell or back after leaving", async () => {
    open();
    select(at(0, 0));
    await type(at(0, 0), " ");
    select(at(0, 1));
    press(at(0, 1), "x", " x");
    await endTask();
    select(at(0, 0));
    press(at(0, 0), "y", " y");
    expect(seen).toEqual(["unattributed", "unattributed"]);
  });

  it("a typed space taken back by Escape is not expected any more", async () => {
    open();
    select(at(0, 0));
    await type(at(0, 0), " ");
    fire(at(0, 0), "keydown", { key: "Escape" });
    await endTask();
    expect(at(0, 0).textContent).toBe("ab");
    select(at(0, 0));
    press(at(0, 0), "x", " x");
    expect(seen).toEqual(["unattributed"]);
  });

  it("a typed space taken back by undo is not expected any more, one still in the cell is", async () => {
    open([["ab"]]);
    select(at(0, 0));
    await type(at(0, 0), "c ");
    fire(at(0, 0), "keydown", { key: "z", ctrlKey: true });
    await endTask();
    expect(at(0, 0).textContent).toBe("ab");
    press(at(0, 0), "x", " x");
    await endTask();
    await type(at(0, 0), " ");
    fire(at(0, 0), "keydown", { key: "z" });
    await type(at(0, 0), "d");
    expect(rowsNow()[0]![0]).toBe("ab x d");
    expect(seen).toEqual(["editor", "unattributed", "unattributed", "editor"]);
  });
});

describe("what an event may not claim", () => {
  it("an untrusted event claims nothing (attack 1)", async () => {
    open();
    trusted = false;
    select(at(0, 0));
    await type(at(0, 0), "x");
    await paste(at(0, 0), "tekst");
    await backspace(at(0, 0));
    only("unattributed");
  });

  it("a real key with another text claims nothing, and is spent (attack 2)", () => {
    open();
    select(at(0, 0));
    press(at(0, 0), "x", "drugi tekst");
    edit("x");
    fire(at(0, 0), "input");
    expect(seen).toEqual(["unattributed", "unattributed"]);
  });

  it("a key in one cell never reaches another cell or the running text (attacks 3 and 4)", async () => {
    open();
    const cell = at(0, 0);
    fire(cell, "keydown", { key: "x" });
    fire(cell, "beforeinput", { inputType: "insertText", data: "x" });
    at(0, 1).textContent = "cdx";
    fire(at(0, 1), "input");
    await endTask();
    fire(cell, "keydown", { key: "x" });
    fire(cell, "beforeinput", { inputType: "insertText", data: "x" });
    editor.view.dispatch(editor.state.tr.insertText("x", 2));
    await endTask();
    fire(cell, "paste", { clipboardData: clipboard({ "text/plain": "" }) });
    editor.view.dispatch(editor.state.tr.insertText("tekst", 2).setMeta("uiEvent", "paste"));
    expect(seen).toEqual(["unattributed", "unattributed", "unattributed"]);
  });

  it("text the document refused is neither pasted nor typed with the next letter (attack 6)", async () => {
    open();
    select(at(0, 0));
    await paste(at(0, 0), "z".repeat(6000));
    expect(at(0, 0).textContent).toBe("ab");
    expect(seen).toEqual([]);
    at(0, 0).textContent = "abZALIJEPLJENO";
    select(at(0, 0));
    press(at(0, 0), "x");
    expect(rowsNow()[0]![0]).toBe("abZALIJEPLJENOx");
    expect(seen).toEqual(["unattributed"]);
  });

  it("text a colleague wrote in the cell between my keys is never mine, nor explained by my space (attack 14)", async () => {
    open();
    select(at(0, 0));
    await type(at(0, 0), " ");
    const { tr, doc } = editor.state;
    editor.view.dispatch(tr.setNodeMarkup(doc.child(0).nodeSize, undefined, { ...doc.child(1).attrs, rows: [["ab tuđe", "cd"], ["", "e"]] }));
    await endTask();
    select(at(0, 0));
    await type(at(0, 0), "x");
    expect(rowsNow()[0]![0]).toBe("ab tuđex");
    expect(seen).toEqual(["unattributed", "editor"]);
  });

  it("a change of shape is no typing even under a real Backspace (attack 8)", () => {
    open();
    const cell = at(1, 1);
    select(cell);
    const drop = (rows: string[][]) => {
      const { tr, doc } = editor.state;
      const pos = doc.child(0).nodeSize;
      editor.view.dispatch(tr.setNodeMarkup(pos, undefined, { ...doc.child(1).attrs, rows }));
    };
    fire(cell, "keydown", { key: "Backspace", ctrlKey: true, altKey: true });
    drop([["ab", "cd"]]);
    fire(at(0, 0), "keydown", { key: "Backspace" });
    drop([["ab"]]);
    expect(seen).toEqual(["unattributed", "unattributed"]);
  });

  it("emptying a range is a cut or nothing, also with one full cell (attack 9)", async () => {
    open();
    const table = editor.view.dom.querySelector('[data-atom="table"]')!;
    const choose = (a: number[], b: number[]) => table.dispatchEvent(new CustomEvent(TABLE_CHOOSE_EVENT, { detail: { anchor: { row: a[0], column: a[1] }, cell: { row: b[0], column: b[1] } } }));
    select(at(1, 1));
    choose([1, 0], [1, 1]);
    fire(at(1, 1), "keydown", { key: "Backspace" });
    await endTask();
    select(at(0, 0));
    choose([0, 0], [0, 1]);
    fire(at(0, 0), "cut", { clipboardData: clipboard({}) });
    expect(rowsNow()).toEqual([["", ""], ["", ""]]);
    expect(seen).toEqual(["unattributed", "cut"]);
  });

  it("undo and redo name no source, and redo does not bring a paste back (attack 7)", async () => {
    open();
    select(at(0, 0));
    await paste(at(0, 0), "tekst");
    fire(at(0, 0), "keydown", { key: "z", ctrlKey: true });
    await endTask();
    fire(at(0, 0), "keydown", { key: "y", ctrlKey: true });
    expect(rowsNow()[0]![0]).toBe("abtekst");
    expect(seen).toEqual(["paste", "unattributed", "unattributed"]);
  });
});

describe("the clipboard and a drag", () => {
  it("does not replace a selection outside the cell receiving a plain paste", async () => {
    open();
    select(at(0, 1), 0, 2);
    const before = editor.state.doc;
    await paste(at(0, 0), "novi");
    expect(at(0, 0).textContent).toBe("ab");
    expect(at(0, 1).textContent).toBe("cd");
    expect(document.getSelection()?.toString()).toBe("cd");
    expect(editor.state.doc).toBe(before);
    expect(seen).toEqual([]);
  });

  it("leaves a selection spanning two cells intact", async () => {
    open();
    const cell = at(0, 0);
    select(cell, 1);
    document.getSelection()!.extend(at(0, 1).firstChild!, 1);
    await paste(cell, "X");
    expect(cell.textContent).toBe("ab");
    expect(at(0, 1).textContent).toBe("cd");
    expect(rowsNow()[0]).toEqual(["ab", "cd"]);
    expect(seen).toEqual([]);
  });

  it("never commits a refused paste on blur, and a retry is one paste with its own undo", async () => {
    open();
    let reject = true;
    editor.registerPlugin(new Plugin({ filterTransaction: tr => !reject || !tr.docChanged }));
    let refused = 0;
    editor.view.dom.addEventListener("ductura-table-refused", () => { refused++; });
    const before = editor.state.doc;
    select(at(0, 0), 1, 2);
    await paste(at(0, 0), "ne");
    expect(at(0, 0).textContent).toBe("ab");
    expect(document.getSelection()?.toString()).toBe("b");
    expect(refused).toBe(1);
    reject = false;
    select(at(0, 1));
    expect(editor.state.doc).toBe(before);
    expect(seen).toEqual([]);
    select(at(0, 0), 1, 2);
    const refId = "11111111-1111-4111-8111-111111111111";
    await paste(at(0, 0), "da", { [DUCTURA_CLIPBOARD_TYPE]: refId });
    expect(rowsNow()[0]).toEqual(["ada", "cd"]);
    expect(seen).toEqual(["paste"]);
    expect(claims).toEqual([{ kind: "ductura-document", refId }]);
    fire(at(0, 0), "keydown", { key: "z", ctrlKey: true });
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(seen).toEqual(["paste", "unattributed"]);
  });

  it("recognises the exact range and its claim through expansion, but not undo or redo", async () => {
    open([["A", "B"], ["C", ""]]);
    select(at(1, 1));
    const refId = "11111111-1111-4111-8111-111111111111";
    await paste(at(1, 1), '\t"x\r\ny"\r\n3\t4\r\n', { [DUCTURA_CLIPBOARD_TYPE]: refId });
    expect(rowsNow()).toEqual([["A", "B", ""], ["C", "", "x y"], ["", "3", "4"]]);
    expect(claims).toEqual([{ kind: "ductura-document", refId }]);
    fire(at(1, 1), "keydown", { key: "z", ctrlKey: true });
    await endTask();
    fire(at(1, 1), "keydown", { key: "y", ctrlKey: true });
    expect(seen).toEqual(["paste", "unattributed", "unattributed"]);
  });

  it.each([4, 5])("records a Word HTML column exactly once with its own claim and history in v%i", async version => {
    open([["", "B"], ["", "D"]], version);
    select(at(0, 0));
    const refId = "11111111-1111-4111-8111-111111111111";
    const html = "<table class=MsoTableGrid><tr><td><p>Žito</p></td></tr><tr><td>Mlin</td></tr></table>";
    await paste(at(0, 0), "", { "text/html": html, [DUCTURA_CLIPBOARD_TYPE]: refId });
    expect(rowsNow()).toEqual([["Žito", "B"], ["Mlin", "D"]]);
    expect(claims).toEqual([{ kind: "ductura-document", refId }]);
    fire(at(0, 0), "keydown", { key: "z", ctrlKey: true });
    await endTask();
    expect(rowsNow()).toEqual([["", "B"], ["", "D"]]);
    fire(at(0, 0), "keydown", { key: "y", ctrlKey: true });
    expect(rowsNow()).toEqual([["Žito", "B"], ["Mlin", "D"]]);
    expect(seen).toEqual(["paste", "unattributed", "unattributed"]);
  });

  it("uses quoted Excel text only once when both formats are present", async () => {
    open([["", ""]]);
    select(at(0, 0));
    const html = '<table><tr><td class="xl1">Vrt</td><td>12,5</td></tr></table>';
    await paste(at(0, 0), '"  Vrt  "\t12,5', { "text/html": html });
    expect(rowsNow()).toEqual([["  Vrt  ", "12,5"]]);
    expect(seen).toEqual(["paste"]);
    expect(claims).toEqual([{ kind: "external", external: "web" }]);
  });

  it("refuses an ambiguous table instead of inserting just the fallback text", async () => {
    open([["", ""]]);
    select(at(0, 0));
    await paste(at(0, 0), "dio", { "text/html": "<table><tr><td colspan=2>dio</td></tr></table>" });
    expect(rowsNow()).toEqual([["", ""]]);
    expect(seen).toEqual([]);
  });

  it("discards a changed HTML clipboard after confirmation without partial overwrite", () => {
    open([["A", "B"]]);
    const cell = at(0, 0);
    select(cell);
    const data = clipboard({ "text/html": "<table><tr><td>X</td><td>Y</td></tr></table>" });
    const answer = vi.spyOn(window, "confirm").mockImplementation(() => {
      data.kept["text/html"] = "<table><tr><td>Drugo</td></tr></table>";
      return true;
    });
    try {
      fire(cell, "paste", { clipboardData: data });
      expect(answer).toHaveBeenCalledOnce();
      expect(rowsNow()).toEqual([["A", "B"]]);
      expect(seen).toEqual([]);
    } finally { answer.mockRestore(); }
  });

  it("never attributes a rewritten HTML range to the trusted original", () => {
    open([["", ""]]);
    const cell = at(0, 0);
    select(cell);
    const data = clipboard({ "text/html": "<table><tr><td>A</td><td>B</td></tr></table>" });
    cell.addEventListener("paste", () => { data.kept["text/html"] = "<table><tr><td>A</td><td>C</td></tr></table>"; }, { once: true });
    fire(cell, "paste", { clipboardData: data });
    expect(rowsNow()).toEqual([["A", "C"]]);
    expect(seen).toEqual(["unattributed"]);
  });

  it("gives an untrusted range no source, even with a clipboard claim", async () => {
    open([["", ""]]);
    trusted = false;
    select(at(0, 0));
    await paste(at(0, 0), "x\ty", { [DUCTURA_CLIPBOARD_TYPE]: "11111111-1111-4111-8111-111111111111" });
    expect(rowsNow()).toEqual([["x", "y"]]);
    expect(seen).toEqual(["unattributed"]);
    expect(claims).toEqual([undefined]);
  });

  it("checks the whole range against what was observed before any cell handler ran", async () => {
    open([["", ""]]);
    const cell = at(0, 0);
    select(cell);
    const data = clipboard({ "text/plain": "a\tb", "text/html": "<table></table>" });
    cell.addEventListener("paste", () => { data.kept["text/plain"] = "a\tother"; }, { once: true });
    fire(cell, "paste", { clipboardData: data });
    expect(rowsNow()).toEqual([["a", "other"]]);
    expect(seen).toEqual(["unattributed"]);
    expect(claims).toEqual([undefined]);
  });

  it("a paste after a space, over letters and with line breaks is a paste with its claim (attack 5)", async () => {
    open();
    select(at(0, 0));
    await type(at(0, 0), " ");
    await paste(at(0, 0), "prvi\r\nredak\r\n", { "text/html": "<p>prvi</p>" });
    await type(at(0, 0), "x");
    expect(rowsNow()[0]![0]).toBe("ab prvi redakx");
    select(at(0, 0), 0, 2);
    await paste(at(0, 0), "novi", { [DUCTURA_CLIPBOARD_TYPE]: "11111111-1111-4111-8111-111111111111" });
    expect(seen).toEqual(["paste", "editor", "paste"]);
    expect(claims).toEqual([{ kind: "external", external: "web" }, undefined, { kind: "ductura-document", refId: "11111111-1111-4111-8111-111111111111" }]);
  });

  it("letters are copied by the cell itself, and a cut takes them away as one step", async () => {
    open([["ab\u00a0cd"]]);
    select(at(0, 0), 1, 4);
    const copied = clipboard({});
    expect(fire(at(0, 0), "copy", { clipboardData: copied }).defaultPrevented).toBe(true);
    expect(copied.kept).toEqual({ "text/plain": "b c" });
    expect(seen).toEqual([]);
    select(at(0, 0));
    expect(fire(at(0, 0), "copy", { clipboardData: clipboard({}) }).defaultPrevented).toBe(false);
  });

  it("letters taken by the mouse keep their text: the drag starts on the text node", () => {
    open([["ab cd"]]);
    const carried = { ...clipboard({ "text/plain": "ab" }), files: [], clearData() { this.kept["text/plain"] = ""; } };
    const start = new Event("dragstart", { bubbles: true, cancelable: true });
    Object.defineProperty(start, "dataTransfer", { value: carried });
    at(0, 0).firstChild!.dispatchEvent(start);
    expect(carried.kept["text/plain"]).toBe("ab");
  });

  it("a drag inside a cell is a drop, never typing (attack 13)", async () => {
    open([["ab cd"]]);
    const carried = clipboard({ "text/plain": "ab " });
    fire(at(0, 0), "drop", { dataTransfer: carried });
    fire(at(0, 0), "beforeinput", { inputType: "deleteByDrag" });
    select(at(0, 0), 0, 3);
    edit("");
    fire(at(0, 0), "input", { inputType: "deleteByDrag" });
    const move = new InputEvent("beforeinput", { bubbles: true, inputType: "insertFromDrop" });
    Object.defineProperty(move, "dataTransfer", { value: carried });
    at(0, 0).dispatchEvent(move);
    select(at(0, 0));
    edit("ab ");
    fire(at(0, 0), "input", { inputType: "insertFromDrop" });
    expect(rowsNow()[0]![0]).toBe("cdab");
    expect(seen).toEqual(["drop", "drop"]);
  });
});

describe("input without a key", () => {
  it("dictation of the system, phrase after phrase, and a suggestion (attack 12)", async () => {
    open([["", ""]]);
    const cell = at(0, 0);
    select(cell);
    for (const phrase of ["prva rijec ", "druga "]) {
      fire(cell, "beforeinput", { inputType: "insertText", data: phrase });
      edit(phrase);
      fire(cell, "input");
      await endTask();
    }
    fire(cell, "beforeinput", { inputType: "insertReplacementText", data: "riječ" });
    cell.textContent = "prva riječ druga ";
    fire(cell, "input");
    expect(rowsNow()[0]![0]).toBe("prva riječ druga");
    expect(seen).toEqual(["keyless-input", "keyless-input", "system-replacement"]);
  });

  it("a composition that grows, changes and is given up (attack 11)", async () => {
    open([["ab", ""]]);
    const cell = at(0, 0);
    select(cell);
    fire(cell, "compositionstart");
    for (const data of ["n", "ni", "に", ""]) {
      fire(cell, "beforeinput", { inputType: "insertCompositionText", data });
      cell.textContent = `ab${data}`;
      fire(cell, "input", { inputType: "insertCompositionText", data });
      await endTask();
    }
    expect(rowsNow()[0]![0]).toBe("ab");
    only("keyless-input");
    expect(seen).toHaveLength(4);
  });
});
