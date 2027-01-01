// @vitest-environment jsdom
// What the sheet shows while the formula library is on its way, and when it cannot be had.
import type { JSONContent } from "@tiptap/core";
import katex from "katex";
import { expect, it, vi } from "vitest";

it("shows the source with a note on failure and draws once the library arrives", async () => {
  vi.resetModules();
  const store = await import("./katex.ts");
  const { formulaViewPlugin } = await import("./formula-view.ts");
  const { formulaHostHr } = await import("./messages.hr.ts");
  const { Editor } = await import("@tiptap/core");
  const { createEditorExtensionsV4 } = await import("../../../../../editor-core/src/editor/schema");
  const { V4_CORE_EXTENSIONS } = await import("../../../../../editor-core/src/editor/extensions-v4");
  await store.loadKatex(() => Promise.reject(new Error("offline")));
  const host = document.body.appendChild(document.createElement("div"));
  const editor = new Editor({
    element: host, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "inlineFormula", attrs: { tex: "x^2" } }] }] } as JSONContent,
  });
  editor.registerPlugin(formulaViewPlugin(() => {}, () => true));
  const formula = () => host.querySelector("[data-inline-formula]")!;
  expect(formula().textContent).toBe(`x^2 (${formulaHostHr.loadFailed})`);
  expect(editor.state.doc.firstChild?.firstChild?.attrs.tex).toBe("x^2");
  await store.loadKatex(async () => ({ default: katex }));
  expect(formula().querySelector(".katex")).not.toBeNull();
  expect(formula().textContent).not.toContain(formulaHostHr.loadFailed);
  editor.destroy();
  host.remove();
});
