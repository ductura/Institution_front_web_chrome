// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ActionCard, moreEntries } from "./ActionCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.replaceChildren();
});

function mount(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

const more = [
  { label: "Preimenuj", onSelect: vi.fn() },
  { label: "Arhiviraj", onSelect: vi.fn() },
  { label: "Obriši", onSelect: vi.fn(), danger: true },
];

const moreButton = () => document.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
const items = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
const key = (target: Element, name: string) =>
  act(() => void target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));

describe("ActionCard (9A)", () => {
  it("has exactly one primary action and a Više button that is a menu button", () => {
    mount(<ActionCard title="Esej o Marulu" primary={{ label: "Nastavi pisati", onClick: () => undefined }} more={more} />);
    expect(document.querySelectorAll('[data-tone="primary"]')).toHaveLength(1);
    expect(document.querySelector("section")?.getAttribute("aria-labelledby")).toBeTruthy();
    const button = moreButton();
    expect(button.textContent).toBe("Više");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it("renders the primary as a link when it has an href", () => {
    mount(<ActionCard title="Kolegij" primary={{ label: "Otvori kolegij", href: "/kolegij/1" }} />);
    const link = document.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/kolegij/1");
    expect(link.getAttribute("data-tone")).toBe("primary");
  });

  it("shows no Više button when there is nothing secondary", () => {
    mount(<ActionCard title="Kolegij" primary={{ label: "Otvori", onClick: () => undefined }} more={[]} />);
    expect(moreButton()).toBeNull();
    mount(<ActionCard title="Kolegij" primary={{ label: "Otvori", onClick: () => undefined }} />);
    expect(moreButton()).toBeNull();
  });

  it("opens the menu on click, focuses the first item and puts danger last behind a separator", () => {
    mount(<ActionCard title="Esej" primary={{ label: "Nastavi", onClick: () => undefined }} more={[more[2]!, more[0]!, more[1]!]} />);
    act(() => moreButton().click());
    expect(moreButton().getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    expect(items().map((el) => el.textContent)).toEqual(["Preimenuj", "Arhiviraj", "Obriši"]);
    expect(items()[2]!.getAttribute("data-danger")).toBe("true");
    const menu = document.querySelector('[role="menu"]')!;
    const children = Array.from(menu.children);
    expect(children[2]!.getAttribute("role")).toBe("separator");
    expect(document.activeElement).toBe(items()[0]);
  });

  it("moves with the arrow keys and skips the separator", () => {
    mount(<ActionCard title="Esej" primary={{ label: "Nastavi", onClick: () => undefined }} more={more} />);
    act(() => moreButton().click());
    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement).toBe(items()[1]);
    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement).toBe(items()[2]);
    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement).toBe(items()[0]);
    key(document.activeElement!, "ArrowUp");
    expect(document.activeElement).toBe(items()[2]);
  });

  it("closes on Escape and returns the focus to the Više button", () => {
    mount(<ActionCard title="Esej" primary={{ label: "Nastavi", onClick: () => undefined }} more={more} />);
    act(() => moreButton().click());
    key(document.activeElement!, "Escape");
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(moreButton().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(moreButton());
  });

  it("runs the chosen action, closes, and gives the focus back", () => {
    const onSelect = vi.fn();
    mount(<ActionCard title="Esej" primary={{ label: "Nastavi", onClick: () => undefined }} more={[{ label: "Obriši", onSelect, danger: true }]} />);
    act(() => moreButton().click());
    act(() => items()[0]!.click());
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(moreButton());
  });

  it("opens with ArrowDown on the button, and a second click closes the menu", () => {
    mount(<ActionCard title="Esej" primary={{ label: "Nastavi", onClick: () => undefined }} more={more} />);
    moreButton().focus();
    key(moreButton(), "ArrowDown");
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    act(() => moreButton().click());
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });
});

describe("moreEntries", () => {
  it("orders plain items first, a separator only when both groups exist, danger last", () => {
    const { entries, order } = moreEntries(more);
    expect(order).toEqual([0, 1, 2]);
    expect(entries.map((e) => e.kind)).toEqual(["item", "item", "separator", "item"]);
    expect(moreEntries([more[2]!]).entries.map((e) => e.kind)).toEqual(["item"]);
    expect(moreEntries([more[0]!]).entries.map((e) => e.kind)).toEqual(["item"]);
  });
});
