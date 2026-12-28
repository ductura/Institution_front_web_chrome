// @vitest-environment jsdom
// Review fixes: the note fields follow the selected mark; advice-only clicks belong to HintsHost.
import { Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { citedThisSession, forgetCited } from "@/components/editor/citations/citation-recent";
import { marksHr as t } from "./messages.hr";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "@/editor";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { linkHr } from "../link/messages.hr";
import { MarksHost, MarkActions, marksForClick } from "./MarksHost";
import { advicePlaces, placesAt, type Place } from "./marks-model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holeA: Place = { kind: "hole", level: 1, name: "Za provjeru", from: 6, to: 9 };
const holeB: Place = { kind: "hole", level: 1, name: "Za provjeru", from: 40, to: 43 };

describe("hole note fields", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  it("show the note of the newly selected mark and save it for that mark", () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const saved: string[] = [];
    const render = (place: Place, note: string) => act(() => {
      root?.render(h(MarkActions, {
        place, more: false, editable: true, onNext: () => {}, onRemove: () => {}, onLink: () => {},
        holeNote: { initial: { note, link: "" }, keepable: true, onSave: (n) => { saved.push(`${place.from}:${n.note}`); return true; } },
      }));
    });
    render(holeA, "provjeriti godinu");
    expect(host.querySelector("textarea")?.value).toBe("provjeriti godinu");
    render(holeB, "provjeriti stranicu");
    expect(host.querySelector("textarea")?.value).toBe("provjeriti stranicu");
    act(() => { host.querySelector<HTMLButtonElement>("button")?.click(); });
    expect(saved).toEqual(["40:provjeriti stranicu"]);
  });
});

describe("click on advice", () => {
  const advice = advicePlaces([{ kind: "claim", from: 0, to: 100 }, { kind: "long", from: 0, to: 100 }]);

  it("with several overlapping advice ranges opens no marks dialog (HintsHost handles it)", () => {
    expect(placesAt(advice, 10)).toHaveLength(2);
    expect(marksForClick(placesAt(advice, 10))).toEqual([]);
  });

  it("is still listed beside other marks", () => {
    const at = placesAt([...advice, { ...holeA, from: 5, to: 20 }], 10);
    expect(marksForClick(at)).toHaveLength(3);
  });
});

let editor: Editor;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => editor }));

describe("a link opened on the sheet", () => {
  let root: Root;
  const href = "https://primjer.invalid/";
  const press = (label: string) => act(() => {
    const button = [...document.querySelectorAll("button")].find(el => el.textContent?.trim() === label);
    expect(button).toBeDefined();
    button!.click();
  });
  const open = () => {
    editor = new Editor({
      element: document.body.appendChild(document.createElement("div")), extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: { type: "doc", content: [{ type: "paragraph", content: [
        { type: "text", text: "Moj " },
        { type: "text", text: "izvor", marks: [{ type: "link", attrs: { href } }] },
        { type: "text", text: " ostaje." },
      ] }] },
    });
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: 6, inside: 0 });
    root = createRoot(document.body.appendChild(document.createElement("div")));
    act(() => root.render(h(MarksHost)));
    act(() => { editor.view.dom.querySelector("a")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
  };
  afterEach(() => {
    act(() => root.unmount());
    editor.destroy();
    document.body.innerHTML = "";
  });

  const draft = () => {
    press(linkHr.edit);
    const input = document.querySelector<HTMLInputElement>('input[type="text"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Nacrt");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return input;
  };

  it("keeps the draft and the new text when a preceding edit moves the link", () => {
    open();
    const input = draft();
    act(() => { editor.commands.insertContentAt(1, "Novi "); });
    const before = editor.state.doc;
    press(linkHr.keep);
    expect(editor.state.doc).toBe(before);
    expect(document.body.textContent).toContain(linkHr.stale);
    expect(document.body.textContent).not.toContain(linkHr.invalid);
    expect(input.isConnected).toBe(true);
    expect(input.value).toBe("Nacrt");
  });

  it("never removes a different link now at the same range or changes the selection", () => {
    open();
    act(() => { editor.chain().setTextSelection({ from: 5, to: 10 }).setLink("https://drugi.invalid/").setTextSelection(1).run(); });
    const before = editor.state;
    press(linkHr.remove);
    expect(editor.state.doc).toBe(before.doc);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
  });

  it("keeps the original draft after the document is shortened past the link", () => {
    open();
    const input = draft();
    act(() => { editor.commands.clearContent(); });
    act(() => root.render(h(MarksHost)));
    press(linkHr.keep);
    expect(editor.getText()).toBe("");
    expect(document.body.textContent).toContain(linkHr.stale);
    expect(document.body.textContent).not.toContain(linkHr.invalid);
    expect(input.isConnected).toBe(true);
    expect(input.value).toBe("Nacrt");
  });

  for (const remove of [true, false]) it("retries a rejected link " + (remove ? "removal" : "edit") + " on the original span", () => {
    open();
    const input = remove ? null : draft();
    let reject = true;
    act(() => {
      editor.commands.setTextSelection(1);
      editor.registerPlugin(new Plugin({ filterTransaction: tr => !reject || !tr.docChanged }));
    });
    const before = editor.state;
    const action = remove ? linkHr.remove : linkHr.keep;
    press(action);
    expect(editor.state.doc).toBe(before.doc);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    expect(editor.can().undo()).toBe(false);
    expect(document.body.textContent).toContain(linkHr.refused);
    if (input) {
      expect(input.isConnected).toBe(true);
      expect(input.value).toBe("Nacrt");
      act(() => { editor.view.dom.querySelector("a")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
      expect(document.body.textContent).not.toContain(linkHr.remove);
    }
    reject = false;
    press(action);
    expect(editor.view.dom.querySelector("a")?.textContent).toBe(remove ? undefined : "Nacrt");
    act(() => { editor.commands.undo(); });
    expect(editor.getText()).toBe("Moj izvor ostaje.");
    expect(editor.view.dom.querySelector("a")?.getAttribute("href")).toBe(href);
    expect(editor.can().undo()).toBe(false);
  });

  it("does not carry a pending link draft into a different work", () => {
    open();
    const input = draft();
    const before = editor.state.doc;
    act(() => root.render(h<{ workId?: string }>(MarksHost, { workId: "other-work" })));
    expect(input.isConnected).toBe(false);
    expect(editor.state.doc).toBe(before);
    expect(editor.can().undo()).toBe(false);
  });

  it("removes a current link without removing its text", () => {
    open();
    press(linkHr.remove);
    expect(editor.getText()).toBe("Moj izvor ostaje.");
    expect(editor.view.dom.querySelector("a")).toBeNull();
    act(() => { editor.commands.undo(); });
    expect(editor.view.dom.querySelector("a")?.getAttribute("href")).toBe(href);
  });

  it("saves the original link after a selection-only change", () => {
    open();
    draft();
    act(() => { editor.commands.setTextSelection(1); });
    press(linkHr.keep);
    expect(editor.getText()).toBe("Moj Nacrt ostaje.");
    expect(editor.view.dom.querySelector("a")?.textContent).toBe("Nacrt");
  });
});

describe("a linked citation opened on the sheet", () => {
  let root: Root;
  const a = "11111111-1111-4111-8111-111111111111";
  const b = "22222222-2222-4222-8222-222222222222";
  const open = () => {
    const sources = [a, b].map((id, i) => ({ id, type: "book", title: i ? "Druga knjiga" : "Prva knjiga",
      authors: [{ family: "Oglednić", given: "Ana" }], issued: { year: 2020 + i } }));
    editor = new Editor({
      element: document.body.appendChild(document.createElement("div")), extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: { type: "doc", attrs: { sources }, content: [{ type: "paragraph", attrs: { nodeId: "33333333-3333-4333-8333-333333333333" }, content: [
        { type: "text", text: "Moj " }, { type: "citation", attrs: { sourceId: a, locator: "5" } }, { type: "text", text: " ostaje." },
      ] }] },
    });
    vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos: 5, inside: 5 });
    root = createRoot(document.body.appendChild(document.createElement("div")));
    act(() => root.render(h(MarksHost)));
    act(() => { editor.view.nodeDOM(5)!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
    const input = document.querySelector<HTMLInputElement>(`input[placeholder="${t.actions.pageHint}"]`)!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "17");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return input;
  };
  afterEach(() => {
    act(() => root.unmount());
    editor.destroy();
    document.body.innerHTML = "";
    forgetCited();
  });
  const save = (input: HTMLInputElement) => act(() => {
    input.focus();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  const choose = () => {
    const search = document.querySelector<HTMLInputElement>('input[role="combobox"]')!;
    act(() => { search.closest("details")!.open = true; search.focus(); });
    expect(document.querySelector('[role="option"]')?.textContent).toContain("Druga knjiga");
    save(search);
  };

  it("does not apply the old page or remove a different citation at the same position", () => {
    const input = open();
    act(() => editor.view.dispatch(editor.state.tr.setNodeMarkup(5, null, { sourceId: b, locator: "11" })));
    const other = editor.state.doc;
    save(input);
    expect(editor.state.doc === other).toBe(true);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(t.actions.citeStale);
    expect(input.isConnected).toBe(true);
    expect(input.value).toBe("17");
    act(() => { [...document.querySelectorAll("button")].find(el => el.textContent === t.actions.removeCite)!.click(); });
    expect(editor.state.doc === other).toBe(true);
    expect(citedThisSession()).toEqual([]);
  });

  it("does not resolve a deleted position in a shorter document", () => {
    const input = open();
    act(() => { editor.commands.clearContent(); });
    const empty = editor.state.doc;
    expect(empty.content.size).toBeLessThan(5);
    save(input);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(t.actions.citeStale);
    expect(editor.state.doc === empty).toBe(true);
    expect(input.value).toBe("17");
  });

  it("keeps a rejected draft and remembers a replacement only after acceptance", () => {
    const input = open();
    let reject = true;
    const filter = new Plugin({ filterTransaction: tr => !reject || !tr.docChanged });
    act(() => { editor.registerPlugin(filter); });
    const before = editor.state.doc;
    choose();
    expect(citedThisSession()).toEqual([]);
    save(input);
    expect(input.isConnected).toBe(true);
    expect(input.value).toBe("17");
    expect(editor.state.doc).toBe(before);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(t.actions.citeRefused);
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    reject = false;
    expect(editor.commands.undo()).toBe(false);
    choose();
    expect(editor.state.doc.nodeAt(5)?.attrs.sourceId).toBe(b);
    expect(citedThisSession()).toEqual([b]);
    act(() => { editor.commands.undo(); });
    expect(editor.state.doc.toJSON()).toEqual(before.toJSON());
  });
});
