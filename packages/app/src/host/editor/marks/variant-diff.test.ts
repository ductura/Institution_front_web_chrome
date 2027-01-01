// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import * as words from "../../shared/text-diff/word-diff";
import { VARIANT_DIFF_IDLE_MS, VARIANT_DIFF_KEY, variantDiffPlugin, variantDiffs } from "./variant-diff";

vi.mock("../../shared/text-diff/word-diff", { spy: true });

const GROUP = "dddddddd-0000-4000-8000-dddddddddddd";
let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; vi.useRealTimers(); });

function sheet(...blocks: [string, string | null][]) {
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: blocks.map(([text, variantGroup]) => ({ type: "paragraph", attrs: { variantGroup }, content: [{ type: "text", text }] })) },
  });
  const doc = editor.state.doc;
  return variantDiffs(doc, { added: "a", missing: "m" }).find()
    .map((d) => [doc.textBetween(d.from, d.to), (d as unknown as { type: { attrs: { class: string } } }).type.attrs.class]);
}

describe("R-111: differences between a paragraph and its variant", () => {
  it("marks the new words in the variant and the left-out ones in the main paragraph", () => {
    expect(sheet(["Suša traje dugo.", GROUP], ["Suša traje kratko.", GROUP])).toEqual([["dugo", "m"], ["kratko", "a"]]);
  });

  it("marks nothing for equal versions or for paragraphs without a variant", () => {
    expect(sheet(["Isto.", GROUP], ["Isto.", GROUP])).toEqual([]);
    editor?.destroy();
    expect(sheet(["Jedan.", null], ["Drugi.", null])).toEqual([]);
  });
});

it("compares nothing while the typing goes on, once when it rests, and never after the sheet is gone", () => {
  sheet(["Suša traje dugo.", GROUP], ["Suša traje kratko.", GROUP]);
  vi.useFakeTimers();
  editor!.registerPlugin(variantDiffPlugin({ added: "a", missing: "m" }));
  const compared = vi.mocked(words.wordDiff);
  compared.mockClear();
  const end = () => editor!.state.doc.content.size - 1;
  for (const key of " Opet.") {
    editor!.view.dispatch(editor!.state.tr.insertText(key, end()));
    vi.advanceTimersByTime(VARIANT_DIFF_IDLE_MS - 1);
  }
  expect(compared).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(compared).toHaveBeenCalledTimes(1);
  expect(VARIANT_DIFF_KEY.getState(editor!.state)!.find().length).toBeGreaterThan(1);

  editor!.view.dispatch(editor!.state.tr.insertText("!", end()));
  compared.mockClear();
  editor!.unregisterPlugin(VARIANT_DIFF_KEY);
  vi.advanceTimersByTime(VARIANT_DIFF_IDLE_MS);
  expect(compared).not.toHaveBeenCalled();
});
