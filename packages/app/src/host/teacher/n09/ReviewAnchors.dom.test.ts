// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Explore } from "./Explore";
import { reviewAnchors } from "./review-anchors";
import { buildSearchIndex } from "./search";
import type { Histories } from "./video";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("opens a revision with both sides, retains the filter and rejects a click after access ends", () => {
  const changes = Array.from({ length: 11 }, (_, i) => ({
    index: i + 1, segment: i, sequence: i + 1, source: "editor" as const, kind: "insert" as const, blockIds: [String(i)],
  }));
  const record = { entries: changes.map(change => ({ entry: "change" as const, change })), end: "complete" as const, total: changes.length };
  const submission = { documentId: "d", kind: "submission" as const, attempt: 1, submissionId: "private-id", revision: 6 };
  const items = reviewAnchors(record, "d", [submission], [6, 9], i => i);
  let live = true;
  const histories: Histories = new Map();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onSelection = vi.fn();
  const show = () => act(() => root.render(h(Explore, {
    anchors: { items, current: () => live },
    changes, histories, gaps: [], spans: [], initial: 1, cursor: null, searchIndex: buildSearchIndex(histories, 11),
    bookmarks: { items: [1], has: n => n === 1, add: vi.fn(), remove: vi.fn(), toggle: vi.fn() },
    work: { nodes: [], sources: [] }, onSelection, onClose: vi.fn(), onOpen: vi.fn(),
  })));
  const button = (label: string) => [...host.querySelectorAll("button")].find(b => b.textContent === label)!;
  const around = () => host.querySelectorAll('ol[aria-labelledby="rp-around-title"] button');
  const count = () => host.querySelector("[data-hidden-count]")!.textContent;
  try {
    show();
    expect(host.innerHTML).not.toContain("private-id");
    act(() => host.querySelector<HTMLButtonElement>("button[aria-pressed]")!.click());
    const before = count();
    expect(before).toContain("prikazano 1 od 11");
    act(() => button("Predaja i komentar, promjena 6").click());
    expect(document.activeElement?.textContent).toBe("Odabrani trenutak, 6");
    expect(host.textContent).toContain("Promjena 6 je izvan odabranih filtara.");
    expect(count()).toBe(before);
    expect(around()).toHaveLength(6);
    act(() => button("Prikaži više prije i poslije").click());
    expect(around()).toHaveLength(10);
    expect(count()).toBe(before);
    act(() => button("Vrati rezultate").click());
    expect(onSelection).toHaveBeenLastCalledWith(1);
    // The comment layer takes away the comment marks only, and the choice is kept for the visit.
    const step = onSelection.mock.lastCall;
    const marks = () => [...host.querySelectorAll("details button")].map(b => b.textContent).filter(label => label!.includes("promjena"));
    const layer = () => [...host.querySelectorAll("label")].find(l => l.textContent!.trim() === "Oznake komentara")!.querySelector("input")!;
    act(() => layer().click());
    expect(marks()).toEqual(["Predaja, promjena 6"]);
    expect(onSelection.mock.lastCall).toEqual(step);
    expect(around()).toHaveLength(10);
    act(() => root.render(null));
    show();
    expect(layer().checked).toBe(false);
    expect(marks()).toEqual(["Predaja, promjena 6"]);
    act(() => layer().click());
    expect(marks()).toEqual(["Predaja i komentar, promjena 6", "Komentar, promjena 9"]);
    live = false;
    act(() => button("Komentar, promjena 9").click());
    expect(onSelection).toHaveBeenLastCalledWith(1);
    expect(host.textContent).not.toContain("Komentar, promjena 9");
    expect(host.textContent).not.toContain("Pregled od predaje ili komentara");
  } finally { act(() => root.unmount()); host.remove(); }
});
