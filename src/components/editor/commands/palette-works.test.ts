// @vitest-environment jsdom
// NAR-1: a command the student is offered works, or is not offered: underline, the keys beside the lists and the quote, "/".
import { Editor } from "@tiptap/core";
import { describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2, createEditorExtensionsV4 } from "@/editor";
import { listenUnderlineKey } from "../../../../packages/app/src/host/editor/toolbar/underline-tool";
import { setActiveSpelling } from "../../../../packages/app/src/host/editor/spelling/active-spelling";
import type { SpellingController } from "../spelling";
import { editorSpellingHr } from "../spelling/messages.hr";
import { editorTriggersHr } from "../triggers/messages.hr";
import { paletteActions } from "./palette";

const content = { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2" }, content: [{ type: "text", text: "Ogledni redak." }] }] };
const open = (extensions = createEditorExtensionsV4()) => new Editor({ element: document.createElement("div"), extensions, content });
const find = (editor: Editor, id: string) => paletteActions(editor, () => {}).find((action) => action.id === id);

describe("NAR-1: every offered command works", () => {
  it("runs underline once, where the work takes it", () => {
    const editor = open();
    const stop = listenUnderlineKey(editor, () => {});
    editor.commands.selectAll();
    const underline = find(editor, "underline")!;
    expect(underline).toMatchObject({ label: "Podcrtano", hint: "Ctrl+U", group: "Oblikovanje", disabled: false });
    expect(find(editor, "sample:underline")).toBeUndefined();
    underline.run!();
    expect(editor.isActive("underline")).toBe(true);
    // A read-only work lists no command that writes.
    editor.setEditable(false);
    expect(find(editor, "underline")).toBeUndefined();
    editor.setEditable(true);
    expect(find(editor, "underline")).toBeDefined();
    stop();
    expect(find(editor, "underline")).toBeUndefined();
    editor.destroy();
  });

  it("does not offer underline to run where the work has no such mark", () => {
    const editor = open(createEditorExtensionsV2());
    const stop = listenUnderlineKey(editor, () => {});
    expect(find(editor, "underline")).toBeUndefined();
    expect(find(editor, "sample:underline")?.disabled).toBe(true);
    stop();
    editor.destroy();
  });

  it("names the keys of the list and the quote", () => {
    const editor = open();
    expect(find(editor, "bulletItem")?.hint).toBe("Ctrl+Shift+8");
    expect(find(editor, "quote")?.hint).toBe("Ctrl+Shift+9");
    editor.destroy();
  });

  it("says what the spelling check found, also when that is nothing or it is off", async () => {
    const editor = open();
    const checker = { status: "off", isOn: false, toggle() { this.isOn = true; this.status = "on"; }, subscribe: () => () => {} };
    setActiveSpelling(checker as unknown as SpellingController);
    const said: string[] = [];
    const run = async (id: string) => {
      const before = said.length;
      paletteActions(editor, () => {}, undefined, false, (text) => said.push(text)).find((action) => action.id === id)!.run!();
      await vi.waitFor(() => expect(said).toHaveLength(before + 1));
    };
    await run("spellingNext");
    await run("spellingToggle");
    await run("spellingNext");
    expect(said).toEqual([editorSpellingHr.toastNotOn, editorSpellingHr.toastOn, editorSpellingHr.toastNone]);
    // On by default, but its dictionary is still loading or did not come: neither is "off".
    for (const [status, text] of [["loading", editorSpellingHr.toastLoading], ["fail", editorSpellingHr.toastFailed]] as const) {
      Object.assign(checker, { status, isOn: false });
      await run("spellingNext");
      expect(said.at(-1)).toBe(text);
    }
    setActiveSpelling(null);
    editor.destroy();
  });

  it("offers a student no teacher's round after \"/\"", () => {
    expect(Object.keys(editorTriggersHr.command)).not.toContain("runda");
  });
});
