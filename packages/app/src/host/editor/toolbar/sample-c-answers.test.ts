// @vitest-environment jsdom
// ED-OGL-3C: the toolbar's answers to "Svi alati" › Naslovnica and › Velika i mala slova.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";

import { SELECTION_ACTION_EVENT } from "../selection-bubble/selection-action-event";
import { requestToolbarAction, toolbarActionOffered } from "./palette-request";
import { readCover } from "@/components/editor/pages/cover-v4";
import { coverOpen, useSampleCAnswers, type SampleCAnswers } from "./sample-c-answers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const shut = { run: () => {}, enabled: false };
let root: Root | null = null;
let host: HTMLElement | null = null;
const editors: Editor[] = [];
afterEach(() => {
  act(() => { root?.unmount(); });
  root = null;
  host?.remove();
  host = null;
  editors.splice(0).forEach((e) => e.destroy());
  vi.useRealTimers();
});

function sheet(v5: boolean) {
  const editor = new Editor({ element: document.createElement("div"), editable: true,
    extensions: v5 ? createEditorExtensionsV5() : createEditorExtensionsV2(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc4" }, content: [{ type: "text", text: "Probni tekst." }] }] } });
  editors.push(editor);
  return editor;
}

function mount(editor: Editor, schemaVersion: number, doors: Partial<SampleCAnswers> = {}) {
  const Probe = () => useSampleCAnswers({ editor, writeOk: true, schemaVersion, coverRules: [], link: shut, formula: shut,
    inlineFormula: shut, chem: shut, codeBlock: shut, pageBreak: shut, workParts: shut, marker: shut, editTable: shut, ...doors });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => { root!.render(createElement(Probe)); });
}

describe("the toolbar's sample answers (ED-OGL-3C)", () => {
  it("offers the cover on a v5 work whose sheet keeps one, never on an older sheet", () => {
    const v5 = sheet(true);
    expect(coverOpen(v5, 5, true)).toBe(true);
    expect(coverOpen(v5, 5, false)).toBe(false);
    expect(coverOpen(sheet(false), 2, true)).toBe(false);
    mount(v5, 5);
    expect(toolbarActionOffered("cover")).toBe(true);
    act(() => { requestToolbarAction("cover"); });
    const study = document.querySelector<HTMLInputElement>("dialog input");
    expect(study).not.toBeNull();
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(study, "Politologija");
      study!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // ED-OGL-4: the sample's footer says "Spremi".
    const save = [...document.querySelectorAll("dialog button")].find((b) => b.textContent === "Spremi") as HTMLButtonElement | undefined;
    act(() => { save!.click(); });
    expect(readCover(v5)?.study).toBe("Politologija");
    expect(document.querySelector("dialog input")).toBeNull();
  });

  it("opens the table at the caret through Umetni › Uredi tablicu", () => {
    const edit = vi.fn();
    const editor = sheet(true);
    mount(editor, 5, { editTable: { run: edit, enabled: true } });
    expect(toolbarActionOffered("editTable")).toBe(true);
    act(() => { requestToolbarAction("editTable"); });
    expect(edit).toHaveBeenCalledTimes(1);
  });

  it("opens the sample's case menu and runs the picked case on the selection after it closes", () => {
    vi.useFakeTimers();
    const editor = sheet(true);
    mount(editor, 5);
    const asked = vi.fn();
    const listen = (event: Event) => { asked((event as CustomEvent<unknown>).detail); };
    document.addEventListener(SELECTION_ACTION_EVENT, listen);
    try {
      act(() => { requestToolbarAction("caseMenu"); });
      const up = document.querySelector<HTMLButtonElement>('[data-case="caseUp"]');
      expect(up?.textContent).toContain("VELIKA SLOVA");
      act(() => { up!.click(); });
      expect(document.querySelector('[data-case="caseUp"]')).toBeNull();
      expect(asked).not.toHaveBeenCalled();
      act(() => { vi.runAllTimers(); });
      expect(asked).toHaveBeenCalledWith("caseUp");
    } finally {
      document.removeEventListener(SELECTION_ACTION_EVENT, listen);
    }
  });
});
