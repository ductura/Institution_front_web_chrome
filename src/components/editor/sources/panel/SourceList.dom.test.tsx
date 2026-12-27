// @vitest-environment jsdom
// The sample's srcDetails: "Detalji" opens one window with the kind, the tag and the host's actions; an action closes it,
// unless it marks itself data-keep-open. Every source is invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import SourceList from "./SourceList";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const items = [{ id: "a", entry: "Ogledni Autor (2020). Ogledna knjiga.", cited: true, tag: "mandatory" as const }];
let root: Root | null = null;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); });

function mount() {
  root = createRoot(host);
  act(() => root!.render(createElement(SourceList, {
    items, editable: true, onCite: () => undefined,
    rowActions: () => [
      createElement("button", { key: "u", type: "button" }, "Uredi"),
      createElement("button", { key: "k", type: "button", "data-keep-open": "" }, "Zadrži"),
    ],
  })));
}
const details = () => host.querySelector<HTMLButtonElement>("button[aria-haspopup=dialog]")!;
const windowOpen = () => host.querySelector("dialog[open]");

describe("SourceList details window", () => {
  it("opens with the entry and the host's actions, and closes on an action", () => {
    mount();
    expect(windowOpen()).toBeNull();
    act(() => { details().click(); });
    const win = windowOpen()!;
    expect(win.querySelector("h2")?.textContent).toBe("Detalji");
    expect(win.textContent).toContain("Ogledni Autor (2020)");
    act(() => { [...win.querySelectorAll("button")].find((b) => b.textContent === "Uredi")!.click(); });
    expect(windowOpen()).toBeNull();
  });

  it("stays open on an action that marks itself data-keep-open", () => {
    mount();
    act(() => { details().click(); });
    act(() => { [...windowOpen()!.querySelectorAll("button")].find((b) => b.textContent === "Zadrži")!.click(); });
    expect(windowOpen()).not.toBeNull();
  });
});

describe("SourceList rows that can be dragged", () => {
  const row = (editable: boolean, onDrag?: (item: { id?: string | undefined }) => void) => {
    root = createRoot(host);
    act(() => root!.render(createElement(SourceList, { items, editable, onCite: () => undefined, rowActions: () => [], ...(onDrag && { onDrag }) })));
    return host.querySelector<HTMLElement>("[data-literature-entry]")!;
  };
  const start = (from: Element) => act(() => { from.dispatchEvent(new Event("dragstart", { bubbles: true })); });

  it("says which source is dragged, and only when the row itself is", () => {
    const dragged: unknown[] = [];
    const element = row(true, (item) => dragged.push(item.id));
    expect(element.getAttribute("draggable")).toBe("true");
    start(element.querySelector("button")!);
    expect(dragged).toEqual([]);
    start(element);
    expect(dragged).toEqual(["a"]);
  });

  it("is still where the work is read only or the host takes no drag", () => {
    expect(row(false, () => undefined).hasAttribute("draggable")).toBe(false);
    act(() => root?.unmount());
    expect(row(true).hasAttribute("draggable")).toBe(false);
  });
});
