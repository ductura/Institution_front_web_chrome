// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RowMore } from "./RowMore";

let host: HTMLDivElement;
let root: Root;
const remove = vi.fn();
const rename = vi.fn();
const main = vi.fn();
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!;
const click = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const trigger = () => button("Više za Oglednu stavku");
const track = () => host.querySelector('[role="group"]')!.closest("[aria-hidden]")!;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root.render(createElement(RowMore, {
      label: "Više", name: "Više za Oglednu stavku",
      actions: [{ label: "Ukloni", name: "Ukloni Oglednu stavku", danger: true, run: remove }, { label: "Preimenuj", run: rename }],
    }, createElement("button", { type: "button", onClick: main }, "Otvori")));
  });
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  host.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("RowMore", () => {
  it("is inert while closed and names what it controls", async () => {
    expect(track().hasAttribute("inert")).toBe(true);
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector('[role="group"]')!.id).toBe(trigger().getAttribute("aria-controls"));
    await click(trigger());
    expect(track().hasAttribute("inert")).toBe(false);
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    await click(trigger());
    expect(track().hasAttribute("inert")).toBe(true);
  });

  it("keeps the dangerous action last, whatever order it is given in", () => {
    const inside = [...host.querySelectorAll('[role="group"] button')];
    expect(inside.map((b) => b.textContent)).toEqual(["Preimenuj", "Ukloni"]);
    expect(inside.map((b) => b.hasAttribute("data-danger"))).toEqual([false, true]);
  });

  it("Escape closes it and returns the focus to the trigger", async () => {
    await click(trigger());
    button("Preimenuj").focus();
    await act(async () => { button("Preimenuj").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(track().hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(trigger());
  });

  it("an action closes it, returns the focus and runs once", async () => {
    await click(trigger());
    await click(button("Ukloni Oglednu stavku"));
    expect(remove).toHaveBeenCalledTimes(1);
    expect(rename).not.toHaveBeenCalled();
    expect(track().hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(trigger());
  });

  it("a press elsewhere closes it and still does what it was meant for", async () => {
    await click(trigger());
    await click(button("Otvori"));
    expect(main).toHaveBeenCalledTimes(1);
    expect(track().hasAttribute("inert")).toBe(true);
  });
});
