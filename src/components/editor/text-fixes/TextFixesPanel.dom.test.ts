// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { createEditorExtensionsV4 } from "@/editor";
import { TextFixesPanel, type TextFixesPanelProps } from "./TextFixesPanel";
import { textFixesMessagesHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type Commit = NonNullable<TextFixesPanelProps["commitFix"]>;
const original = "Dva  razmaka , zarez.";
let editor: Editor;
let root: Root;

function mount(commitFix?: Commit) {
  editor = new Editor({ extensions: createEditorExtensionsV4(), content: { type: "doc", content: [{
    type: "paragraph", attrs: { nodeId: "11111111-1111-4111-8111-111111111111" },
    content: [{ type: "text", text: original }],
  }] } });
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const render = (documentId: string) => act(() => root.render(h(TextFixesPanel, {
    editor, documentId, enabledCheckIds: ["fix"], onJump: vi.fn(), commitFix,
  })));
  render("prvi");
  return { host, render };
}
const button = (label: string, host: ParentNode = document) =>
  [...host.querySelectorAll("button")].find(b => b.textContent === label)!;
afterEach(() => {
  act(() => root?.unmount());
  editor?.destroy();
  document.body.replaceChildren();
});

it("keeps local corrections synchronous and undoable without a host", () => {
  mount();
  act(() => button(t.fixOne).click());
  expect(editor.state.doc.textContent).toBe("Dva razmaka , zarez.");
  act(() => button(t.undo).click());
  expect(editor.state.doc.textContent).toBe(original);
});

it("applies the whole batch once through the writer, reports its message and undoes it together", async () => {
  const write = vi.fn<Commit>(async (tr, current) => {
    await Promise.resolve();
    expect(current()).toBe(true);
    editor.view.dispatch(tr);
    return { applied: true, message: "Provjerite spremanje." };
  });
  const { host } = mount(write);
  const all = button(t.fixAll.replace("{n}", "2"));
  await act(async () => { all.click(); all.click(); });
  expect(write).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain("Provjerite spremanje.");
  expect(editor.state.doc.textContent).toBe("Dva razmaka, zarez.");
  act(() => button(t.undo).click());
  expect(editor.state.doc.textContent).toBe(original);
});

it("does not bypass a refused checkpoint in the guided walk", async () => {
  const write = vi.fn<Commit>().mockResolvedValue({ applied: false, message: "Nije spremljeno." });
  const { host } = mount(write);
  act(() => button(t.step.start).click());
  await act(async () => button(t.fixOne, host.querySelector('[role="group"]')!).click());
  expect(write).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain("Nije spremljeno.");
  expect(editor.state.doc.textContent).toBe(original);
  expect(button(t.undo)).toBeUndefined();
});

it.each(["work", "edit", "close"])("invalidates a pending correction on %s", async change => {
  let finish!: () => void;
  const wait = new Promise<void>(resolve => { finish = resolve; });
  const write = vi.fn<Commit>(async (tr, current) => {
    await wait;
    if (current()) editor.view.dispatch(tr);
    return { applied: false, message: "Odgovor prvog rada." };
  });
  const { host, render } = mount(write);
  act(() => button(t.fixOne).click());
  const current = write.mock.calls[0]![1];
  expect(current()).toBe(true);
  if (change === "work") render("drugi");
  if (change === "close") act(() => root.render(null));
  if (change === "edit") act(() => editor.view.dispatch(editor.state.tr.insertText("A", 1)));
  expect(current()).toBe(false);
  await act(async () => finish());
  expect(editor.state.doc.textContent).toBe(change === "edit" ? "A" + original : original);
  if (change !== "edit") expect(host.textContent).not.toContain("Odgovor prvog rada.");
});
