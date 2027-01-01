// @vitest-environment jsdom
// ED-POB-116: small capitals and letter spacing keep their place in the document that is saved.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { LetterSpacingField, setLetterSpacing } from "./LetterSpacing";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("sets, reads and removes letter spacing, and the saved document is valid v5", () => {
  const editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1" }, content: [{ type: "text", text: "Naslov" }] }] } });
  editor.commands.setTextSelection({ from: 1, to: 7 });
  editor.commands.toggleMark("smallCaps");
  setLetterSpacing(editor, 40);
  const saved = tiptapToCanonicalV5(editor.getJSON() as never);
  expect(saved.ok ? [] : saved.errors).toEqual([]);
  if (!saved.ok) return;
  expect(JSON.stringify(saved.doc)).toContain('"marks":["smallCaps",{"twips":40,"type":"letterSpacing"}]');
  const host = document.createElement("div");
  const root = createRoot(host);
  const show = () => act(() => root.render(createElement(LetterSpacingField, { editor, onPick: () => undefined })));
  show();
  expect(host.querySelector("select")!.value).toBe("40");
  editor.commands.setTextSelection({ from: 1, to: 3 });
  setLetterSpacing(editor, 0);
  editor.commands.setTextSelection({ from: 1, to: 7 });
  show();
  expect(host.querySelector("select")!.value).toBe("");
  act(() => root.unmount());
  editor.destroy();
});
