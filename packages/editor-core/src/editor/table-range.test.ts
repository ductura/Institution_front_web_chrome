// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

let editor: Editor;
afterEach(() => {
  editor?.destroy();
  document.body.replaceChildren();
});

function open(version: 4 | 5, rows: string[][]) {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    extensions: version === 4 ? createEditorExtensionsV4() : createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", content: [
      { type: "table", attrs: { nodeId: "10000000-0000-4000-8000-000000000001", rows, header: false, stripes: false, landscape: false } },
      { type: "paragraph", attrs: { nodeId: "10000000-0000-4000-8000-000000000002" } },
    ] },
  });
}
function focus(row: number) {
  const cell = editor.view.dom.querySelector<HTMLElement>(`[data-row="${row}"][data-col="0"]`)!;
  cell.focus();
  const caret = document.getSelection()!;
  caret.selectAllChildren(cell);
  caret.collapseToEnd();
  return cell;
}
function clipboardEvent(type: string, data: Map<string, string>) {
  const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clipboardData: {
    setData: (key: string, value: string) => data.set(key, value),
    getData: (key: string) => data.get(key) ?? "",
  } });
  document.activeElement!.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
}

for (const mode of ["copy", "cut"]) {
  it.each([4, 5] as const)(mode + " and paste preserve literal quotes, edge spaces and empty fields in v%i", version => {
    const source = [['"A"', ' B ', ''], ['"C', 'D"E', '  ']];
    const empty = [["", "", ""], ["", "", ""]];
    open(version, [...source, ...empty]);
    const before = editor.getJSON();
    const cell = focus(0);
    for (const key of ["ArrowDown", "ArrowRight", "ArrowRight"]) {
      cell.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey: true, bubbles: true, cancelable: true }));
    }
    expect(editor.view.dom.querySelectorAll("[data-range-cell]")).toHaveLength(6);
    const data = new Map<string, string>();
    clipboardEvent(mode, data);
    const left = mode === "cut" ? empty : source;
    const rows = () => editor.state.doc.firstChild!.attrs.rows;
    expect(rows()).toEqual([...left, ...empty]);
    focus(2);
    clipboardEvent("paste", data);
    focus(3);
    expect(rows()).toEqual([...left, ...source]);
    expect(data.get("text/plain")).toBe('"""A"""\t" B "\t\n"""C"\t"D""E"\t"  "');
    const template = document.createElement("template");
    template.innerHTML = data.get("text/html")!;
    expect([...template.content.querySelectorAll("td")].map(td => td.textContent)).toEqual(source.flat());
    expect(editor.commands.undo()).toBe(true);
    expect(rows()).toEqual([...left, ...empty]);
    if (mode === "cut") expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(before);
    if (mode === "cut") expect(editor.commands.redo()).toBe(true);
    expect(editor.commands.redo()).toBe(true);
    expect(rows()).toEqual([...left, ...source]);
  });
}
