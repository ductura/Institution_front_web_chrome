// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { act, createElement, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { useSourcePdfs } from "./use-source-pdfs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = "00000000-0000-4000-8000-00000000c0a1";
const B = "00000000-0000-4000-8000-00000000c0a2";
const book = (id: string) => ({ id, type: "book", title: "Ogledni vrt", year: 2026, place: "Ogledni grad",
  publisher: "Ogledni nakladnik", authors: [{ kind: "organization", name: "Ogledni institut" }] });
const pdf = (name: string) => new File(["%PDF-"], name, { type: "application/pdf" });

const editors: Editor[] = [];
function open(...ids: string[]) {
  const editor = new Editor({ extensions: createEditorExtensionsV2(), content: {
    type: "doc", attrs: { sources: ids.map(book) }, content: [{ type: "paragraph" }],
  } });
  editors.push(editor);
  return editor;
}

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  for (const editor of editors.splice(0)) if (!editor.isDestroyed) editor.destroy();
});

function mount(initial: Editor) {
  const host = document.createElement("div");
  let api: ReturnType<typeof useSourcePdfs>;
  let renders = 0;
  function List({ editor, signedOut }: { editor: Editor | null; signedOut: boolean }) {
    api = useSourcePdfs(editor, signedOut);
    renders++;
    return [A, B].map((id) => api.get(id)?.name ?? "-").join(" ");
  }
  root = createRoot(host);
  const show = (editor: Editor | null, signedOut = false) => act(() => {
    root!.render(createElement(StrictMode, null, createElement(List, { editor, signedOut })));
  });
  show(initial);
  return { show, api: () => api, text: () => host.textContent, renders: () => renders };
}

it("only attaches after an accepted source transaction and never writes a file to the work", () => {
  const editor = open(A);
  const list = mount(editor);
  const file = pdf("prvi.pdf");
  const key = new PluginKey("rejectSources");
  const reject = new Plugin({ key, filterTransaction: (tr) => !tr.docChanged });
  editor.registerPlugin(reject);
  act(() => {
    editor.view.dispatch(editor.state.tr.setDocAttribute("sources", [book(A), book(B)]));
    list.api().attach(B, file);
  });
  expect(list.api().get(B)).toBeUndefined();
  editor.unregisterPlugin(key);
  act(() => editor.view.dispatch(editor.state.tr.setDocAttribute("sources", [book(A), book(B)])));
  const doc = editor.state.doc;
  act(() => list.api().attach(B, file));
  expect(list.api().get(B)).toBe(file);
  expect(list.text()).toBe("- prvi.pdf");
  expect(editor.state.doc).toBe(doc);
  const renders = list.renders();
  act(() => { editor.commands.insertContent("Tekst"); editor.commands.setTextSelection(1); });
  expect(list.renders()).toBe(renders);
  expect(list.api().get(B)).toBe(file);
  act(() => list.api().detach(B));
  expect(list.text()).toBe("- -");
});

it("drops a removed or replaced ID, keeps other PDFs and does not restore files on undo", () => {
  const editor = open(A, B);
  const list = mount(editor);
  act(() => { list.api().attach(A, pdf("a.pdf")); list.api().attach(B, pdf("b.pdf")); });
  act(() => editor.view.dispatch(editor.state.tr.setDocAttribute("sources", [{ ...book(B), title: "Ispravljen naslov" }])));
  expect(list.text()).toBe("- b.pdf");
  act(() => { expect(editor.commands.undo()).toBe(true); });
  expect(editor.state.doc.attrs.sources).toHaveLength(2);
  expect(list.api().get(A)).toBeUndefined();
  expect(list.text()).toBe("- b.pdf");
});

it("does not transfer a file to another ID or revive it on undo and redo", () => {
  const editor = open(A);
  const list = mount(editor);
  const file = pdf("stari.pdf");
  act(() => list.api().attach(A, file));
  act(() => editor.view.dispatch(editor.state.tr.setDocAttribute("sources", [book(B)])));
  expect(list.text()).toBe("- -");
  act(() => list.api().attach(B, file));
  expect(list.text()).toBe("- stari.pdf");
  act(() => { expect(editor.commands.undo()).toBe(true); });
  expect(editor.state.doc.attrs.sources[0].id).toBe(A);
  expect(list.text()).toBe("- -");
  act(() => { expect(editor.commands.redo()).toBe(true); });
  expect(editor.state.doc.attrs.sources[0].id).toBe(B);
  expect(list.api().get(B)).toBeUndefined();
});

it("isolates the same source ID across editors, sign-out, destruction and unmount", () => {
  const first = open(A), second = open(A);
  const list = mount(first);
  const stale = list.api();
  const file = pdf("privatno.pdf");
  act(() => stale.attach(A, file));
  list.show(second);
  expect(stale.get(A)).toBeUndefined();
  act(() => stale.attach(A, file));
  expect(stale.get(A)).toBeUndefined();
  expect(list.text()).toBe("- -");
  const beforeSignOut = list.api();
  act(() => beforeSignOut.attach(A, file));
  list.show(second, true);
  expect(beforeSignOut.get(A)).toBeUndefined();
  act(() => list.api().attach(A, file));
  expect(list.api().get(A)).toBeUndefined();
  list.show(second);
  act(() => beforeSignOut.attach(A, file));
  expect(list.text()).toBe("- -");
  act(() => list.api().attach(A, file));
  act(() => second.destroy());
  expect(list.text()).toBe("- -");
  expect(list.api().get(A)).toBeUndefined();
  list.show(null);
  list.show(first);
  expect(list.text()).toBe("- -");
  const last = list.api();
  act(() => last.attach(A, file));
  act(() => root!.unmount());
  root = undefined;
  act(() => last.attach(A, file));
  expect(last.get(A)).toBeUndefined();
});
