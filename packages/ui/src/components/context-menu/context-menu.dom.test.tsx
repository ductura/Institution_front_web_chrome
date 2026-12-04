// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ContextMenu } from "./ContextMenu";
import type { MenuEntry } from "./menu-logic";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const entries: MenuEntry[] = [
  { kind: "item", id: "print", label: "Pregled ispisa" },
  { kind: "item", id: "copy", label: "Stavi tekst rada u međuspremnik" },
];

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  vi.restoreAllMocks();
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.replaceChildren();
});

function mount() {
  const opener = document.createElement("button");
  opener.textContent = "Izvezi ▾";
  document.body.append(opener);
  host = document.createElement("div");
  document.body.append(host);
  const r = createRoot(host);
  root = r;
  opener.focus();
  // The owner keeps the anchor in state: the same object on every render while the menu is open.
  const anchor = { x: 10, y: 10 };
  const render = (onClose: () => void) =>
    act(() => r.render(<ContextMenu anchor={anchor} entries={entries} label="Izvezi" onSelect={() => undefined} onClose={onClose} />));
  return { opener, render };
}

/** Moves the clock past the moment after opening in which a page scroll is still the tail of one under way. */
function settle() {
  const later = Date.now() + 1000;
  vi.spyOn(Date, "now").mockReturnValue(later);
}

describe("ContextMenu while open (ED-06)", () => {
  it("keeps the focus in the menu when its owner re-renders with a new onClose", () => {
    const { opener, render } = mount();
    const first = vi.fn();
    render(first);
    const item = document.querySelector<HTMLElement>('[role="menuitem"]');
    expect(document.activeElement).toBe(item);

    // An owner re-render (a toast, an editor transaction) passes a new arrow function.
    const second = vi.fn();
    render(second);

    expect(document.activeElement).toBe(item);
    expect(document.activeElement).not.toBe(opener);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it("dismisses on a page scroll with the latest onClose", () => {
    const { render } = mount();
    const first = vi.fn();
    render(first);
    const second = vi.fn();
    render(second);
    settle();

    act(() => document.body.dispatchEvent(new Event("scroll")));

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("stays open when a region that does not hold the opener scrolls (the sheet under a toolbar menu)", () => {
    const { render } = mount();
    const sheet = document.createElement("main");
    document.body.append(sheet);
    const onClose = vi.fn();
    render(onClose);
    settle();

    act(() => sheet.dispatchEvent(new Event("scroll")));
    expect(onClose).not.toHaveBeenCalled();

    act(() => document.dispatchEvent(new Event("scroll")));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open for a page scroll right after opening (a smooth scroll still settling)", () => {
    const { render } = mount();
    const onClose = vi.fn();
    render(onClose);

    act(() => document.dispatchEvent(new Event("scroll")));
    expect(onClose).not.toHaveBeenCalled();

    settle();
    act(() => document.dispatchEvent(new Event("scroll")));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
