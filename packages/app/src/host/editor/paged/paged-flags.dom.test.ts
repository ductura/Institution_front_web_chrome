// @vitest-environment jsdom
// ED-POB-119: the measured blocks carry what the paragraph or its style says about page breaks.
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { measureBlocks } from "./paged-plugin";

it("passes the page break settings of each block to the pagination", () => {
  const style = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const paragraph = (n: number, layout: object | null, named: string | null = null) => ({
    type: "paragraph", attrs: { nodeId: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${n}`, layout, style: named },
    content: [{ type: "text", text: "Tekst" }],
  });
  const editor = new Editor({ element: document.body.appendChild(document.createElement("div")),
    enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
    content: { type: "doc", attrs: { paragraphStyles: [{ id: style, name: "Uz sljedeći", layout: { keepWithNext: true } }] }, content: [
      paragraph(1, { keepTogether: true, pageBreakBefore: true, widowControl: false }),
      paragraph(2, null, style),
      paragraph(3, null),
    ] } });
  const [first, second, third] = measureBlocks(editor.view);
  expect(first).toMatchObject({ breakBefore: true, loose: true });
  expect(first!.lines).toBeUndefined();
  expect(second).toMatchObject({ keepNext: true });
  expect(second!.lines).toBeDefined();
  expect(third).not.toHaveProperty("keepNext");
  expect(third).not.toHaveProperty("breakBefore");
  editor.destroy();
});
