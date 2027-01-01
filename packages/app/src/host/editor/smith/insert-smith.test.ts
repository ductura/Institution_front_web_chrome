// @vitest-environment jsdom
// ORIG-VRSTA-WEB: the steps the tool writes are the application's text, never `unknown_input`. Invented text only.
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { expect, it } from "vitest";

import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { NO_OBSERVATION, sourceOfChange } from "@/editor";
import { originOfChange } from "../../../../../../src/components/editor/origin/origin-tracker";
import { insertSmith } from "./insert-smith";

it("marks the inserted picture and steps as put in by the application", () => {
  const editor = new Editor({
    element: null, extensions: createEditorExtensionsV4(""),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Sintetični tekst." }] }] },
  });
  Object.defineProperty(editor, "isEditable", { get: () => true, configurable: true });
  Object.defineProperty(editor, "isDestroyed", { get: () => false, configurable: true });
  const seen: Transaction[] = [];
  editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
  const stored = { attachmentId: "33333333-3333-4333-8333-333333333333", attachmentSha256: "a".repeat(64) };
  expect(insertSmith(editor, stored, ["Korak."])).toBe(true);
  expect(originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION))).not.toBe("unknown_input");
});
