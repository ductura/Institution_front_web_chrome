// @vitest-environment jsdom
// Daniel 3. 12.: the pin button and the pins of the signed-in person (PinsProvider), kept in this browser.
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { PinButton } from "./PinButton";
import { MAX_PINS, readPins } from "./pins";
import { PinsProvider, usePins, type PinsValue } from "./PinsContext";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "ductura.pins.v1.student.test";
let root: Root | null = null;
let el: HTMLElement | null = null;
let seen: PinsValue | null = null;

function Probe() {
  seen = usePins();
  return null;
}

function show(storeKey: string | null, ...children: ReturnType<typeof createElement>[]): HTMLElement {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  act(() => root!.render(createElement(PinsProvider, { storeKey, children: createElement(Fragment, null, createElement(Probe), ...children) })));
  return el;
}

const button = () => el!.querySelector<HTMLButtonElement>("button")!;

beforeEach(() => localStorage.clear());
afterEach(() => {
  act(() => root?.unmount());
  el?.remove();
  root = el = seen = null;
});

describe("PinButton", () => {
  it("shows nothing outside the signed-in host", () => {
    el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    act(() => root!.render(createElement(PinButton, { href: "/student/radni-prostor/1", label: "Moj esej" })));
    expect(el.querySelector("button")).toBeNull();
  });

  it("pins and unpins the place and says which", () => {
    show(KEY, createElement(PinButton, { href: "/student/radni-prostor/1", label: "Moj esej" }));
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(button().getAttribute("aria-label")).toBe("Prikvači: Moj esej");
    act(() => button().click());
    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(button().getAttribute("aria-label")).toBe("Otkvači: Moj esej");
    expect(readPins(KEY)).toEqual([{ href: "/student/radni-prostor/1", label: "Moj esej" }]);
    act(() => button().click());
    expect(readPins(KEY)).toEqual([]);
  });

  it("does not pin a sixth place and says why", () => {
    localStorage.setItem(KEY, JSON.stringify([1, 2, 3, 4, 5].map((n) => ({ href: `/student/radni-prostor/${n}`, label: `Rad ${n}` }))));
    show(KEY, createElement(PinButton, { href: "/student/radni-prostor/6", label: "Rad 6" }));
    expect(button().getAttribute("aria-disabled")).toBe("true");
    const note = document.getElementById(button().getAttribute("aria-describedby")!);
    expect(note?.textContent).toBe(`Prikvačeno je najviše ${MAX_PINS} mjesta. Otkvači jedno pa prikvači ovo.`);
    act(() => button().click());
    expect(readPins(KEY)).toHaveLength(MAX_PINS);
  });
});

describe("PinsProvider", () => {
  it("reads the pins kept under its key, moves and removes them, and keeps the change", () => {
    localStorage.setItem(KEY, JSON.stringify([{ href: "/student/radni-prostor/1", label: "A" }, { href: "/student/radni-prostor/2", label: "B" }]));
    show(KEY);
    expect(seen?.pins.map((p) => p.href)).toEqual(["/student/radni-prostor/1", "/student/radni-prostor/2"]);
    act(() => seen!.move(1, 0));
    expect(readPins(KEY).map((p) => p.href)).toEqual(["/student/radni-prostor/2", "/student/radni-prostor/1"]);
    act(() => seen!.remove(0));
    expect(readPins(KEY).map((p) => p.href)).toEqual(["/student/radni-prostor/1"]);
    expect(seen?.isPinned("/student/radni-prostor/1")).toBe(true);
    expect(seen?.full).toBe(false);
  });

  it("updates the button from a second tab before the next change, including a cleared list", () => {
    const first = { href: "/student/radni-prostor/1", label: "A" };
    const second = { href: "/student/radni-prostor/2", label: "B" };
    show(KEY, createElement(PinButton, first));
    act(() => button().focus());
    const changed = (key: string | null) => act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    });
    localStorage.setItem(KEY, JSON.stringify([first, second]));
    changed(KEY + ".other");
    expect(seen?.pins).toEqual([]);
    changed(KEY);
    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(button());
    act(() => button().click());
    expect(readPins(KEY)).toEqual([second]);
    localStorage.clear();
    changed(null);
    expect(seen?.pins).toEqual([]);
  });

  it("keeps no pins without a session", () => {
    localStorage.setItem(KEY, JSON.stringify([{ href: "/student/radni-prostor/1", label: "A" }]));
    show(null);
    expect(seen?.pins).toEqual([]);
    act(() => seen!.toggle({ href: "/student/radni-prostor/2", label: "B" }));
    expect(seen?.pins).toEqual([]);
    expect(readPins(KEY).map((p) => p.href)).toEqual(["/student/radni-prostor/1"]);
  });
});
