// @vitest-environment jsdom
// 2.104: the link window as in the sample (tools.js addLink): an empty "Tekst" takes the address. Invented addresses.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LinkDialog } from "./LinkDialog";
import { linkHr } from "./messages.hr";

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const show = (onSave: (href: string, text: string) => boolean, initialText = "") =>
  act(() => root.render(createElement(LinkDialog, { initial: "", initialText, onSave, onClose: () => undefined })));
const field = (type: string) => document.querySelector<HTMLInputElement>(`dialog input[type=${type}]`)!;
const save = () => [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent?.trim() === linkHr.save)!;
const type = (input: HTMLInputElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});

describe("LinkDialog", () => {
  it("uses the address as the text when Tekst is empty", () => {
    const onSave = vi.fn(() => true);
    show(onSave);
    expect(save().disabled).toBe(true);
    type(field("url"), "https://primjer.invalid/a");
    expect(save().disabled).toBe(false);
    act(() => save().click());
    expect(onSave).toHaveBeenCalledWith("https://primjer.invalid/a", "https://primjer.invalid/a");
  });
  it("keeps the text the student gave", () => {
    const onSave = vi.fn(() => true);
    show(onSave, "ogledni izvor");
    type(field("url"), "https://primjer.invalid/a");
    act(() => save().click());
    expect(onSave).toHaveBeenCalledWith("https://primjer.invalid/a", "ogledni izvor");
  });
  it("stays open and says so when the address is refused", () => {
    show(() => false);
    type(field("url"), "javascript:alert(1)");
    act(() => save().click());
    expect(document.querySelector("dialog")!.textContent).toContain(linkHr.invalid);
    expect(field("text").value).toBe("");
  });
});
