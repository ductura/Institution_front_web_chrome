// @vitest-environment jsdom
// PODUDARNOST: "Provjera podudarnosti" as a person meets it, over a stand-in port. Invented text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SimilarityRead, SimilarityState } from "../../../../../../src/client/work-similarity";
import { REPORT } from "./fixture";
import { similarityMessages as t } from "./messages.hr";
import SimilarityCheck from "./SimilarityCheck";
import SimilarityLink from "./SimilarityLink";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ready = (value: SimilarityState): SimilarityRead => ({ kind: "ready", value });
const DRAFT = { revision: 2, submitted: false } as const;
const DONE = ready({ state: "done", ...DRAFT, report: REPORT });
let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

async function show(reads: SimilarityRead[], role: "student" | "teacher" = "student", start = vi.fn(async () => "started" as const)) {
  const read = vi.fn(async () => (reads.length > 1 ? reads.shift()! : reads[0]!));
  await act(async () => { root.render(h(SimilarityCheck, { port: { read, start }, documentId: "rad-1", role })); });
  return { read, start };
}
const button = (label: string) => [...host.querySelectorAll("button")].find((one) => one.textContent?.startsWith(label) || one.getAttribute("aria-label") === label)!;
const click = (one: Element) => act(async () => { one.dispatchEvent(new MouseEvent("click", { bubbles: true })); });

describe("the state of the check", () => {
  it("says it plainly when there is no check and when the work is not submitted", async () => {
    await show([ready({ state: "off" })]);
    expect(host.textContent).toContain(t.off);
    act(() => root.unmount());
    root = createRoot(host);
    await show([ready({ state: "not_submitted" })], "teacher");
    expect(host.textContent).toContain(t.notSubmitted);
    expect(host.querySelector("button")).toBeNull();
  });
  it("starts, waits and shows the report by itself", async () => {
    vi.useFakeTimers();
    const { read, start } = await show([ready({ state: "none", ...DRAFT }), ready({ state: "running", ...DRAFT }), { kind: "unavailable" }, DONE]);
    expect(host.querySelector("[data-only-you]")).not.toBeNull();
    await click(button(t.start));
    expect(start).toHaveBeenCalledWith("rad-1");
    expect(host.textContent).toContain(t.running);
    await act(async () => { await vi.advanceTimersByTimeAsync(3_100); });
    expect(host.textContent).toContain(t.running);
    await act(async () => { await vi.advanceTimersByTimeAsync(6_100); });
    expect(host.querySelector("[data-similarity-report]")).not.toBeNull();
    expect(read).toHaveBeenCalledTimes(4);
  });
  it("keeps the button after a refusal and says to wait", async () => {
    await show([ready({ state: "outdated", ...DRAFT })], "student", vi.fn(async () => "wait") as never);
    await click(button(t.startAgain));
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.wait);
    expect(button(t.startAgain).disabled).toBe(false);
  });
});

describe("the report", () => {
  const chosen = () => host.querySelector("[data-similarity-chosen]")!;
  it("shows the share, both passages and the way to the marked copy", async () => {
    await show([DONE]);
    expect(host.textContent).toContain("37,5 %");
    expect([...chosen().querySelectorAll("dd")].map((one) => [...one.querySelectorAll("mark")].map((m) => m.textContent))).toEqual([
      ["Građani rjeđe ", "autobus jer kasni"], ["Građani rjeđe ", "autobus jer kasni"]]);
    const copy = chosen().querySelector("a")!;
    expect(copy.getAttribute("href")).toBe(`/api/v1/works/rad-1/similarity/sources/${"a".repeat(16)}?part=page#ductura-n0`);
    expect(copy.rel).toBe("noopener");
  });
  it("steps through the places and never links a source address that is not http", async () => {
    await show([DONE]);
    await click(button(t.next));
    expect(chosen().textContent).toContain("Gradska mobilnost");
    expect(chosen().textContent).toContain(t.noPassage);
    expect(chosen().querySelector("a")).toBeNull();
    await click(host.querySelector("#mjesto-1")!);
    expect(chosen().textContent).toContain("Zašto građani čekaju autobus");
  });
  it("a filter changes what is marked, not the share, and can be undone", async () => {
    await show([DONE]);
    await click(button(t.categories["correctly-cited"].name));
    expect(host.querySelectorAll("[id^=mjesto-]")).toHaveLength(1);
    expect(host.textContent).toContain("37,5 %");
    const length = host.querySelector("select")!;
    await act(async () => { length.value = "30"; length.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(chosen().textContent).toContain(t.nothingShown);
    await click(button(t.showAll));
    expect(host.querySelectorAll("[id^=mjesto-]")).toHaveLength(2);
  });
  it("says so when nothing was found", async () => {
    await show([ready({ state: "done", ...DRAFT, report: { ...REPORT, percent: 0, matchedWords: 0, matches: [], sources: [] } })], "teacher");
    expect(host.textContent).toContain(t.empty);
    expect(host.querySelector("[data-only-you]")).toBeNull();
  });
});

it("the link stands only where the check exists", async () => {
  for (const [value, shows] of [[{ state: "off" }, false], [{ state: "not_submitted" }, false], [{ state: "none", ...DRAFT }, true]] as const) {
    const port = { read: async () => ready(value), start: vi.fn() };
    await act(async () => { root.render(h(SimilarityLink, { documentId: "rad-1", port, children: "ulaz" })); });
    expect(host.textContent).toBe(shows ? "ulaz" : "");
  }
});
