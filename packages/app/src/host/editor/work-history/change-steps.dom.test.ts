// @vitest-environment jsdom
// The way from change to change over an opened version: the arrows, their keys and the number of the change.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { savedWork } from "../../shared/work-paper/saved-work";
import { workHistoryHr as t } from "./messages.hr";
import { versionChange } from "./version-change";
import { ChangePaper } from "./VersionPaper";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let shown: Element[] = [];
beforeEach(() => { shown = []; Element.prototype.scrollIntoView = vi.fn(function scroll(this: Element) { shown.push(this); }); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

const work = (...texts: (string | null)[]) => savedWork(JSON.stringify({ schemaVersion: 1, nodes: texts.flatMap((text, i) => (text === null ? []
  : [{ type: "paragraph", id: `cccccccc-cccc-4ccc-8ccc-00000000000${i}`, children: [{ type: "text", text, marks: [] }] }])) }))!;
const BEFORE = work("Okupljaju susjede i cijeli grad.", "Ostaje kako jest.", "Ovaj odlomak nestaje.", "Vrt je velik, a ograda mala.");
const AFTER = work("Okupljaju stanovnike i cijeli grad.", "Ostaje kako jest.", null, "Vrt je velik, a ograda visoka.");

function draw(before = BEFORE, after = AFTER) {
  const dialog = document.body.appendChild(document.createElement("dialog"));
  root = createRoot(dialog);
  act(() => root!.render(h(ChangePaper, { change: versionChange(before, after), name: "Verzija 1", revision: 1, format: undefined, tools: null })));
  return dialog;
}
const place = () => document.querySelector("[aria-live]")?.textContent;
const at = () => shown.at(-1)?.textContent;
const press = (label: string) => act(() => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
const key = (target: Element, name: string, more: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more });
  act(() => { target.dispatchEvent(event); });
  return event;
};

it("opens on the first change and goes round them; the old and the new words are one change", () => {
  draw();
  expect([place(), at()]).toEqual(["1 od 3", "susjede"]);
  press(t.nextChange);
  expect([place(), at()]).toEqual(["2 od 3", "Ovaj odlomak nestaje."]);
  press(t.nextChange);
  expect([place(), at()]).toEqual(["3 od 3", "mala"]);
  press(t.nextChange);
  expect(place()).toBe("1 od 3");
  press(t.previousChange);
  expect(place()).toBe("3 od 3");
});

it("goes by the arrow keys from anywhere in the window, but not with a modifier", () => {
  const dialog = draw();
  expect(key(dialog, "ArrowRight").defaultPrevented).toBe(true);
  expect(place()).toBe("2 od 3");
  key(document.querySelector("input[type=checkbox]")!, "ArrowLeft");
  expect(place()).toBe("1 od 3");
  expect(key(dialog, "ArrowRight", { altKey: true }).defaultPrevented).toBe(false);
  expect(key(dialog, "ArrowDown").defaultPrevented).toBe(false);
  expect(place()).toBe("1 od 3");
  // The button that opened the version is gone, and the focus with it.
  key(document.body, "ArrowRight");
  expect(place()).toBe("2 od 3");
  key(document.body.appendChild(document.createElement("button")), "ArrowRight");
  expect(place()).toBe("2 od 3");
});

it("starts again from the first when only the changed is shown", () => {
  draw();
  press(t.nextChange);
  act(() => document.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  expect(place()).toBe("1 od 3");
});

it("has no arrows for a single change", () => {
  draw(work("Jedan.", "Dva."), work("Jedan.", "Tri."));
  expect(place()).toBeUndefined();
  expect(document.querySelector(`button[aria-label="${t.nextChange}"]`)).toBeNull();
});
