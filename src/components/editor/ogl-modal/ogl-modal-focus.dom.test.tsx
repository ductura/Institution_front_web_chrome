// @vitest-environment jsdom
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useEscLayer } from "../esc-layers";
import { OglModal } from "./OglModal";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has neither showModal nor :modal; the frame moves the focus to its first button as a browser does.
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); this.querySelector("button")?.focus(); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

function Page({ moveTo }: { moveTo?: string }) {
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  useEscLayer(menu, () => setMenu(false), { popover: true, returnTo: () => anchor.current });
  return (
    <>
      <button id="anchor" ref={anchor} onClick={() => setMenu(true)}>Izbornik</button>
      <button id="other">Drugo</button>
      {menu ? <button id="item" onClick={() => setOpen(true)}>Prozor</button> : null}
      {open ? <OglModal title="Prozor" onClose={() => { setOpen(false); if (moveTo) document.getElementById(moveTo)!.focus(); }}>Sadržaj</OglModal> : null}
    </>
  );
}

describe("OglModal gives the focus back", () => {
  let root: Root;
  const at = (id: string) => document.getElementById(id)!;
  const press = (el: HTMLElement) => act(() => { el.focus(); el.click(); });
  const openFromMenu = () => { press(at("anchor")); press(at("item")); };
  const closeWindow = () => act(() => { document.querySelector<HTMLButtonElement>("dialog button")!.click(); });
  const show = (moveTo?: string) => act(() => root.render(<Page moveTo={moveTo} />));
  beforeEach(() => { root = createRoot(document.body.appendChild(document.createElement("div"))); });
  afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });

  it("to what opened the window", () => {
    show();
    openFromMenu();
    expect(document.activeElement!.closest("dialog")).not.toBeNull();
    closeWindow();
    expect(document.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(at("item"));
  });

  it("and leaves it where the caller has already put it", () => {
    show("other");
    openFromMenu();
    closeWindow();
    expect(document.activeElement).toBe(at("other"));
  });

  it("so the menu under the window still closes to its own button with Esc", () => {
    document.querySelectorAll = ((own) => (selector: string) => own.call(document, selector.replace("dialog:modal", "dialog[open]")))(Document.prototype.querySelectorAll) as typeof document.querySelectorAll;
    try {
      show();
      openFromMenu();
      closeWindow();
      act(() => { at("item").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
      expect(document.getElementById("item")).toBeNull();
      expect(document.activeElement).toBe(at("anchor"));
    } finally {
      delete (document as { querySelectorAll?: unknown }).querySelectorAll;
    }
  });
});
