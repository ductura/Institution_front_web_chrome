// @vitest-environment jsdom
// ED-108: "Zalijepljeno. Što je ovo?" after a real paste in the editor. Invented texts only.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import type { createSourceNote } from "@/client/source-notebook";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { DUCTURA_CLIPBOARD_TYPE } from "../../../../../editor-core/src/editor/paste-claim.ts";
import { MAX_STASH, parseStash, storageKey } from "../left/left-model";
import type { CommitFix } from "../fix-checkpoint/fix-checkpoint";
import { pasteWhatHr as t } from "./messages.hr";
import { PasteWhat, RECORDED_MS } from "./PasteWhatHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom measures nothing; ProseMirror asks text ranges where they stand when the editor scrolls to the
// selection after a paste. Without these the scroll can throw after a test has ended (CI #1109, #1104).
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}

const DOCUMENT = "00000000-0000-4000-8000-0000000000d1";
const SOURCE = "00000000-0000-4000-8000-00000000c0a1";
const PASTE = "Kišni vrt zadržava vodu s krova.";
const doc = (sources: unknown[]) => ({
  type: "doc",
  attrs: { sources },
  content: [{ type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: "Uvod. " }] }],
});
const garden = { id: SOURCE, type: "book", title: "Ogledni vrt", year: 2026,
  authors: [{ kind: "organization", name: "Ogledni institut" }], place: "Ogledni grad", publisher: "Ogledni nakladnik" };

describe("ED-108 Zalijepljeno. Što je ovo?", () => {
  let root: Root | undefined;
  let editor: Editor | undefined;
  afterEach(() => {
    act(() => root?.unmount()); editor?.destroy(); root = undefined; editor = undefined;
    document.body.innerHTML = ""; localStorage.clear();
  });

  const mount = async (sources: unknown[] = [garden], create?: typeof createSourceNote, workId = "rad-1", commit?: CommitFix) => {
    const place = document.createElement("div");
    document.body.append(place);
    editor = new Editor({ element: place, extensions: createEditorExtensionsV2(), content: doc(sources) });
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(PasteWhat, { editor: editor!, documentId: DOCUMENT, workId, create, commit })); });
  };
  const paste = async (text: string, copiedFrom = "", beforeOffer?: () => void) => {
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: { getData: (type: string) => (type === "text/plain" ? text : type === DUCTURA_CLIPBOARD_TYPE ? copiedFrom : ""), types: ["text/plain"], files: [] } });
    await act(async () => { editor!.view.dom.dispatchEvent(event); beforeOffer?.(); await new Promise((r) => setTimeout(r, 0)); });
  };
  const button = (start: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(start)) as HTMLButtonElement | undefined;
  const said = () => document.querySelector('[role="status"]')?.textContent;
  const leave = () => { act(() => root?.unmount()); editor?.destroy(); root = undefined; document.body.innerHTML = ""; };
  const click = async (start: string) => { await act(async () => { button(start)!.click(); await new Promise((r) => setTimeout(r, 0)); }); };
  const text = () => editor!.state.doc.textContent;

  it("asks after a paste of a few words, not after one or two", async () => {
    await mount();
    await paste("dvije riječi");
    expect(document.querySelector("[data-paste-what]")).toBeNull();
    await paste(PASTE);
    expect(document.body.textContent).toContain(t.title);
    expect(document.body.textContent).toContain(t.record);
    for (const label of [t.quote, t.note, t.stash, t.keep]) expect(button(label)).toBeDefined();
  });

  it("says what the record keeps when there is nothing to ask, until the text changes", async () => {
    await mount();
    await paste("dvije riječi");
    expect(said()).toBe(t.recorded);
    act(() => { editor!.commands.insertContent("x"); });
    expect(said()).toBeUndefined();
    leave();
    await mount([garden], undefined, "rad-2");
    await paste("Prvi zalijepljeni odlomak.\n\nDrugi zalijepljeni odlomak.");
    expect(document.querySelector("[data-paste-what]")).toBeNull();
    expect(said()).toBe(t.recorded);
  });

  it("says it on its own once per work, also after the page is opened again", async () => {
    await mount();
    await paste("dvije riječi");
    expect(said()).toBe(t.recorded);
    await paste("još dvije");
    expect(text()).toContain("još dvije");
    expect(said()).toBeUndefined();
    leave();
    await mount();
    await paste("dvije riječi");
    expect(said()).toBeUndefined();
    // The offer keeps its line every time.
    await paste(PASTE);
    expect(document.querySelector("[data-paste-what]")?.textContent).toContain(t.record);
    leave();
    await mount([garden], undefined, "rad-2");
    await paste("dvije riječi");
    expect(said()).toBe(t.recorded);
  });

  it("counts a paste that brought the offer as the first one", async () => {
    await mount();
    await paste(PASTE);
    await click(t.keep);
    await paste("dvije riječi");
    expect(said()).toBeUndefined();
  });

  it("says it once per visit where the browser keeps nothing", async () => {
    const refuse = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    try {
      await mount();
      await paste("dvije riječi");
      expect(said()).toBe(t.recorded);
      await paste("još dvije");
      expect(said()).toBeUndefined();
    } finally { refuse.mockRestore(); }
  });

  it("neither asks about nor counts text moved within the same work, but asks about text from another work", async () => {
    await mount();
    await paste(PASTE, DOCUMENT);
    expect(text()).toBe(`Uvod. ${PASTE}`);
    expect(document.querySelector('[role="status"], [data-paste-what]')).toBeNull();
    await paste("dvije riječi", DOCUMENT);
    expect(document.querySelector('[role="status"], [data-paste-what]')).toBeNull();
    await paste("dvije riječi");
    expect(said()).toBe(t.recorded);
    await paste(PASTE, "00000000-0000-4000-8000-0000000000d2");
    expect(document.querySelector("[data-paste-what]")).not.toBeNull();
  });

  it("takes the line about the record away by itself", async () => {
    await mount();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const pasted = paste("dvije riječi");
      await vi.advanceTimersByTimeAsync(1);
      await pasted;
      expect(document.querySelector('[role="status"]')?.textContent).toBe(t.recorded);
      await act(async () => { await vi.advanceTimersByTimeAsync(RECORDED_MS); });
      expect(document.querySelector('[role="status"]')).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it("says nothing when the work cannot be written in", async () => {
    await mount();
    act(() => editor!.setEditable(false));
    await paste(PASTE);
    expect(text()).toBe("Uvod. ");
    expect(document.querySelector('[role="status"], [data-paste-what]')).toBeNull();
  });

  it("puts a literal quote in Croatian quotes with the cursor after it", async () => {
    await mount();
    await paste(PASTE);
    await click(t.quote);
    expect(text()).toBe(`Uvod. „${PASTE}”`);
    expect(editor!.state.selection.from).toBe(editor!.state.doc.content.size - 1);
    expect(document.body.textContent).toContain(t.quoted);
  });

  it("takes the paste and its quotes back in one undo, however late the quotes came (ED-POB-14)", async () => {
    await mount();
    await paste(PASTE);
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 60_000);
    try { await click(t.quote); } finally { clock.mockRestore(); }
    expect(text()).toBe(`Uvod. „${PASTE}”`);
    editor!.commands.undo();
    expect(text()).toBe("Uvod. ");
  });

  it.each(["full", "quota"])("keeps the work, selection and snippets on %s", async reason => {
    await mount();
    await paste(PASTE);
    const before = editor!.state;
    const key = storageKey("stash", "rad-1");
    const saved = JSON.stringify(Array.from({ length: reason === "full" ? MAX_STASH : 1 },
      (_, i) => ({ id: String(i), text: "Isječak " + i, at: "t" })));
    localStorage.setItem(key, saved);
    const write = vi.spyOn(Storage.prototype, "setItem");
    if (reason === "quota") write.mockImplementation(() => { throw new Error("quota"); });
    try {
      await click(t.stash);
      expect(editor!.state.doc.eq(before.doc)).toBe(true);
      expect(editor!.state.selection.eq(before.selection)).toBe(true);
      expect(localStorage.getItem(key)).toBe(saved);
    } finally { write.mockRestore(); }
  });

  it("sets the paste aside in the left panel's stash and takes it out of the text", async () => {
    await mount();
    await paste(PASTE);
    await click(t.stash);
    expect(text()).toBe("Uvod. ");
    const items = parseStash(JSON.parse(localStorage.getItem(storageKey("stash", "rad-1")) ?? "[]"));
    expect(items.map((i) => i.text)).toEqual([PASTE]);
    expect(document.body.textContent).toContain(t.stashed);
  });

  it("preserves both the paste and the oldest saved item when the stash is full", async () => {
    const key = storageKey("stash", "rad-1");
    const full = JSON.stringify(Array.from({ length: MAX_STASH }, (_, i) => ({ id: String(i), text: "Ulomak " + i, at: "t" })));
    localStorage.setItem(key, full);
    await mount();
    await paste(PASTE);
    const before = editor!.state.doc;
    await click(t.stash);
    expect(editor!.state.doc).toBe(before);
    expect(localStorage.getItem(key)).toBe(full);
    expect(document.body.textContent).toContain(t.stashFull);
  });

  it("saves the paste as a note to the chosen source and takes it out of the work", async () => {
    const create = vi.fn(async () => ({ kind: "ok" as const, note: {} as never }));
    await mount([garden], create as unknown as typeof createSourceNote);
    await paste(PASTE);
    await click(t.note);
    expect(document.body.textContent).toContain(t.whichSource);
    await click("Ogledni institut");
    expect(create).toHaveBeenCalledWith(DOCUMENT, SOURCE, { quote: PASTE });
    expect(text()).toBe("Uvod. ");
    expect(document.body.textContent).toContain(t.noted);
  });

  it("keeps the text when the note fails, and asks for a source first when there is none", async () => {
    const create = vi.fn(async () => ({ kind: "unavailable" as const }));
    await mount([garden], create as unknown as typeof createSourceNote);
    await paste(PASTE);
    await click(t.note);
    await click("Ogledni institut");
    expect(text()).toBe(`Uvod. ${PASTE}`);
    expect(document.body.textContent).toContain(t.failed);
    act(() => root?.unmount()); editor?.destroy(); root = undefined; document.body.innerHTML = "";
    await mount([]);
    await paste(PASTE);
    await click(t.note);
    expect(document.body.textContent).toContain(t.noSources);
  });

  it("leaves the text as it is, and lapses when the text changes", async () => {
    await mount();
    await paste(PASTE);
    await click(t.keep);
    expect(text()).toBe(`Uvod. ${PASTE}`);
    expect(document.querySelector("[data-paste-what]")).toBeNull();
    await paste(PASTE);
    act(() => { editor!.commands.insertContent("x"); });
    expect(document.querySelector("[data-paste-what]")).toBeNull();
  });

  it("does not offer to cut text typed before the paste prompt opens", async () => {
    await mount();
    await paste(PASTE, "", () => { editor!.commands.insertContent(" Dodatak."); });
    expect(button(t.stash)).toBeUndefined();
    expect(text()).toContain(" Dodatak.");
    expect(localStorage.getItem(storageKey("stash", "rad-1"))).toBeNull();
  });

  it("dismisses a paste when the work changes before the action", async () => {
    await mount();
    await paste(PASTE);
    await act(async () => { root?.render(h(PasteWhat, { editor: editor!, documentId: DOCUMENT, workId: "rad-2" })); });
    expect(button(t.stash)).toBeUndefined();
    expect(text()).toBe(`Uvod. ${PASTE}`);
    expect(localStorage.getItem(storageKey("stash", "rad-2"))).toBeNull();
  });

  it("uses the paste boundaries when the selection moves before the prompt opens", async () => {
    await mount();
    await paste(PASTE, "", () => { editor!.commands.setTextSelection(10); });
    await click(t.stash);
    expect(text()).toBe("Uvod. ");
    expect(parseStash(JSON.parse(localStorage.getItem(storageKey("stash", "rad-1"))!))[0]?.text).toBe(PASTE);
  });

  it("does not remove text on a late note response after switching work", async () => {
    let finish!: () => void;
    const pending = new Promise((resolve) => { finish = () => resolve({ kind: "ok", note: {} }); });
    await mount([garden], (() => pending) as typeof createSourceNote);
    await paste(PASTE);
    await click(t.note);
    await click("Ogledni institut");
    await act(async () => { root?.render(h(PasteWhat, { editor: editor!, documentId: DOCUMENT, workId: "rad-2" })); });
    await act(async () => { finish(); });
    expect(text()).toBe(`Uvod. ${PASTE}`);
    expect(document.body.textContent).not.toContain(t.noted);
  });

  const noPoint = async () => ({ applied: false, message: "Nema točke." });
  const alert = () => document.querySelector('[role="alert"]')?.textContent;

  it("keeps the text and the offer when no point can be kept, and sets it aside only once (R-139)", async () => {
    await mount([garden], undefined, "rad-1", noPoint);
    await paste(PASTE);
    await click(t.quote);
    expect(text()).toBe(`Uvod. ${PASTE}`);
    expect(alert()).toBe("Nema točke.");
    await click(t.stash);
    await click(t.stash);
    expect(text()).toBe(`Uvod. ${PASTE}`);
    expect(alert()).toBe(`${t.stashedKept} Nema točke.`);
    expect(document.querySelector("[data-paste-what]")).not.toBeNull();
    expect(parseStash(JSON.parse(localStorage.getItem(storageKey("stash", "rad-1"))!))).toHaveLength(1);
  });

  it("says that the note is saved and the text stayed when no point can be kept (R-139)", async () => {
    const create = vi.fn(async () => ({ kind: "ok" as const, note: {} as never }));
    await mount([garden], create as unknown as typeof createSourceNote, "rad-1", noPoint);
    await paste(PASTE);
    await click(t.note);
    await click("Ogledni institut");
    expect(text()).toBe(`Uvod. ${PASTE}`);
    expect(said()).toBe(t.notedNoPoint);
    expect(document.querySelector("[data-paste-what]")).toBeNull();
  });

  it("has no forbidden terms in its texts", () => {
    expect(findForbiddenTerms(Object.values(t).join("\n"), "hr")).toEqual([]);
  });
});
