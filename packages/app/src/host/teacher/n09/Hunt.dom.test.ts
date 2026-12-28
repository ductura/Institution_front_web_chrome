// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { narrowingMessages as reportText } from "./narrowing.messages.hr";
import { Hunt } from "./Hunt";
import { ParagraphDialog } from "./ParagraphDialog";
import { huntMessages as t } from "./hunt.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const history = [1, 2, 3, 4, 5].map(index => ({
  entry: "change", index: index * 2, before: String(index - 1), after: String(index),
})) as ParagraphHistoryEntry[];

function mount(entries = history, reports: readonly number[] = []) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onShow = vi.fn();
  const render = (at: number) => act(() => root.render(createElement(Hunt, {
    history: entries, reports: reports.map(before => ({ before, last: before })), ordinal: 1, total: 10, at, onShow, onClose: vi.fn(), timeOf: () => null,
  })));
  const button = (text: string) => [...host.querySelectorAll("button")].find(b => b.textContent === text)!;
  const click = (text: string) => act(() => button(text).click());
  afterUnmount = () => { act(() => root.unmount()); host.remove(); };
  return { host, onShow, render, click, button };
}
let afterUnmount: () => void;
afterEach(() => afterUnmount());

it("accepts either endpoint first, halves the candidate states and focuses the result action", () => {
  const { host, render, click, onShow, button } = mount();
  render(10);
  expect(document.activeElement).toBe(button(t.still));
  click(t.other);
  render(2);
  click(t.still);
  expect(onShow).toHaveBeenLastCalledWith(6);
  render(6);
  click(t.still);
  expect(onShow).toHaveBeenLastCalledWith(8);
  render(8);
  click(t.other);
  expect(host.textContent).toContain(t.found(8, null));
  expect(document.activeElement).toBe(button(t.again));
  click(t.again);
  expect(document.activeElement).toBe(button(t.still));
});

it("never jumps across a break, from a missing state or from reversed marks", () => {
  const entries = history.slice();
  entries.splice(2, 0, { entry: "gap", beforeIndex: 5, gap: "starts_later" });
  const { host, render, click, onShow, button } = mount(entries);
  render(0);
  expect(button(t.still).disabled).toBe(true);
  render(5);
  expect(button(t.other).disabled).toBe(true);
  render(4);
  click(t.still);
  render(2);
  click(t.other);
  expect(host.textContent).toContain(t.invalid);
  render(6);
  click(t.other);
  expect(host.textContent).toContain(t.gap);
  expect(onShow).not.toHaveBeenCalled();
});

it("discards a result after seeking away even if the reader returns to the same change", () => {
  const { host, render, click } = mount();
  render(2);
  click(t.still);
  render(4);
  click(t.other);
  expect(host.textContent).toContain(t.found(4, null));
  render(6);
  expect(host.textContent).toContain(t.initial(1));
  render(4);
  expect(host.textContent).not.toContain(t.found(4, null));
});

it("offers the two marks only for consecutive, connected text states within the replay", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  afterUnmount = () => { act(() => root.unmount()); host.remove(); };
  const entry = (index: number, before: string, after: string): ParagraphHistoryEntry => ({
    entry: "change", kind: "insert", source: "editor", index, before, after, removed: "", inserted: "",
  });
  const first = entry(1, "", "A");
  const second = entry(3, "A", "B");
  const gap = { entry: "gap", beforeIndex: 2, gap: "resumed" } as const;
  const offered = (entries: ParagraphHistoryEntry[], huntTotal = 4) => {
    act(() => root.render(createElement(ParagraphDialog, {
      ordinal: 1, trail: { history: entries, at: 1, text: "A" }, huntTotal, onHunt: vi.fn(),
      changes: entries.flatMap(e => e.entry === "gap" ? [] : [{ index: e.index, kind: "type" as const, inserted: "", removed: "" }]),
      isScoped: true, narrowed: false, onOnly: vi.fn(), onWhole: vi.fn(), onClose: vi.fn(), onJump: vi.fn(),
    })));
    return !!host.querySelector("[data-hunt-open]");
  };
  expect(offered([first, entry(2, "A", "A")])).toBe(false);
  expect(offered([first, gap, second])).toBe(false);
  expect(offered([first, entry(2, "X", "B")])).toBe(false);
  expect(offered([first, second], 2)).toBe(false);
  expect(offered([first, entry(2, "A", "A"), second])).toBe(true);
  expect(offered([first, gap, second, entry(4, "B", "C")])).toBe(true);
});

it("starts long results at the top and leaves scrolling keys to the focused panel", () => {
  const { host, render, click } = mount();
  render(2);
  click(t.still);
  render(4);
  const panel = host.querySelector<HTMLElement>("[data-hunt]")!;
  Object.defineProperties(panel, { scrollHeight: { value: 600 }, clientHeight: { value: 180 } });
  panel.scrollTop = 80;
  click(t.other);
  expect(panel.scrollTop).toBe(0);
  expect(panel.tabIndex).toBe(0);
  expect(document.activeElement).toBe(panel);
  const keys = vi.fn();
  // React delegates to the root. Listen above it, as the replay window does.
  const outside = document.body.appendChild(document.createElement("div"));
  outside.appendChild(host);
  outside.addEventListener("keydown", keys);
  for (const key of ["Home", "End", "PageUp", "PageDown", "ArrowDown", " "]) {
    expect(panel.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }))).toBe(true);
  }
  expect(keys).not.toHaveBeenCalled();
  panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(keys).toHaveBeenCalledOnce();
  outside.remove();
});

it.each([5, 6])("qualifies a known change at 6 when the browser reported a break before %i", (index) => {
  const { host, render, click, onShow } = mount(history, [index]);
  render(4);
  click(t.still);
  render(6);
  click(t.other);
  expect(onShow).toHaveBeenLastCalledWith(6);
  const status = host.querySelector('[role="status"]')!;
  const result = status.textContent!;
  const spoken = host.querySelector('[aria-live="polite"]')!;
  expect(spoken?.textContent).toBe(`${reportText.recorded(6)} ${reportText.reported(index)}`);
  expect(spoken.childNodes).toHaveLength(1);
  expect(spoken.getAttribute("aria-atomic")).toBe("true");
  expect(status.getAttribute("aria-live")).toBe("off");
  expect(status.querySelectorAll('p[aria-hidden="true"]')).toHaveLength(2);
  expect(result).toContain("Prije 2");
  expect(result).toContain("Poslije 3");
  expect(result).toContain(`Dio koraka pisanja prije promjene ${index} nije zaprimljen.`);
  expect(result).toContain("Točan trenutak promjene nije poznat.");
  expect(result).not.toContain(t.gap);
  click(t.again);
  expect(spoken.textContent).toBe("");
  expect(status.getAttribute("aria-live")).not.toBe("off");
  expect(host.textContent).not.toContain("nije zaprimljen");
});

it("leaves a report at or before the earlier mark and one after the result outside the answer", () => {
  const { host, render, click } = mount(history, [4, 5, 7]);
  render(5);
  click(t.still);
  render(6);
  click(t.other);
  expect(host.textContent).toContain(t.found(6, null));
  expect(host.textContent).not.toContain("nije zaprimljen");
});
