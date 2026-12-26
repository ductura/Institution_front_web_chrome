// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { requestShortcutList } from "./shortcut-definitions";
import { EditorShortcutListHost } from "./EditorShortcutListHost";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

describe("the window \"Prečaci\" (ED-PARITET-STUDENT 2.7)", () => {
  let root: Root;
  beforeEach(() => {
    root = createRoot(document.body.appendChild(document.createElement("div")));
    act(() => root.render(createElement(EditorShortcutListHost, { editable: true })));
  });
  afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });
  const ask = () => act(() => { requestShortcutList(); });
  const dialogs = () => document.querySelectorAll("dialog");

  it("is not there until it is asked for, and a second ask closes it", () => {
    expect(dialogs()).toHaveLength(0);
    ask();
    expect(dialogs()).toHaveLength(1);
    expect(dialogs()[0]!.querySelector("h2")!.textContent).toBe("Prečaci");
    ask();
    expect(dialogs()).toHaveLength(0);
  });

  it("shows the keys before what they do and says them in words", () => {
    ask();
    const list = dialogs()[0]!.querySelector<HTMLElement>('[role="region"][aria-label="Popis prečaca"]')!;
    expect(list.tabIndex).toBe(0);
    const rows = [...list.querySelectorAll("li")];
    expect(rows.length).toBeGreaterThan(10);
    for (const row of rows) {
      const [keys, spoken, label] = [...row.children];
      expect(keys!.getAttribute("aria-hidden")).toBe("true");
      expect(spoken!.textContent).not.toBe("");
      expect(label!.textContent).not.toBe("");
    }
    for (const group of list.querySelectorAll("section")) {
      expect(document.getElementById(group.getAttribute("aria-labelledby")!)!.tagName).toBe("H3");
    }
  });

  it("finds a shortcut by part of its name or by its keys, and says when nothing fits", () => {
    ask();
    const field = dialogs()[0]!.querySelector<HTMLInputElement>('input[type="search"]')!;
    const type = (value: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const labels = () => [...dialogs()[0]!.querySelectorAll("li")].map((row) => row.children[2]!.textContent);
    type("podcrt");
    expect(labels()).not.toContain("Podebljano");
    type("obican");
    expect(labels()).toEqual(["Zalijepi kao običan tekst"]);
    type("shift+v");
    expect(labels()).toEqual(["Zalijepi kao običan tekst"]);
    type("nepostojeće");
    expect(labels()).toEqual([]);
    expect(dialogs()[0]!.querySelector('[role="status"]')!.textContent).toBe("Nijedan prečac ne odgovara pretrazi.");
  });

  it("closes with its close button", () => {
    ask();
    act(() => dialogs()[0]!.querySelector<HTMLButtonElement>('button[aria-label="Zatvori"]')!.click());
    expect(dialogs()).toHaveLength(0);
  });
});
