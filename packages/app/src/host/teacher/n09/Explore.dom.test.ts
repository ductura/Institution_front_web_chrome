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
    }
  } finally {
    act(() => root.unmount());
  }
});
