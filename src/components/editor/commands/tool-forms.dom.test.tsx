// @vitest-environment jsdom
// SVI-ALATI: the size of a table and the text of a footnote are entered in the window itself.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "@/editor/extensions-v4";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

import { AllToolsDialog } from "./AllTools";
import { offerToolForms, sizeText } from "./tool-forms";

import { preloadLazyParts } from "../../../../packages/app/src/host/lazy-part";

// The windows below are loaded apart from the editor; here they are drawn at once.
beforeAll(preloadLazyParts);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const insertTable = vi.fn(() => editor.commands.insertContent("x"));
const insert = vi.fn(() => editor.commands.insertContent("x"));
const onRun = vi.fn();
let fits = true;
let root: Root;
let editor: Editor;
let commands: { id: string; label: string; group: string; disabled?: boolean }[];
const render = () => act(() => root.render(<AllToolsDialog open editor={editor} commands={commands} onRun={onRun} onClose={vi.fn()} />));
const wait = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const write = (field: HTMLInputElement | HTMLTextAreaElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
});
const search = (value: string) => write(document.querySelector<HTMLInputElement>('input[role="combobox"]')!, value);
const go = () => act(() => document.querySelector<HTMLButtonElement>("[data-pick-run]")!.click());
const aside = () => document.querySelector("aside")!;
const cells = () => [...document.querySelectorAll<HTMLButtonElement>("[data-table-size] button")];

beforeEach(async () => {
  localStorage.clear(); vi.clearAllMocks(); fits = true;
  commands = [{ id: "table", label: "Tablica", group: "Umetanje" }, { id: "footnote", label: "Fusnota", group: "Umetanje" }];
  editor = new Editor({ extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: "<p>Primjer teksta.</p>" });
  await wait();
  offerToolForms(editor, { insertTable, footnote: { fits: () => fits, insert } });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => { act(() => root.unmount()); editor.destroy(); document.body.replaceChildren(); });

it("inserts a table of three by three, or of the size chosen by a press and the arrows", async () => {
  render();
  search("tablica");
  expect(aside().textContent).toContain("Tablica3 retka, 3 stupca");
  act(() => cells()[1 * 8 + 4]!.click());
  expect(aside().textContent).toContain("2 retka, 5 stupaca");
  expect(cells().filter((cell) => cell.dataset.in === "")).toHaveLength(10);
  act(() => { cells()[12]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true })); });
  expect(aside().textContent).toContain("1 redak, 5 stupaca");
  expect(document.activeElement).toBe(cells()[4]);
  go();
  await wait();
  expect(insertTable).toHaveBeenCalledExactlyOnceWith(1, 5);
  expect(onRun).not.toHaveBeenCalled();
});

it("asks for the text of a footnote first and then inserts it as one paragraph", async () => {
  render();
  search("fusnota");
  go();
  await wait();
  const field = document.querySelector("textarea")!;
  expect(document.activeElement).toBe(field);
  // What is pasted here is recorded as in the footnote's own dialog (paste-claim.ts).
  expect(field.dataset.workText).toBe("");
  expect(insert).not.toHaveBeenCalled();
  write(field, " Prema analizi\nobjava. ");
  go();
  await wait();
  expect(insert).toHaveBeenCalledExactlyOnceWith("Prema analizi objava.", null);
  expect(onRun).not.toHaveBeenCalled();
});

it("keeps a text that is too long and says so", async () => {
  render();
  search("fusnota");
  write(document.querySelector("textarea")!, "a".repeat(2001));
  expect(document.querySelector('[role="alert"]')!.textContent).toBe("Unesite do 2.000 vidljivih znakova.");
  go();
  await wait();
  expect(insert).not.toHaveBeenCalled();
});

it("opens the tool's own dialog where a footnote cannot stand, and draws no entry for a grey tool", async () => {
  fits = false;
  render();
  search("fusnota");
  expect(document.querySelector("textarea")).toBeNull();
  go();
  expect(onRun).toHaveBeenCalledExactlyOnceWith("footnote");
  commands = [{ id: "table", label: "Tablica", group: "Umetanje", disabled: true }];
  render();
  search("tablica");
  expect(cells()).toHaveLength(0);
});

it("counts rows and columns in Croatian", () => {
  expect([[1, 1], [2, 4], [4, 5]].map(([rows, columns]) => sizeText({ rows: rows!, columns: columns! }))).toEqual(["1 redak, 1 stupac", "2 retka, 4 stupca", "4 retka, 5 stupaca"]);
});

it("retains the draft when the command reports success without inserting", () => {
  render();
  search("fusnota");
  write(document.querySelector("textarea")!, "Bilješka");
  insert.mockReturnValueOnce(true);
  go();
  expect(document.querySelector("textarea")!.value).toBe("Bilješka");
  expect(document.querySelector('[role="alert"]')).toBeTruthy();
  expect(localStorage.length).toBe(0);
});

it("does not insert at a different caret after the window opened", () => {
  render();
  search("tablica");
  editor.commands.setTextSelection(4);
  go();
  expect(insertTable).not.toHaveBeenCalled();
  expect(document.querySelector('[role="alert"]')).toBeTruthy();
});

it("offers the footnote once and keeps work hits out of recent commands", () => {
  render();
  const options = () => [...document.querySelectorAll('[role="option"]')];
  expect(options().filter(item => item.textContent?.includes("Fusnota"))).toHaveLength(1);
  search("Primjer");
  expect(options()[0]?.textContent).toContain("Primjer teksta.");
  go();
  expect(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to)).toBe("Primjer");
  expect(onRun).not.toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
});
