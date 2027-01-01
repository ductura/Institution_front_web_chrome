// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { Explore } from "./Explore";
import { buildSearchIndex } from "./search";
import type { Histories } from "./video";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("restores the exact step within a group, coalesces a drag and keeps player moves out of view history", () => {
  const changes = [1, 2, 3].map(index => ({
    index, evidenceKind: "observed" as const, kind: "insert" as const, source: "editor" as const, blockIds: ["a"], segment: 0,
  }));
  const histories: Histories = new Map([["a", changes.map(change => ({
    ...change, entry: "change" as const, before: "a".repeat(change.index - 1), after: "a".repeat(change.index),
    removed: "", inserted: "a",
  }))]]);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const props = {
    changes, histories, gaps: [], spans: [], initial: 1, searchIndex: buildSearchIndex(histories, 3),
    bookmarks: { items: [3], has: (n: number) => n === 3, add: vi.fn(), remove: vi.fn(), toggle: vi.fn() },
    work: { nodes: [], sources: [] }, onSelection: vi.fn(), onClose: vi.fn(), onOpen: vi.fn(),
  };
  const show = (key: string, cursor: { index: number } | null) =>
    act(() => root.render(h(Explore, { ...props, key, cursor })));
  const button = (label: string) => [...host.querySelectorAll("button")].find(b => b.textContent === label);
  const range = () => host.querySelector<HTMLInputElement>('input[type="range"]')!;
  try {
    show("first", null);
    expect(host.querySelector('[aria-label="Rezultati pretrage"] [data-evidence]')?.textContent).toBe("Vrsta dokaza: opaženo.");
    for (const step of [3, 2]) act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(range(), String(step));
      range().dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(range().value).toBe("2");
    const back = button("Prethodni pogled")!;
    const forward = button("Sljedeći pogled")!;
    act(() => back.click());
    expect(range().value).toBe("1");
    expect(back.getAttribute("aria-disabled")).toBe("true");
    act(() => forward.click());
    expect(range().value).toBe("2");
    const marked = host.querySelector<HTMLButtonElement>("button[aria-pressed]")!;
    act(() => marked.click());
    expect(marked.getAttribute("aria-pressed")).toBe("true");
    expect([range().min, range().value, range().max]).toEqual(["1", "3", "3"]);
    show("first", { index: 1 });
    show("first", { index: 2 });
    expect(button("Vrati rezultate")).toBeDefined();
    act(() => back.click());
    expect(marked.getAttribute("aria-pressed")).toBe("false");
    expect(range().value).toBe("2");
    act(() => forward.click());
    expect(marked.getAttribute("aria-pressed")).toBe("true");
    expect(button("Vrati rezultate")).toBeDefined();
    show("second", null);
    expect(button("Prethodni pogled")).toBeUndefined();
    expect(range().value).toBe("1");
    act(() => host.querySelector<HTMLButtonElement>("button[aria-pressed]")!.click());
    const slider = range();
    act(() => {
      slider.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(slider, "2");
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(document.activeElement).toBe(slider);
    expect(host.textContent).toContain("Promjena 2 je izvan odabranih filtara.");
    act(() => button("Vrati rezultate")!.click());
    expect(range().value).toBe("3");
    expect(button("Vrati rezultate")).toBeUndefined();
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("labels neighbouring changes independently and does not infer a label from the neighbouring source", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const histories: Histories = new Map();
  const changes = [1, 2, 3].map(index => ({
    index, kind: "insert" as const, source: "paste" as const, blockIds: [String(index)], segment: 0,
    ...(index === 1 ? { evidenceKind: "imported" as const } : {}),
  }));
  try {
    act(() => root.render(h(Explore, {
      changes, histories, gaps: [], spans: [], initial: 2, cursor: null, searchIndex: buildSearchIndex(histories, 3),
      bookmarks: { items: [], has: () => false, add: vi.fn(), remove: vi.fn(), toggle: vi.fn() },
      work: { nodes: [], sources: [] }, onSelection: vi.fn(), onClose: vi.fn(), onOpen: vi.fn(),
    })));
    for (const selector of ['[aria-label="Rezultati pretrage"]', '[aria-labelledby="rp-around-title"]']) {
      const labels = host.querySelectorAll(selector + " [data-evidence]");
      expect(labels).toHaveLength(1);
      expect(labels[0]?.textContent).toContain("prije uvoza.");
      expect(host.querySelector(selector)?.textContent).toContain("Razina dokaza nije zabilježena.");
    }
  } finally {
    act(() => root.unmount());
  }
});

it("lists each marked segment once, outside filters, and selects its first shown change (R-132)", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const histories: Histories = new Map();
  const stamp = { recorded: "2026-10-12T08:03:00.000Z", received: "2026-10-12T08:08:00.000Z", late: true };
  const changes = [0, 1, 1, 2, 3, 4, 5, 6, 7].map((segment, i) => ({
    index: i + 1, kind: "insert" as const, source: "editor" as const, blockIds: [String(i)], segment,
    ...(segment === 3 ? {} : { arrival: { ...stamp, late: segment !== 0 } }),
  }));
  const props = {
    histories, gaps: [], spans: [], initial: 1, cursor: null, searchIndex: buildSearchIndex(histories, changes.length),
    bookmarks: { items: [], has: () => false, add: vi.fn(), remove: vi.fn(), toggle: vi.fn() },
    work: { nodes: [], sources: [] }, onSelection: vi.fn(), onClose: vi.fn(), onOpen: vi.fn(),
  };
  const list = () => [...host.querySelectorAll("summary")].find(s => s.textContent === "Naknadno primljeni odsječci")?.parentElement;
  try {
    act(() => root.render(h(Explore, { ...props, changes: [changes[0]!, changes[4]!] })));
    expect(list()).toBeUndefined();
    act(() => root.render(h(Explore, { ...props, changes })));
    const panel = list()!;
    expect(panel).toBeDefined();
    act(() => panel.querySelector("summary")!.click());
    const rows = () => [...panel.querySelectorAll("li")];
    expect(rows()).toHaveLength(5);
    expect(rows()[0]!.textContent).toContain("Prikaži promjenu 2 iz odsječka 2");
    expect(rows()[0]!.textContent).toContain("Zabilježeni kraj odsječka: 12. listopada 2026. u 10:03. Primitak na poslužitelju: 12. listopada 2026. u 10:08.");
    expect(panel.textContent).not.toContain("iz odsječka 4");
    const page = (label: string) => [...panel.querySelectorAll("button")].find(b => b.textContent === label)!;
    act(() => page("Sljedeći odsječci").click());
    expect(rows()).toHaveLength(1);
    expect(rows()[0]!.textContent).toContain("Prikaži promjenu 9 iz odsječka 8");
    act(() => page("Prethodni odsječci").click());
    const marked = host.querySelector<HTMLButtonElement>("button[aria-pressed]")!;
    act(() => marked.click());
    expect(list()).toBe(panel);
    act(() => rows()[0]!.querySelector("button")!.click());
    expect(props.onSelection).toHaveBeenLastCalledWith(2);
    expect(marked.getAttribute("aria-pressed")).toBe("true");
    expect(host.textContent).toContain("Promjena 2 je izvan odabranih filtara.");
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("shows beside each filter the number of rows the list holds with it (PL-3R24)", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const changes = [1, 2, 3].map(index => ({
    index, kind: "insert" as const, source: index === 3 ? "paste" as const : "editor" as const, blockIds: [String(index)], segment: 0,
  }));
  const histories: Histories = new Map(changes.map(change => [String(change.index), [{
    ...change, entry: "change" as const, before: "", after: "a", removed: "", inserted: "a",
  }]]));
  const rows = () => host.querySelectorAll('[aria-label="Rezultati pretrage"] button').length;
  const select = () => host.querySelector<HTMLSelectElement>('[aria-label="Vrsta promjene"]')!;
  try {
    act(() => root.render(h(Explore, {
      changes, histories, gaps: [], spans: [], initial: 1, cursor: null, searchIndex: buildSearchIndex(histories, 3),
      bookmarks: { items: [], has: () => false, add: vi.fn(), remove: vi.fn(), toggle: vi.fn() },
      work: { nodes: [], sources: [] }, onSelection: vi.fn(), onClose: vi.fn(), onOpen: vi.fn(),
    })));
    const options = [...select().options].map(o => ({ value: o.value, count: Number(/\((\d+)\)$/.exec(o.textContent!)![1]) }));
    expect(options.find(o => o.value === "paste")!.count).toBe(1);
    for (const { value, count } of options) {
      act(() => { select().value = value; select().dispatchEvent(new Event("change", { bubbles: true })); });
      expect(rows()).toBe(count);
    }
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
