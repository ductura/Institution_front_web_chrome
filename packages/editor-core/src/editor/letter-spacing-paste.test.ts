// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

it.each([["20", 20], ["-40", -40], ["999", null], ["-41", null], ["1.5", null], ["0", null], ["x", null]])(
  "pasted letter spacing %s is kept only when the document takes it", (value, twips) => {
    const editor = new Editor({ element: null, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: `<p><span data-letter-spacing="${value}">Riječ</span></p>` });
    try {
      const saved = tiptapToCanonicalV5(editor.getJSON());
      if (!saved.ok) throw new Error(JSON.stringify(saved.errors));
      expect((saved.doc.nodes[0] as { children: unknown[] }).children).toEqual([
        { type: "text", text: "Riječ", marks: twips === null ? [] : [{ type: "letterSpacing", twips }] },
      ]);
    } finally { editor.destroy(); }
  });
