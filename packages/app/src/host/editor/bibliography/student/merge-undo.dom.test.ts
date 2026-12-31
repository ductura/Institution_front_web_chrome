// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createEditorExtensionsV2, createEditorExtensionsV4 } from "@/editor";
import { mergeSourcesTransaction } from "./duplicates";
import { bibliographyStudentHr as t } from "./messages.hr";

let current: Editor | null = null;
vi.mock("@/client/time-machine", async load => ({
  ...await load<object>(), postTimeMachineCheckpoint: async () => ({ kind: "saved", revision: 1 }),
}));
vi.mock("@/components/editor/LocalDocument", () => ({
  useLocalEditor: () => current, useLocalDocumentId: () => "d", useLocalSignedOut: () => false,
  useLocalIsolatedEditIfAny: () => ({
    run: async (operation: (context: object) => Promise<boolean>) => ({ kind: "confirmed", value: await operation({
      editor: current, before: { revision: 1 }, current: () => true,
      apply(tr: Editor["state"]["tr"]) {
        current!.view.dispatch(tr);
        return current!.state.doc.eq(tr.doc);
      },
    }) }),
  }),
}));
const { StudentBibliographyHost } = await import("./StudentBibliographyHost");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const P = "33333333-3333-4333-8333-333333333333";
const source = (id: string, extra: object = {}) => ({
  id, type: "article", authors: [{ kind: "person", family: "Primjer", given: "Ana" }], year: 2020, title: "Ogledni članak", journal: "Ogledni časopis", ...extra,
});
const sources = [source(A), source(B, { pages: "1–9" })];

/** Every cited id that the work has no source for. */
function orphans(editor: Editor) {
  const listed = new Set((editor.state.doc.attrs.sources as { id: string }[]).map((s) => s.id));
  const out: string[] = [];
  editor.state.doc.descendants((node) => { if (node.type.name === "citation" && !listed.has(node.attrs.sourceId)) out.push(node.attrs.sourceId); });
  return out;
}

async function withDoubles(check: (view: { editor: Editor; host: HTMLElement; click: (label: string) => Promise<void> }) => Promise<void>) {
  const editor = new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc", attrs: { sources },
    content: [{ type: "paragraph", attrs: { nodeId: P }, content: [{ type: "text", text: "Tekst " }, { type: "citation", attrs: { sourceId: B, locator: "7" } }] }] } });
  current = editor;
  const host = document.createElement("div");
  document.body.append(editor.view.dom, host);
  const root = createRoot(host);
  const click = async (label: string) => act(async () => {
    [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!.click();
    await vi.dynamicImportSettled();
  });
  try {
    await act(async () => root.render(createElement(StudentBibliographyHost, { documentId: "d", editor })));
    await check({ editor, host, click });
  } finally {
    act(() => root.unmount());
    host.remove();
    editor.view.dom.remove();
    editor.destroy();
    current = null;
  }
}

const hasUndo = (host: HTMLElement) => [...host.querySelectorAll("button")].some((b) => b.textContent === t.mergeUndo);

it("shows how many citations each double has, and takes a join back without leaving a citation without its source", async () => {
  await withDoubles(async ({ editor, host, click }) => {
    expect(host.textContent).toContain(t.mergeCited(0));
    expect(host.textContent).toContain(t.mergeCited(1));
    expect(hasUndo(host)).toBe(false);
    await click(`${t.mergeKeepFirst}: Ogledni članak`);
    expect(editor.state.doc.attrs.sources).toHaveLength(1);
    expect(orphans(editor)).toEqual([]);
    await click(t.mergeUndo);
    expect(editor.state.doc.attrs.sources).toEqual(sources);
    expect(orphans(editor)).toEqual([]);
    expect(host.textContent).toContain(t.mergeUndone);
    expect(hasUndo(host)).toBe(false);
  });
});

it("does not undo later typing in place of the join", async () => {
  await withDoubles(async ({ editor, host, click }) => {
    await click(`${t.mergeKeepFirst}: Ogledni članak`);
    act(() => void editor.commands.insertContentAt(1, "Novo "));
    if (hasUndo(host)) await click(t.mergeUndo);
    expect(editor.state.doc.textContent).toContain("Novo ");
    expect(editor.state.doc.attrs.sources).toHaveLength(1);
    expect(orphans(editor)).toEqual([]);
  });
});

it("does not claim the join was taken back when undo only reverts typing deleted again", async () => {
  await withDoubles(async ({ editor, host, click }) => {
    await click(`${t.mergeKeepFirst}: Ogledni članak`);
    await new Promise((resolve) => setTimeout(resolve, 600));
    act(() => void editor.commands.insertContentAt(1, "Novo "));
    await new Promise((resolve) => setTimeout(resolve, 600));
    act(() => void editor.commands.deleteRange({ from: 1, to: 6 }));
    // The panel reads the document again only after typing pauses.
    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
    const after = editor.state.doc.toJSON();
    await click(t.mergeUndo);
    expect(host.textContent).not.toContain(t.mergeUndone);
    expect(host.textContent).toContain(t.mergeUndoLate);
    expect(editor.state.doc.toJSON()).toEqual(after);
    expect(orphans(editor)).toEqual([]);
  });
});

it("keeps the source that pasted text names, since that mark cannot be moved to another one", () => {
  const editor = new Editor({ extensions: createEditorExtensionsV4(""), content: { type: "doc", attrs: { sources }, content: [
    { type: "paragraph", attrs: { nodeId: P }, content: [{ type: "text", text: "Preuzeto", marks: [{ type: "paste", attrs: { pasteId: "44444444-4444-4444-8444-444444444444", sourceId: B } }] }] }] } });
  expect(mergeSourcesTransaction(editor.state, A, B)).toBeNull();
  expect(mergeSourcesTransaction(editor.state, B, A)).not.toBeNull();
  editor.destroy();
});
