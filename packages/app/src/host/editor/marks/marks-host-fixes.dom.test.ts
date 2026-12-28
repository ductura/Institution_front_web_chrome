// @vitest-environment jsdom
// Review fixes: the note fields follow the selected mark; advice-only clicks belong to HintsHost.
import { Editor } from "@tiptap/core";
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
