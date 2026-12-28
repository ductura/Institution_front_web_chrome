// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { BareEditorProvider } from "@/components/editor/LocalDocument";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { Stash } from "./LeftSectionsHost";
import { MAX_STASH, MAX_STASH_TEXT, storageKey } from "./left-model";
import { leftHr as t } from "./messages.hr";
import { readStashRange } from "./stash-selection";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const workId = "safe-selection";
const key = storageKey("stash", workId);
const text = (value: string): JSONContent => ({ type: "text", text: value });
const para = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const old = { id: "kept", text: "Stari isječak", at: "2026-01-01" };
let cleanup: (() => void) | undefined;

async function mount(content: JSONContent[], from: number, to: number, items = [old]) {
  localStorage.setItem(key, JSON.stringify(items));
  const editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: content.map((block, i) => ({ ...block, attrs: { nodeId: `00000000-0000-4000-8000-00000000000${i}` } })) },
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  cleanup = () => { act(() => root.unmount()); host.remove(); editor.destroy(); };
  editor.commands.setTextSelection({ from, to });
  const show = (id: string) => act(async () => {
    root.render(<BareEditorProvider editor={editor}><Stash workId={id} /></BareEditorProvider>);
  });
  await show(workId);
  const click = async () => { await act(async () => { host.querySelector("button")!.click(); }); };
  return { editor, host, click, show };
}

afterEach(() => {
  cleanup?.();
  vi.restoreAllMocks();
  localStorage.removeItem(key);
});

it.each([
  { name: "footnote", content: [para(text("abc"), { type: "footnote", attrs: { text: "Bilješka" } }, text("def"))], to: 7 },
  { name: "two partial paragraphs", content: [para(text("abc")), para(text("def"))], to: 8 },
  { name: "formatting", content: [para({ ...text("abc"), marks: [{ type: "bold" }] })], to: 4 },
])("leaves $name and earlier snippets untouched", async ({ name, content, to }) => {
  const { editor, host, click } = await mount(content, 2, to);
  const before = editor.getJSON();
  await click();
  expect(editor.getJSON()).toEqual(before);
  expect(host.querySelector('[role="status"]')?.textContent).toBe(name === "footnote" ? t.stash.embedded : t.stash.complex);
  expect(localStorage.getItem(key)).toBe(JSON.stringify([old]));
});

it("cuts only the selected plain characters and restores markup literally", async () => {
  const { editor, host, click } = await mount([para(text("a<b> c"), { type: "footnote", attrs: { text: "Bilješka" } })], 2, 6);
  await click();
  expect(editor.state.doc.textContent).toBe("ac");
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual([expect.objectContaining({ text: "<b> " }), old]);
  await act(async () => { host.querySelector<HTMLButtonElement>("li button")!.click(); });
  expect(editor.state.doc.textContent).toBe("a<b> c");
  expect(editor.state.doc.child(0).lastChild?.attrs.text).toBe("Bilješka");
  expect(localStorage.getItem(key)).toBe(JSON.stringify([old]));
});

it("does not delete or show a new snippet if the browser refuses the write", async () => {
  const { editor, host, click } = await mount([para(text("abc"))], 1, 4);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  await click();
  expect(editor.state.doc.textContent).toBe("abc");
  expect(host.querySelectorAll("li")).toHaveLength(1);
  expect(host.querySelector('[role="status"]')?.textContent).toBe(t.stash.notKept);
  expect(localStorage.getItem(key)).toBe(JSON.stringify([old]));
});

it("does not evict an older snippet to cut a new one", async () => {
  const items = Array.from({ length: MAX_STASH }, (_, i) => ({ ...old, id: String(i) }));
  const { editor, host, click } = await mount([para(text("abc"))], 1, 4, items);
  await click();
  expect(editor.state.doc.textContent).toBe("abc");
  expect(host.querySelector('[role="status"]')?.textContent).toBe(t.stash.full);
  expect(localStorage.getItem(key)).toBe(JSON.stringify(items));
});

it("refuses a new cut beyond the snippet length limit", async () => {
  const value = "a".repeat(MAX_STASH_TEXT + 1);
  const { editor, host, click } = await mount([para(text(value))], 1, value.length + 1);
  await click();
  expect(editor.state.doc.textContent).toBe(value);
  expect(host.querySelector('[role="status"]')?.textContent).toBe(t.stash.tooLong);
  expect(readStashRange(editor.state.doc, 1, MAX_STASH_TEXT + 1).kind).toBe("ready");
});

it("accepts a plain paste but does not drop a linked source", async () => {
  const pasted = (sourceId: string | null) => ({ ...text("abc"), marks: [{ type: "paste", attrs: { pasteId: "paste", sourceId } }] });
  const { editor } = await mount([para(pasted(null), pasted("linked"))], 1, 4);
  expect(readStashRange(editor.state.doc, 1, 4)).toEqual({ kind: "ready", text: "abc" });
  expect(readStashRange(editor.state.doc, 1, 5)).toEqual({ kind: "complex" });
});

const legacy = { ...old, text: "a".repeat(MAX_STASH_TEXT) + " završetak" };

it("keeps the complete legacy snippet in storage when adding another selection", async () => {
  const { click } = await mount([para(text("abc"))], 1, 4, [legacy]);
  await click();
  const saved = JSON.parse(localStorage.getItem(key)!);
  expect(saved).toHaveLength(2);
  expect(saved[0].text).toBe("abc");
  expect(saved[1].text.length).toBe(legacy.text.length);
  expect(saved[1]).toEqual(legacy);
});

it("restores a legacy snippet beyond today's limit without dropping its tail", async () => {
  const { editor, host } = await mount([para(text("ab"))], 2, 2, [legacy]);
  await act(async () => { host.querySelector<HTMLButtonElement>("li button")!.click(); });
  expect(editor.state.doc.textContent.length).toBe(legacy.text.length + 2);
  expect(editor.state.doc.textContent).toBe(`a${legacy.text}b`);
  expect(localStorage.getItem(key)).toBe("[]");
});

it("keeps each work's earlier snippets when the panel changes work before a cut", async () => {
  const otherKey = storageKey("stash", "other-work");
  const other = { ...old, id: "other", text: "Drugi isječak" };
  const { click, show } = await mount([para(text("abc"))], 1, 4);
  localStorage.setItem(otherKey, JSON.stringify([other]));
  try {
    await show("other-work");
    await click();
    expect(JSON.parse(localStorage.getItem(otherKey)!)).toEqual([expect.objectContaining({ text: "abc" }), other]);
    expect(localStorage.getItem(key)).toBe(JSON.stringify([old]));
  } finally { localStorage.removeItem(otherKey); }
});

it.each(["restore", "remove"] as const)("preserves a newer snippet on %s before the other tab's storage event", async (action) => {
  const { editor, host } = await mount([para(text("ab"))], 2, 2);
  const newer = { id: "new", text: "Noviji", at: "2026-01-02", extra: true };
  const button = [...host.querySelectorAll<HTMLButtonElement>("li button")].find((b) => b.textContent === t.stash[action])!;
  localStorage.setItem(key, JSON.stringify([newer, old]));
  await act(async () => { button.click(); });
  expect(editor.state.doc.textContent).toBe(action === "restore" ? `a${old.text}b` : "ab");
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual([newer]);
  expect(host.querySelector("li span")?.textContent).toBe(newer.text);
});

it("does not restore stale text or remove its replacement with the same id", async () => {
  const { editor, host } = await mount([para(text("ab"))], 2, 2);
  const changed = { ...old, text: "Izmijenjeno" };
  localStorage.setItem(key, JSON.stringify([changed]));
  await act(async () => { host.querySelector<HTMLButtonElement>("li button")!.click(); });
  expect(editor.state.doc.textContent).toBe("ab");
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual([changed]);
  expect(host.querySelector("li span")?.textContent).toBe(changed.text);
  expect(host.querySelector('[role="status"]')?.textContent).toBe(t.stash.unavailable);
});

it("rechecks the list if restoring text triggers another save", async () => {
  const { editor, host } = await mount([para(text("ab"))], 2, 2);
  const added = { ...old, id: "another" };
  editor.on("update", () => { localStorage.setItem(key, JSON.stringify([added, old])); });
  await act(async () => { host.querySelector<HTMLButtonElement>("li button")!.click(); });
  expect(editor.state.doc.textContent).toBe(`a${old.text}b`);
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual([added]);
});

it("retains the snippet when the editor filters the restore transaction and lets the student retry", async () => {
  const { editor, host } = await mount([para(text("ab"))], 2, 2);
  let locked = true;
  editor.registerPlugin(new Plugin({ filterTransaction: (tr) => !locked || !tr.docChanged }));
  const restore = host.querySelector<HTMLButtonElement>("li button")!;
  await act(async () => restore.click());
  expect(editor.state.doc.textContent).toBe("ab");
  expect(localStorage.getItem(key)).toBe(JSON.stringify([old]));
  expect(host.querySelector('[role="status"]')?.textContent).toBe(t.stash.restoreFailed);
  locked = false;
  await act(async () => restore.click());
  expect(editor.state.doc.textContent).toBe(`a${old.text}b`);
  expect(localStorage.getItem(key)).toBe("[]");
});

it("clears the failed write message when switching works", async () => {
  const { click, show, host } = await mount([para(text("abc"))], 1, 4);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  await click();
  expect(host.querySelector('[role="status"]')?.textContent).toBe(t.stash.notKept);
  await show("other-work");
  expect(host.querySelector('[role="status"]')?.textContent).toBe("");
  expect(host.textContent).not.toContain(old.text);
});

it.each([true, false])("keeps focus in the panel when deleting the last snippet (editable: %s)", async (editable) => {
  const { host, editor } = await mount([para(text("ab"))], 2, 2);
  if (!editable) await act(async () => editor.setEditable(false));
  const remove = host.querySelector<HTMLButtonElement>("li button:last-child")!;
  remove.focus();
  expect(document.activeElement).toBe(remove);
  await act(async () => remove.click());
  expect(host.querySelector("li")).toBeNull();
  expect(host.contains(document.activeElement)).toBe(true);
  if (editable) expect(document.activeElement).toBe(host.querySelector("button"));
});

it("ED-POB-84: sets aside two complete paragraphs and restores both, including literal text and undo", async () => {
  const lines = ["Ogledni mlin melje samo kad potok nabuja.", "Oznaka <b>brašno</b> stoji doslovno."];
  const { editor, host, click } = await mount(lines.map(line => para(text(line))), 1, 3 + lines.join("").length, []);
  // The keyboard selection in vrati-odlozeno.spec.ts starts at the end and extends to the beginning.
  await act(async () => { editor.commands.setTextSelection({ from: editor.state.doc.content.size - 1, to: 1 }); });
  await click();
  expect(editor.state.doc.textContent).toBe("");
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual([expect.objectContaining({ text: lines.join("\n") })]);
  await act(async () => { host.querySelector<HTMLButtonElement>("li button")!.click(); });
  const restored = () => editor.state.doc.content.content.map(node => node.textContent);
  expect(restored()).toEqual(lines);
  expect(host.querySelectorAll("li")).toHaveLength(0);
  await act(async () => { editor.commands.undo(); });
  expect(editor.state.doc.textContent).toBe("");
  expect(host.querySelectorAll("li")).toHaveLength(1);
  await act(async () => { editor.commands.redo(); });
  expect(restored()).toEqual(lines);
  expect(host.querySelectorAll("li")).toHaveLength(0);
});

it("keeps an empty paragraph between two plain ones", async () => {
  const { editor } = await mount([para(text("A")), para(), para(text("B"))], 1, 7);
  expect(readStashRange(editor.state.doc, 1, 7)).toEqual({ kind: "ready", text: "A\n\nB" });
});

it.each([
  { name: "heading", middle: { type: "heading", content: [text("B")] } },
  { name: "source", middle: para({ ...text("B"), marks: [{ type: "paste", attrs: { sourceId: "linked" } }] }) },
  { name: "bold", middle: para({ ...text("B"), marks: [{ type: "bold" }] }) },
])("does not flatten a $name between plain paragraphs", async ({ middle }) => {
  const { editor, click } = await mount([para(text("A")), middle, para(text("C"))], 1, 8);
  const before = editor.getJSON();
  await click();
  expect(editor.getJSON()).toEqual(before);
  expect(localStorage.getItem(key)).toBe(JSON.stringify([old]));
});

it("counts a paragraph separator once at the storage limit and leaves partial blocks untouched", async () => {
  const part = "a".repeat(MAX_STASH_TEXT - 2);
  const { editor } = await mount([para(text(part)), para(text("b")), para(text("c"))], 1, 2);
  const doc = editor.state.doc;
  expect(readStashRange(doc, 1, MAX_STASH_TEXT + 2)).toEqual({ kind: "ready", text: part + "\nb" });
  expect(readStashRange(doc, 1, doc.content.size - 1)).toEqual({ kind: "tooLong" });
  expect(readStashRange(doc, 2, MAX_STASH_TEXT + 2)).toEqual({ kind: "complex" });
  expect(readStashRange(doc, 1, MAX_STASH_TEXT + 1)).toEqual({ kind: "complex" });
});
