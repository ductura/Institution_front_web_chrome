// @vitest-environment jsdom
// ED-94: the prototype's Fraze, the dialog and putting a phrase at the caret. Invented text.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Transaction } from "@tiptap/pm/state";

import { BareEditorProvider } from "@/components/editor/LocalDocument";
import { claimDevice } from "@/client/device-forget";
import { expansionPlugin, readExpansions, saveExpansions } from "./expansion";
import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensionsV2, NO_OBSERVATION, sourceOfChange } from "@/editor";

import { hintsHr } from "../hints/messages.hr";
import { addOwnPhrase, insertPhrase, parseOwnPhrases, PHRASE_GROUPS, phrasesHr as t } from "./phrases";
import { PhrasesDialog } from "./PhrasesDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

function editorWith(text: string, editable = true) {
  return new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable, content: {
    type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2" }, content: text ? [{ type: "text", text }] : [] },
    ] } });
}
const selected = (editor: Editor) => editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to);

let editor: Editor | null = null;
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  editor?.destroy(); editor = null;
  act(() => root?.unmount()); root = null;
  host?.remove(); host = null;
  window.localStorage.clear();
});

describe("Fraze (ED-94)", () => {
  it("has the prototype's seven groups, Prijelaz fifth and the same as the hint's", () => {
    expect(PHRASE_GROUPS.map((g) => g.name)).toEqual(["Uvod i cilj", "Pregled literature", "Argument", "Ograda", "Prijelaz", "Primjer", "Zaključak"]);
    expect(PHRASE_GROUPS[4]!.phrases).toEqual(hintsHr.trans.list);
    expect(PHRASE_GROUPS.reduce((n, g) => n + g.phrases.length, 0)).toBe(26);
  });

  it("puts a phrase at the caret with a space, and selects its first …", () => {
    editor = editorWith("Ogledni tekst.");
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    expect(insertPhrase(editor, "Prema …, …")).toBe(true);
    expect(editor.state.doc.textContent).toBe("Ogledni tekst. Prema …, …");
    expect(selected(editor)).toBe("…");
    expect(editor.state.selection.from).toBe(1 + "Ogledni tekst. Prema ".length);
  });

  it("adds no space at the start of a paragraph or after one, and replaces a selection", () => {
    editor = editorWith("");
    insertPhrase(editor, "Međutim, …");
    expect(editor.state.doc.textContent).toBe("Međutim, …");
    editor.destroy();
    editor = editorWith("Stara riječ");
    editor.commands.setTextSelection({ from: 7, to: 12 });
    insertPhrase(editor, "Primjerice, …");
    expect(editor.state.doc.textContent).toBe("Stara Primjerice, …");
  });

  it("ORIG-VRSTA-WEB: the phrase keeps no kind of origin; a plain insert with no key is unknown_input", () => {
    editor = editorWith("Ogledni tekst.");
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    const seen: Transaction[] = [];
    editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
    expect(insertPhrase(editor, "Prema …, …")).toBe(true);
    expect(seen.length).toBeGreaterThan(0);
    const source = sourceOfChange(seen, NO_OBSERVATION);
    expect(source).toBe("unattributed");
    expect(originOfChange(seen, source)).toBeNull();
    const control: Transaction[] = [];
    editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) control.push(transaction); });
    editor.view.dispatch(editor.state.tr.insertText("Tuđi tekst", 1));
    expect(originOfChange(control, sourceOfChange(control, NO_OBSERVATION))).toBe("unknown_input");
  });

  it("leaves a submitted work alone", () => {
    editor = editorWith("Ogledni tekst.", false);
    expect(insertPhrase(editor, "Zaključno, …")).toBe(false);
    expect(editor.state.doc.textContent).toBe("Ogledni tekst.");
  });

  it("shows the groups as chips and gives the chosen phrase", () => {
    const picked: string[] = [];
    let closed = 0;
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => { root!.render(h(PhrasesDialog, { onPick: (p) => picked.push(p), onClose: () => { closed++; } })); });
    expect(host.textContent).toContain(t.intro);
    const chips = [...host.querySelectorAll<HTMLButtonElement>("[aria-pressed]")];
    expect(chips.map((c) => c.textContent)).toEqual(PHRASE_GROUPS.map((g) => g.name));
    expect(chips[0]!.getAttribute("aria-pressed")).toBe("true");
    act(() => { chips[4]!.click(); });
    expect(chips[4]!.getAttribute("aria-pressed")).toBe("true");
    const phrase = [...host.querySelectorAll<HTMLButtonElement>("li button")].find((b) => b.textContent === "Nadalje, …")!;
    act(() => { phrase.click(); });
    expect(picked).toEqual(["Nadalje, …"]);
    const close = [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === t.close)!;
    act(() => { close.click(); });
    expect(closed).toBe(1);
  });

  it("the writer's own phrase stays unknown_input: only the application's list goes in without a kind", () => {
    editor = editorWith("Ogledni tekst.");
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const seen: Transaction[] = [];
    editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
    expect(insertPhrase(editor, "Tekst koji nije s popisa aplikacije")).toBe(true);
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("unattributed");
    expect(originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION))).toBe("unknown_input");
  });

  it("keeps an own phrase, stays open with the new entry, and offers it again after a reopening", () => {
    const picked: string[] = [];
    let closed = 0;
    const show = () => {
      host = document.createElement("div");
      document.body.append(host);
      root = createRoot(host);
      act(() => { root!.render(h(PhrasesDialog, { onPick: (p) => picked.push(p), onClose: () => { closed++; } })); });
    };
    show();
    const rows = () => [...host!.querySelectorAll<HTMLButtonElement>("[data-own-phrase]")];
    expect(rows()).toEqual([]);
    const field = host!.querySelector("input")!;
    const type = (value: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const save = () => act(() => { [...host!.querySelectorAll("button")].find((b) => b.textContent === t.save)!.click(); });
    type("  Moja   fraza … ");
    save();
    expect(rows().map((b) => b.textContent)).toEqual(["Moja fraza …"]);
    expect(rows()[0]!.querySelector("svg")).not.toBeNull();
    expect(field.value).toBe("");
    expect(closed).toBe(0);
    save();
    expect(rows()).toHaveLength(1);
    act(() => root!.unmount()); host!.remove();
    show();
    act(() => { rows()[0]!.click(); });
    expect(picked).toEqual(["Moja fraza …"]);
  });

  it("says so when the browser refuses the storage, keeps what was typed and saves it on the next try", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => { root!.render(h(PhrasesDialog, { onPick: () => {}, onClose: () => {} })); });
    const refuse = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    const field = host.querySelector("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "Moja fraza");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const save = () => act(() => { [...host!.querySelectorAll("button")].find((b) => b.textContent === t.save)!.click(); });
    save();
    save();
    refuse.mockRestore();
    expect(host.querySelector("[role=alert]")!.textContent).toContain(t.notKept);
    expect(field.value).toBe("Moja fraza");
    save();
    expect(host.querySelector("[role=alert]")?.textContent ?? "").not.toContain(t.notKept);
    expect(field.value).toBe("");
    expect(host.querySelectorAll("[data-own-phrase]")).toHaveLength(1);
    expect(Object.values(window.localStorage).join()).toContain("Moja fraza");
  });

  function mountReplacements() {
    const scope = "a".repeat(64);
    claimDevice(scope);
    editor = editorWith("Ogledni tekst.");
    editor.registerPlugin(expansionPlugin(scope));
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const children = h(PhrasesDialog, { onPick: () => {}, onClose: () => {} });
    act(() => { root!.render(h(BareEditorProvider, { editor, children })); });
    const details = host.querySelector("details")!;
    act(() => details.querySelector("summary")!.click());
    const set = (index: number, value: string) => act(() => {
      const field = details.querySelectorAll("input")[index]!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const click = (name: string) => act(() => {
      [...details.querySelectorAll("button")].find((button) => button.textContent?.trim() === name)!.click();
    });
    return { scope, details, set, click };
  }

  it("refuses stale adds, edits and deletes after another tab changes the list, retaining the draft", () => {
    const { scope, details, set, click } = mountReplacements();
    const first = { shortcut: "pr", phrase: "Primjer." };
    const draft = { shortcut: "moj", phrase: "Moj tekst." };
    const changed = { ...first, phrase: "Drugi primjer." };
    const fields = () => [...details.querySelectorAll("input")].map((input) => input.value);
    set(0, draft.shortcut); set(1, draft.phrase);
    saveExpansions(scope, [first]);
    click(t.add);
    expect(details.textContent).toContain(t.conflict);
    expect(fields()).toEqual([draft.shortcut, draft.phrase]);
    expect(readExpansions(scope)).toEqual([first]);
    click(t.add);
    expect(readExpansions(scope)).toEqual([first, draft]);
    click(t.edit); set(1, "Nacrt.");
    saveExpansions(scope, [changed, draft]);
    click(t.update);
    expect(details.textContent).toContain(t.conflict);
    expect(fields()).toEqual([first.shortcut, "Nacrt."]);
    expect(readExpansions(scope)).toEqual([changed, draft]);
    saveExpansions(scope, [first]);
    click(t.remove);
    expect(details.textContent).toContain(t.conflict);
    expect(fields()).toEqual([first.shortcut, "Nacrt."]);
    expect(readExpansions(scope)).toEqual([first]);
    expect(details.querySelectorAll("[data-expansion]")).toHaveLength(1);
  });

  it("adds, edits and removes a replacement, preserving the previous list when storage refuses a write", () => {
    const { scope, details, set, click } = mountReplacements();
    set(0, "np k"); set(1, "Prva fraza."); click(t.add);
    expect(details.textContent).toContain(t.invalid);
    set(0, "npk"); click(t.add);
    expect(readExpansions(scope)).toEqual([{ shortcut: "npk", phrase: "Prva fraza." }]);
    set(0, "npk"); set(1, "Druga"); click(t.add);
    expect(details.textContent).toContain(t.duplicate);
    click(t.edit); set(0, "član"); set(1, "Uređena fraza.");
    const refuse = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    try { click(t.update); } finally { refuse.mockRestore(); }
    expect(details.textContent).toContain(t.notKept);
    expect(readExpansions(scope)[0]?.shortcut).toBe("npk");
    click(t.update);
    expect(readExpansions(scope)).toEqual([{ shortcut: "član", phrase: "Uređena fraza." }]);
    click(t.remove);
    expect(readExpansions(scope)).toEqual([]);
  });

  it("reads only text from the storage and adds no empty or repeated phrase", () => {
    expect(parseOwnPhrases(null)).toEqual([]);
    expect(parseOwnPhrases(["a", 1, " a ", "", "b"])).toEqual(["a", "b"]);
    const own = ["a"];
    expect(addOwnPhrase(own, "  ")).toBe(own);
    expect(addOwnPhrase(own, "a")).toBe(own);
  });
});
