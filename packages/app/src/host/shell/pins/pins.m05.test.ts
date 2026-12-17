// @vitest-environment jsdom
// POKRET-M05 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M05), the logic only: pin, undo half way,
// pin again; a sixth place; a move and a removal. Every place stays in the list at most once, a sixth place gets no
// pin, and each pin keeps the exact route it was pinned with. Invented places only.
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";

import { PinButton } from "./PinButton";
import { MAX_PINS, readPins, type Pin } from "./pins";
import { PinsProvider, usePins, type PinsValue } from "./PinsContext";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "ductura.pins.v1.student.m05";
let root: Root | null = null;
let el: HTMLElement | null = null;
let seen: PinsValue | null = null;

function Probe() {
  seen = usePins();
  return null;
}

function show(...children: ReturnType<typeof createElement>[]) {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  act(() => root!.render(createElement(PinsProvider, { storeKey: KEY, children: createElement(Fragment, null, createElement(Probe), ...children) })));
}

const place = (n: number): Pin => ({ href: `/student/radni-prostor/0000000${n}?pogled=pisanje#dio-${n}`, label: `Izmišljeni rad ${n}` });
const hrefs = () => seen!.pins.map((p) => p.href);
const button = () => el!.querySelector<HTMLButtonElement>("button")!;
const once = (list: readonly string[]) => expect(new Set(list).size).toBe(list.length);

beforeEach(() => localStorage.clear());
afterEach(() => {
  act(() => root?.unmount());
  el?.remove();
  root = el = seen = null;
});

it("M05: pinned, undone half way and pinned again, the place is in the list once", () => {
  show(createElement(PinButton, place(1)));
  // Two presses before the next paint: the second undoes the first.
  act(() => { button().click(); button().click(); });
  expect(hrefs()).toEqual([]);
  expect(button().getAttribute("aria-pressed")).toBe("false");
  act(() => button().click());
  act(() => { seen!.toggle(place(1)); seen!.toggle(place(1)); });
  expect(hrefs()).toEqual([place(1).href]);
  expect(readPins(KEY)).toEqual([place(1)]);
});

it("M05: a stored list that holds a place twice is read with the place once", () => {
  localStorage.setItem(KEY, JSON.stringify([place(1), place(2), { ...place(1), label: "Drugi naziv" }, place(3)]));
  show();
  expect(hrefs()).toEqual([place(1).href, place(2).href, place(3).href]);
  expect(seen!.pins[0]!.label).toBe(place(1).label);
  act(() => seen!.toggle(place(1)));
  expect(readPins(KEY).map((p) => p.href)).toEqual([place(2).href, place(3).href]);
});

it("M05: a sixth place is not pinned and the button does not show it as pinned", () => {
  localStorage.setItem(KEY, JSON.stringify([1, 2, 3, 4, 5].map(place)));
  show(createElement(PinButton, place(6)));
  act(() => button().click());
  act(() => seen!.toggle(place(6)));
  expect(hrefs()).toEqual([1, 2, 3, 4, 5].map((n) => place(n).href));
  expect(seen!.full).toBe(true);
  expect(button().getAttribute("aria-pressed")).toBe("false");
  expect(button().getAttribute("aria-disabled")).toBe("true");
  expect(readPins(KEY)).toHaveLength(MAX_PINS);
});

it("M05: moved and removed, each pin keeps its exact route and appears at most once", () => {
  localStorage.setItem(KEY, JSON.stringify([1, 2, 3, 4].map(place)));
  show();
  act(() => seen!.move(3, 0));
  expect(hrefs()).toEqual([4, 1, 2, 3].map((n) => place(n).href));
  act(() => { seen!.move(0, 1); seen!.move(1, 0); });
  expect(hrefs()).toEqual([4, 1, 2, 3].map((n) => place(n).href));
  act(() => seen!.remove(1));
  expect(seen!.pins).toEqual([4, 2, 3].map(place));
  act(() => seen!.toggle(place(1)));
  expect(seen!.pins).toEqual([4, 2, 3, 1].map(place));
  once(hrefs());
  expect(readPins(KEY)).toEqual(seen!.pins);
});
