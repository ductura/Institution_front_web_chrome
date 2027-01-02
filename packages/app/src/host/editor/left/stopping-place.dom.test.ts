// @vitest-environment jsdom
// PL-E09: the place to come back to is kept by the work itself, not by the left panel.
import { act, createElement as h, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { cardsKey } from "../assist/work-notes";
import { ResumeEntry, StoppingPlaceHost } from "./LeftSectionsHost";

const now = vi.hoisted(() => ({ editor: null as unknown, toc: { currentKey: null as string | null }, told: new Set<() => void>() }));
vi.mock("@/components/editor/LocalDocument", async (original) => ({ ...(await original<Record<string, unknown>>()), useLocalEditor: () => now.editor }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", async (original) => ({ ...(await original<Record<string, unknown>>()), useLocalEditor: () => now.editor }));
vi.mock("../../../../../editor-core/src/outline/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  createTocStore: () => ({ subscribe: (on: () => void) => { now.told.add(on); return () => now.told.delete(on); }, getSnapshot: () => now.toc }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const heading = (text: string, nodeId: string) => ({ type: "heading", attrs: { level: 2, nodeId }, content: [{ type: "text", text }] });
const doc = { type: "doc", content: [heading("Uvod", "a"), heading("Rasprava", "b"), heading("Zaključak", "c")] };
let focus: Set<() => void>;
const open = () => {
  focus = new Set();
  now.editor = {
    getJSON: () => doc, isDestroyed: false, isEditable: true, isFocused: false,
    on: (name: string, run: () => void) => { if (name === "focus") focus.add(run); },
    off: (name: string, run: () => void) => { if (name === "focus") focus.delete(run); },
  };
  now.toc = { currentKey: "a" };
};
const moveTo = (id: string) => act(async () => { now.toc = { currentKey: id }; now.told.forEach((on) => on()); });
const kept = () => JSON.parse(localStorage.getItem(cardsKey("w")) ?? "{}").lastChapterId;

let root: Root | null = null;
const show = (panel: boolean) => act(async () => {
  root ??= createRoot(document.body.appendChild(document.createElement("div")));
  root.render(h(Fragment, null, h(StoppingPlaceHost, { workId: "w" }), panel && h(ResumeEntry, { workId: "w", editor: now.editor as never })));
});
const leave = () => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; };
beforeEach(open);
afterEach(() => { leave(); localStorage.clear(); });

it("saves the chapter without the left panel, beside the other notes of the cards", async () => {
  localStorage.setItem(cardsKey("w"), JSON.stringify({ selfNote: "sutra dalje", targets: { a: 200 } }));
  await show(false);
  await moveTo("b");
  expect(JSON.parse(localStorage.getItem(cardsKey("w"))!)).toMatchObject({ lastChapterId: "b", selfNote: "sutra dalje", targets: { a: 200 } });
});

it("opening a work at its first chapter does not replace the place left; entering the text there does", async () => {
  localStorage.setItem(cardsKey("w"), JSON.stringify({ lastChapterId: "b" }));
  await show(false);
  expect(kept()).toBe("b");
  await act(async () => { focus.forEach((run) => run()); });
  expect(kept()).toBe("a");
});

it("a panel opened late offers where the last visit stopped, and the next visit where this one did", async () => {
  localStorage.setItem(cardsKey("w"), JSON.stringify({ lastChapterId: "b" }));
  await show(false);
  await moveTo("c");
  await show(true);
  expect(document.querySelector("[data-entry=resume]")?.textContent).toContain("Rasprava");
  leave();
  open();
  await show(true);
  expect(document.querySelector("[data-entry=resume]")?.textContent).toContain("Zaključak");
});
