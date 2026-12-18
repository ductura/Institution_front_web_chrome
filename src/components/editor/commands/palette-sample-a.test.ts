// @vitest-environment jsdom
// ED-OGL-3a: the palette doors for Rad, Pisanje and Pogled entries of the sample.
import { Editor } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import { paletteActions } from "./palette";
import { appBaseOf, bookmarkPlace } from "./palette-sample-a";
import { REVISION_ACTION_EVENT } from "../review/revision-action";
import { SELECTION_ACTION_EVENT } from "../../../../packages/app/src/host/editor/selection-bubble/selection-action-event";
import { useSampleARequest } from "./sample-a-request";

const writable = () => new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable: true, content: {
  type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2" }, content: [{ type: "text", text: "Probni tekst." }] }] } });
const entry = (editor: Editor, id: string) => paletteActions(editor, () => {}).find((a) => a.id === `sample:${id}`)!;

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); vi.restoreAllMocks(); });

describe("palette doors of ED-OGL-3a", () => {
  it("runs Proba predaje through the revision action the page already answers", () => {
    const heard = vi.fn((e: Event) => (e as CustomEvent).detail);
    window.addEventListener(REVISION_ACTION_EVENT, heard);
    const action = entry(writable(), "rehearsal");
    expect(action.disabled).toBeFalsy();
    action.run?.();
    vi.runAllTimers();
    window.removeEventListener(REVISION_ACTION_EVENT, heard);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard.mock.results[0]!.value).toBe("rehearsal");
  });

  it("leaves a copy and a title change disabled with the reason, and lists no fake entry", () => {
    const editor = writable();
    for (const id of ["duplicate", "editWork", "mode:read", "panels"]) {
      const action = entry(editor, id);
      expect(action.disabled, id).toBe(true);
      expect(action.hint, id).toBeTruthy();
    }
  });

  it("switches to Čitanje and back through the header's Način rada buttons", () => {
    const nav = document.createElement("nav");
    nav.setAttribute("aria-label", "Način rada");
    const clicks: string[] = [];
    for (const name of ["Pisanje", "Čitanje"]) {
      const b = document.createElement("button");
      b.textContent = name;
      b.addEventListener("click", () => clicks.push(name));
      nav.append(b);
    }
    document.body.append(nav);
    const editor = writable();
    const read = entry(editor, "mode:read");
    expect(read.disabled).toBeFalsy();
    read.run?.();
    entry(editor, "mode:write").run?.();
    vi.runAllTimers();
    expect(clicks).toEqual(["Čitanje", "Pisanje"]);
  });

  it("offers the page's dialogs only while the host is mounted", () => {
    const editor = writable();
    expect(entry(editor, "facts").disabled).toBe(true);
    expect(entry(editor, "visibility").disabled).toBe(true);
  });

  it("goes to Moji radovi through the page's own link, and Promijeni ulogu to Kako vidi nastavnik", () => {
    document.body.innerHTML = '<a href="/student/moji-radovi">r</a><a href="/student/radni-prostor/x/kako-vidi-nastavnik">t</a>';
    const clicks: string[] = [];
    document.querySelectorAll("a").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); clicks.push(a.getAttribute("href")!); }));
    const editor = writable();
    entry(editor, "works").run?.();
    entry(editor, "role").run?.();
    vi.runAllTimers();
    expect(clicks).toEqual(["/student/moji-radovi", "/student/radni-prostor/x/kako-vidi-nastavnik"]);
  });

  it("disables Promijeni ulogu when the page has no teacher view", () => {
    expect(entry(writable(), "role").disabled).toBe(true);
  });

  it("keeps the app's base when it goes by address", () => {
    expect(appBaseOf("/ductura/student/radni-prostor/a")).toBe("/ductura");
    expect(appBaseOf("/student/moji-radovi")).toBe("");
  });

  it("marks the place: the paragraph at the cursor goes to the stash", () => {
    const editor = writable();
    editor.commands.setTextSelection(3);
    const heard = vi.fn();
    document.addEventListener(SELECTION_ACTION_EVENT, heard);
    expect(entry(editor, "bookmark").disabled).toBe(false);
    expect(bookmarkPlace(editor)).toBe(false);
    document.removeEventListener(SELECTION_ACTION_EVENT, heard);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to)).toBe("Probni tekst.");
    expect(typeof useSampleARequest).toBe("function");
  });
});
