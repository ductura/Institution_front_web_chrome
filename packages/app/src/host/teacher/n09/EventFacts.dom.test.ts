// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { EventFacts } from "./EventFacts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("closes the prompts on a new step and removes them when the text edit is unavailable", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const show = (index: number, source: "paste" | "editor", inserted = "Tekst") =>
    act(() => root.render(h(EventFacts, {
      change: { index, source, kind: "insert", segment: 0, blockIds: ["a"] },
      histories: new Map(), edits: [{ inserted, removed: "" }], work: { nodes: [], sources: [] },
      what: "Promjena", session: null, onPick: vi.fn(),
    })));
  const prompts = () => host.querySelector<HTMLDetailsElement>("[data-open-reading]");
  try {
    show(1, "paste");
    expect(prompts()?.open).toBe(false);
    prompts()!.open = true;
    show(2, "paste");
    expect(prompts()?.open).toBe(false);
    show(3, "editor");
    expect(prompts()).toBeNull();
    expect(host.textContent).not.toContain("zalijepljen");
    show(4, "paste", "");
    expect(prompts()).toBeNull();
    show(5, "editor");
    expect(prompts()).toBeNull();
  } finally {
    act(() => root.unmount());
  }
});
