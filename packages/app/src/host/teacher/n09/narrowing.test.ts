// @vitest-environment jsdom
// R-42: the questions end on the one change that brought what the reader looks for, in as few steps as halving allows.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { displayMessages as d } from "./display.messages.hr";
import { FindMoment } from "./FindMoment";
import { firstReport, narrow, reportsOf, statesOf } from "./narrowing";
import { narrowingMessages as t } from "./narrowing.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const change = (index: number, before: string | null, after: string | null) =>
  ({ entry: "change", index, kind: "insert", source: "editor", before, after, removed: "", inserted: "" }) as ParagraphHistoryEntry;
const gap = (beforeIndex: number): ParagraphHistoryEntry => ({ entry: "gap", gap: "resumed", beforeIndex });
/** Seven changes; the word looked for ("treća") comes with change 5. */
const history = [
  change(1, null, "Prva"), change(2, "Prva", "Prva i"), change(3, "Prva i", "Prva i"), change(4, "Prva i", "Prva i druga"), gap(5),
  change(5, "Prva i druga", "Prva, druga i treća"), change(8, "Prva, druga i treća", "Prva, druga i treća."), change(9, "Prva, druga i treća.", "Ona, druga i treća."),
];

describe("narrowing down a change of a paragraph (R-42)", () => {
  it("takes only the changes of its text up to the moment shown, and says where the record has a break", () => {
    expect(statesOf(history, 8).map((s) => [s.index, s.gap])).toEqual([[1, false], [2, false], [4, false], [5, true], [8, false]]);
    expect(statesOf(history, 4).some((s) => s.gap)).toBe(false);
    expect(statesOf([gap(1), change(1, "a", "b")], 1)[0]?.gap).toBe(false);
    expect(statesOf([change(1, "a", null)], 1)[0]?.after).toBe("");
  });

  it("finds every possible change, never with more questions than it promised", () => {
    for (let states = 1; states <= 70; states++) for (let wanted = 0; wanted < states; wanted++) {
      const answers: boolean[] = [];
      let now = narrow(-1, states - 1, answers);
      const promised = now.done ? 0 : now.left;
      while (!now.done) { answers.push(now.ask >= wanted); now = narrow(-1, states - 1, answers); }
      expect(now.found).toBe(wanted);
      expect(answers.length).toBeLessThanOrEqual(promised);
    }
  });
});

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

function mount(entries: readonly ParagraphHistoryEntry[], onJump = vi.fn(), reports: readonly number[] = []) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(FindMoment, { history: entries, at: 9, onJump, reports: reports.map(before => ({ before, last: before })) })));
  const press = (name: string) => act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!.click());
  return { host, onJump, press };
}

describe("the questions in the window of a paragraph", () => {
  it("leads by answers to the change, says there is a break before it, and opens it", () => {
    const { host, onJump, press } = mount(history);
    press(t.open);
    press(t.start);
    for (let asked = 0; host.querySelector("[data-state]") !== null; asked++) {
      expect(asked).toBeLessThan(3);
      press(host.querySelector("[data-state]")!.textContent!.includes("treća") ? t.yes : t.no);
      expect(document.activeElement?.textContent).toBe(t.open);
    }
    expect(host.textContent).toContain(t.recorded(5));
    expect(host.textContent).not.toContain(t.found(5));
    expect(host.textContent).toContain("Uzrok nepoznat.");
    expect(host.textContent).not.toContain(t.more);
    expect(host.textContent).toContain(t.gap);
    press(d.sentenceJump(5));
    expect(onJump).toHaveBeenCalledWith(5);
    press(t.again);
    expect(host.textContent).toContain(t.intro);
  });

  it("is not offered for a paragraph with only a few changes", () => {
    expect(mount(history.slice(0, 4)).host.textContent).toBe("");
  });
});

it.each([3, 4])("keeps the recorded change at 4 but qualifies the result after a report before %i", (index) => {
  const { host, press, onJump } = mount(history, vi.fn(), [index]);
  press(t.open);
  press(t.start);
  press(t.yes);
  press(t.no);
  press(t.no);
  const status = host.querySelector('[role="status"]')!;
  const result = status.textContent!;
  const spoken = host.querySelector('[aria-live="polite"]')!;
  expect(spoken?.textContent).toBe(`${t.recorded(4)} ${t.reported(index)}`);
  expect(spoken.childNodes).toHaveLength(1);
  expect(spoken.getAttribute("aria-atomic")).toBe("true");
  expect(status.getAttribute("aria-live")).toBe("off");
  expect(status.querySelectorAll('p[aria-hidden="true"]')).toHaveLength(2);
  expect(result).toContain(`Dio koraka pisanja prije promjene ${index} nije zaprimljen.`);
  expect(result).toContain("Točan trenutak promjene nije poznat.");
  expect(result).not.toContain(t.found(4));
  expect(result).not.toContain(t.gap);
  expect(result).toContain("Prva i druga");
  press(d.sentenceJump(4));
  expect(onJump).toHaveBeenCalledWith(4);
});

it("distinguishes a browser report from an observed gap at the same boundary", () => {
  const { host, press } = mount(history, vi.fn(), [5]);
  press(t.open);
  press(t.start);
  press(t.no);
  press(t.yes);
  expect(host.textContent).toContain(t.gap);
  expect(host.textContent).toContain("Dio koraka pisanja prije promjene 5 nije zaprimljen.");
  expect(host.querySelector('[aria-live="polite"]')?.textContent).toBe(`${t.recorded(5)} ${t.reported(5)} ${t.gap}`);
});

it("includes a report before the very first recorded change", () => {
  const { host, press } = mount(history, vi.fn(), [1]);
  press(t.open);
  press(t.start);
  press(t.yes);
  press(t.yes);
  expect(host.textContent).toContain("Dio koraka pisanja prije promjene 1 nije zaprimljen.");
});

it("does not qualify a later result once the report is outside the narrowed interval", () => {
  const { host, press } = mount(history, vi.fn(), [1, 2, 5]);
  press(t.open);
  press(t.start);
  press(t.yes);
  press(t.no);
  press(t.no);
  expect(host.textContent).toContain(t.found(4));
  expect(host.textContent).not.toContain("nije zaprimljen");
});

describe("a browser report belongs to the entire recorded event", () => {
  const step = (index: number, segment: number, sequence?: number, reported = false) => ({
    index, segment, ...(sequence !== undefined && { sequence }), ...(reported && { stepsNotReceived: true as const }),
  });

  it("still qualifies a paragraph restored under its own id later in that event", () => {
    const reports = reportsOf([step(5, 3, 5, true), step(6, 3, 5), step(7, 3, 5), step(8, 3, 6)]);
    expect(firstReport(reports, 6, 7)).toBe(5);
    expect(firstReport(reports, 5, 6)).toBe(5);
    expect(firstReport(reports, 7, 8)).toBeUndefined();
    expect(firstReport(reports, 6, 8)).toBeUndefined();
    expect(firstReport(reports, 0, 4)).toBeUndefined();
  });

  it("does not join equal sequence numbers across segments or unknown events", () => {
    const reports = reportsOf([step(1, 0, 7, true), step(2, 1, 7), step(3, 1, undefined, true), step(4, 1), step(5, 1, 8)]);
    expect(firstReport(reports, 1, 2)).toBeUndefined();
    expect(firstReport(reports, 2, 3)).toBe(3);
    expect(firstReport(reports, 3, 4)).toBeUndefined();
    expect(firstReport(reports, 4, 5)).toBeUndefined();
  });
});

it("does not claim the first visible edit introduced text after a missing beginning", () => {
  const { host, press } = mount([
    { entry: "gap", beforeIndex: 1, gap: "starts_later" },
    change(1, "A", "AB"), change(2, "AB", "ABC"), change(3, "ABC", "ABCD"), change(4, "ABCD", "ABCDE"),
  ]);
  press(t.open);
  press(t.start);
  press(t.yes);
  press(t.yes);
  expect(host.textContent).toContain(t.recorded(1));
  expect(host.textContent).not.toContain(t.found(1));
  expect(host.textContent).toContain("Uzrok nepoznat.");
  expect(host.textContent).not.toContain(t.more);
});

function choose(host: HTMLElement, from: number, to: number) {
  for (const [i, position] of [from, to].entries()) {
    const select = host.querySelectorAll("select")[i]!;
    select.value = String(position);
    act(() => { select.dispatchEvent(new Event("change", { bubbles: true })); });
  }
}

it.each([2, 3, 5])("finds a temporary marker at %i even though the last version lacks it", target => {
  const versions = Array.from({ length: 9 }, (_, i) => i + 1 === target ? "CILJ" : String(i));
  const { host, press, onJump } = mount(versions.map((text, i) => change(i + 1, versions[i - 1] ?? null, text)));
  press(t.open);
  choose(host, 1, target);
  expect(host.textContent).toContain("CILJ");
  press(t.start);
  for (let i = 0; host.querySelector("[data-state]"); i++) {
    expect(i).toBeLessThan(3);
    press(t.no);
  }
  expect(host.querySelector('[role="status"]')?.textContent).toContain(t.found(target));
  expect(document.activeElement?.textContent).toBe(t.open);
  press(d.sentenceJump(target));
  expect(onJump).toHaveBeenCalledWith(target);
  press(t.again);
  expect(document.activeElement?.textContent).toBe(t.open);
  press(t.open);
  expect(host.textContent).toBe(t.open);
});

it("requires ordered endpoints and loses the choice on another reading", () => {
  const { host, press, onJump } = mount(history);
  press(t.open);
  for (const end of [2, 3]) {
    choose(host, 3, end);
    press(t.start);
    expect(host.textContent).toContain(t.order);
    expect(host.querySelector("[data-state]")).toBeNull();
  }
  choose(host, 3, 4);
  press(t.start);
  expect(host.textContent).toContain(t.recorded(5));
  act(() => root!.render(h(FindMoment, { history, at: 8, onJump })));
  expect(host.textContent).toBe(t.open);
});

it("distinguishes a mismatched pair from a recorded gap, even with a report", () => {
  const { host, press } = mount([change(1, "a", "b"), change(2, "c", "d"), change(3, "d", "e"), change(4, "e", "f")], vi.fn(), [2]);
  press(t.open);
  choose(host, 1, 2);
  press(t.start);
  expect(host.querySelector('[aria-live="polite"]')?.textContent).toBe(`${t.recorded(2)} ${t.reported(2)} ${t.mismatch}`);
  expect(host.textContent).not.toContain(t.found(2));
  press(t.again);
  choose(host, 2, 3);
  press(t.start);
  expect(host.textContent).toContain(t.found(3));
  expect(host.textContent).not.toContain(t.mismatch);
});
