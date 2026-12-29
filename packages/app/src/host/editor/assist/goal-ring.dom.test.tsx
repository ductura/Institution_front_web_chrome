// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { BalancePanel } from "./AssistCards";
import type { AssistChapter } from "./blocks";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function chapter(id: string, words: number, parentId: string | null = null): AssistChapter {
  return { id, title: id, level: parentId ? 2 : 1, number: id, text: "", words, cites: 0, parentId, empty: words === 0 };
}

function mount(targets: Record<string, number>, chapters = [chapter("a", 20), chapter("a1", 30, "a"), chapter("b", 150)]) {
  const host = document.createElement("div");
  const root = createRoot(host);
  const onJump = vi.fn();
  act(() => root.render(<BalancePanel chapters={chapters} targets={targets} status={{ kind: "unknown", words: 200, by: 0 }}
    canDistribute={false} onDistribute={() => null} onJump={onJump} />));
  const offsets = Array.from(host.querySelectorAll("svg circle[pathLength]"), (arc) => arc.getAttribute("stroke-dashoffset"));
  return { host, offsets, onJump, close: () => act(() => root.unmount()) };
}

describe("chapter word goals", () => {
  it("weights progress by words, includes children once and keeps jumps accessible", () => {
    const { host, offsets, onJump, close } = mount({ a: 100, a1: 100, b: 150, removed: 200 });
    expect(host.textContent).toContain("Ukupno: 200 od 250 riječi");
    expect(offsets).toEqual(["20", "50", "0"]);
    expect(host.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(3);
    const button = host.querySelector("button")!;
    expect(button.textContent).toContain("50 / 100 riječi, nedostaje 50");
    button.click();
    expect(onJump).toHaveBeenCalledWith("a");
    close();
  });

  it("labels partial totals and preserves overage in text even when the ring is full", () => {
    const { host, offsets, close } = mount({ b: 100 });
    expect(host.textContent).toContain("Poglavlja s ciljem: 150 od 100 riječi");
    expect(host.textContent).toContain("50 iznad cilja");
    expect(host.textContent).toContain("50 riječi, bez cilja");
    expect(offsets).toEqual(["0", "0"]);
    close();
  });

  it("distinguishes a zero word count from a missing or invalid goal", () => {
    const { offsets, close } = mount({ a: 100 }, [chapter("a", 0)]);
    expect(offsets).toEqual(["100", "100"]);
    close();
    const empty = mount({ a: 0, b: -1 });
    expect(empty.host.querySelector("svg")).toBeNull();
    expect(empty.host.textContent).not.toMatch(/Ukupno|Crtica|NaN/);
    empty.close();
  });
});
