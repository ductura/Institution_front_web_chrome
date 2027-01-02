// @vitest-environment jsdom
// R-74: the chosen layers stay for the visit; closing "Istraži" loses the rest of the view, never them.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { Explore } from "./Explore";
import { keepLayers, keptLayers } from "./layer-choice";
import { buildSearchIndex } from "./search";
import type { Histories } from "./video";

const notes = vi.hoisted(() => ({ explained: null as ((step: number) => boolean) | null }));
vi.mock("./StepExplanation", async (original) => ({ ...await original<object>(), useSavedExplanations: () => notes.explained }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { sessionStorage.clear(); notes.explained = null; vi.restoreAllMocks(); });

const changes = [1, 2].map(index => ({ index, evidenceKind: "observed" as const, kind: index === 1 ? "insert" as const : "format" as const, source: "editor" as const, blockIds: ["a"], segment: 0 }));
const histories: Histories = new Map([["a", changes.map(change => ({ ...change, entry: "change" as const, before: "", after: "a", removed: "", inserted: "a" }))]]);

function opened(layerIndex: Uint8Array | null = Uint8Array.from([0, 1, 4])) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const render = () => act(() => root.render(h(Explore, {
    changes, histories, gaps: [], spans: [], initial: 1, cursor: null, searchIndex: buildSearchIndex(histories, 2), ...(layerIndex && { layerIndex }),
    bookmarks: { items: [], has: () => false, add: vi.fn(), remove: vi.fn(), toggle: vi.fn() },
    work: { nodes: [], sources: [] }, onSelection: vi.fn(), onClose: vi.fn(), onOpen: vi.fn(),
  })));
  render();
  const box = (label: string) => [...host.querySelectorAll("label")].find(l => l.textContent!.startsWith(label))!.querySelector("input")!;
  return { host, render, box, tick: (label: string) => act(() => box(label).click()), close: () => { act(() => root.unmount()); host.remove(); } };
}

it("keeps the chosen layers when Explore is closed and opened again, until they are cleared", () => {
  let view = opened();
  view.tick("Oblikovanje");
  view.close();
  view = opened();
  expect(view.box("Oblikovanje").checked).toBe(true);
  expect(view.box("Struktura").checked).toBe(false);
  view.tick("Oblikovanje");
  view.close();
  expect(keptLayers()).toEqual([]);
});

it("brings the layer of explanations back once they are read, and keeps it while they are not", () => {
  keepLayers(["format", "note"]);
  const view = opened();
  expect(view.box("Oblikovanje").checked).toBe(true);
  expect(keptLayers()).toEqual(["format", "note"]);
  notes.explained = () => true;
  view.render();
  expect(view.box("Spremljeno objašnjenje").checked).toBe(true);
  view.close();
});

it("filters nothing where the layers are not offered", () => {
  keepLayers(["citations"]);
  const view = opened(null);
  expect(view.host.textContent).not.toContain("Slojevi promjena");
  expect(view.host.textContent).not.toContain("Prikaži sve promjene");
  view.close();
});

it("ignores names it does not know and a browser that refuses storage", () => {
  sessionStorage.setItem("ductura.replay.step.layers", "format,claim,format");
  expect(keptLayers()).toEqual(["format"]);
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("refused"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("refused"); });
  keepLayers(["format"]);
  expect(keptLayers()).toEqual([]);
});
