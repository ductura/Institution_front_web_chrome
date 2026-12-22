// @vitest-environment jsdom
// LM-N9-WEB: the draft of the slides as the student meets it, inside "Kostur za obranu". Invented texts only.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";

import { DefensePanel } from "../mentor/DefensePanel";
import type { DefenseNode } from "../mentor/defense-model";

import { defenseSlidesHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const heading = (level: number, text: string) => ({ type: "heading", attrs: { level, nodeId: id() }, content: [{ type: "text", text }] });

describe("Nacrt slajdova", () => {
  let root: Root | undefined;
  let editor: Editor | undefined;
  afterEach(() => {
    act(() => root?.unmount()); editor?.destroy(); root = undefined; editor = undefined;
    document.body.innerHTML = ""; localStorage.clear();
  });

  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;
  const click = async (label: string) => { await act(async () => { button(label)!.click(); await Promise.resolve(); }); };
  const mount = async (onCopy: (text: string) => Promise<boolean>) => {
    const place = document.createElement("div");
    editor = new Editor({ element: place, extensions: createEditorExtensionsV2(), content: { type: "doc", content: [heading(1, "Ogledni vrtovi"), heading(2, "Uvod"), heading(3, "Pozadina")] } });
    const host = document.createElement("div");
    document.body.append(place, host);
    root = createRoot(host);
    await act(async () => { root?.render(h(DefensePanel, { workId: "rad-slajdovi", onCopy, doc: () => editor!.state.doc as unknown as DefenseNode })); });
  };

  it("is offered in the defense panel, shows the slides and copies their outline without changing the work", async () => {
    const onCopy = vi.fn(async () => true);
    await mount(onCopy);
    const before = editor!.getJSON();
    await click(t.make);
    expect(document.querySelector(`ol[aria-label="${t.list}"]`)!.textContent).toContain("Pozadina");
    expect(document.body.textContent).not.toContain(t.noChapters);
    await click(t.copy);
    expect(onCopy).toHaveBeenCalledWith(expect.stringContaining("Uvod\n\tPozadina"));
    expect(document.body.textContent).toContain(t.copied);
    expect(editor!.getJSON()).toEqual(before);
  });

  it("says so when the copy is refused", async () => {
    await mount(async () => false);
    await click(t.make);
    await click(t.copy);
    expect(document.querySelector('[data-defense-slides] [role="alert"]')!.textContent).toBe(t.copyFailed);
  });
});
