// @vitest-environment jsdom
// ORIG-VRSTA-WEB: the skeleton the wizard writes keeps no kind of origin; a stash item put back stays unknown_input
// (restored from the device's storage, not typed). The source comes from the evidence pipeline (a click, no key).
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensions, NO_OBSERVATION, sourceOfChange } from "@/editor";

import { insertSkeleton, restoreStashed } from "./left-insert";

function sheet(content: object[]) {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensions(""), content: { type: "doc", content } });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const seen: Transaction[] = [];
  editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
  return { editor, seen };
}
const kindOf = (seen: readonly Transaction[]) => originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION));
const para = (text: string) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
const skeleton = { title: "Izmišljeni naslov", question: "", chapters: ["Uvod", "Zaključak"] };

describe("insertSkeleton", () => {
  it("writes the title and chapters with no kind of origin", () => {
    const { editor, seen } = sheet([para("")]);
    expect(insertSkeleton(editor, skeleton)).toBe(true);
    const headings = editor.getJSON().content!.filter((n) => n.type === "heading").map((n) => (n.content![0] as { text: string }).text);
    expect(headings).toEqual(["Izmišljeni naslov", "Uvod", "Zaključak"]);
    expect(seen.length).toBeGreaterThan(0);
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("unattributed");
    expect(kindOf(seen)).toBeNull();
    editor.destroy();
  });

  it("an empty title heading takes the typed title, also with no kind", () => {
    const { editor, seen } = sheet([{ type: "heading", attrs: { level: 1 } }, para("")]);
    expect(insertSkeleton(editor, skeleton)).toBe(true);
    expect(editor.getJSON().content![0]!.content![0]).toMatchObject({ text: "Izmišljeni naslov" });
    expect(kindOf(seen)).toBeNull();
    editor.destroy();
  });

  it("control: a plain insert with no key is unknown_input", () => {
    const { editor, seen } = sheet([para("")]);
    editor.view.dispatch(editor.state.tr.insertText("Uvod", 1));
    expect(kindOf(seen)).toBe("unknown_input");
    editor.destroy();
  });
});

describe("restoreStashed", () => {
  it("puts the text back as unknown_input, on purpose", () => {
    const { editor, seen } = sheet([para("Izmišljeni tekst.")]);
    expect(restoreStashed(editor, "odloženi izmišljeni odlomak")).toBe(true);
    expect(editor.state.doc.textContent).toContain("odloženi izmišljeni odlomak");
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("unattributed");
    expect(kindOf(seen)).toBe("unknown_input");
    editor.destroy();
  });
});
