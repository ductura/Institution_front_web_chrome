// @vitest-environment jsdom
// PODUDARNOST: "Provjera podudarnosti" as a person meets it, over a stand-in port. Invented text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SimilarityRead, SimilarityState } from "../../../../../../src/client/work-similarity";
import { A, EXCLUSION, REPORT } from "./fixture";
import type { SimilarityPort } from "./port";
import { similarityMessages as t } from "./messages.hr";
import SimilarityCheck from "./SimilarityCheck";
import SimilarityLink from "./SimilarityLink";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ready = (value: SimilarityState): SimilarityRead => ({ kind: "ready", value });
const DRAFT = { revision: 2, submitted: false, settings: null } as const;
const SHARE = { percent: REPORT.percent, matchedWords: REPORT.matchedWords };
const DONE = ready({ state: "done", ...DRAFT, report: REPORT, exclusions: [], share: SHARE });
const LESS = { percent: 0, matchedWords: 0 };
const WITHOUT = ready({ state: "done", revision: 2, submitted: true, settings: null, report: REPORT, exclusions: [EXCLUSION], share: LESS });
let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); });

async function show(reads: SimilarityRead[], role: "student" | "teacher" = "student", start = vi.fn(async () => "started" as const), writes: Partial<SimilarityPort> = {}) {
  const read = vi.fn(async () => (reads.length > 1 ? reads.shift()! : reads[0]!));
  await act(async () => { root.render(h(SimilarityCheck, { port: { read, start, exclude: vi.fn(), restore: vi.fn(), ...writes }, documentId: "rad-1", role })); });
  return { read, start };
}
const button = (label: string) => [...host.querySelectorAll("button")].find((one) => one.textContent?.startsWith(label) || one.getAttribute("aria-label") === label)!;
const click = (one: Element) => act(async () => { one.dispatchEvent(new MouseEvent("click", { bubbles: true })); });

describe("the cited works", () => {
  const section = () => host.querySelector("[data-similarity-references]");
  it("lists those found in Hrčak and Dabar, and only counts the others", async () => {
    await show([DONE]);
    expect(section()!.textContent).toContain(t.referencesFound(2, 3));
    expect(section()!.textContent).toContain(t.referencesNote);
    expect([...section()!.querySelectorAll("a")].map((one) => [one.getAttribute("href"), one.rel])).toEqual([
      ["https://hrcak.example.invalid/mobilnost", "noopener noreferrer"], ["https://dabar.example.invalid/navike", "noopener noreferrer"]]);
    expect([...section()!.querySelectorAll("[data-other-year]")].map((one) => one.textContent)).toEqual([t.otherYear(2015)]);
  });
  it("completes the foreign works by itself, and marks a retracted one with the notice", async () => {
    vi.useFakeTimers();
    const [first] = REPORT.references!.found;
    const retraction = { kind: "retracted" as const, date: "2020-02-06", url: "https://doi.example.invalid/obavijest" };
    const running = { ...REPORT, references: { entries: 3, foreign: "running" as const, found: [] } };
    const done = { ...REPORT, references: { entries: 3, foreign: "partial" as const, found: [{ ...first!, retraction }] } };
    await show([running, done].map((report) => ready({ state: "done", ...DRAFT, report, exclusions: [], share: SHARE })));
    expect(section()!.textContent).toContain(t.referencesRunning);
    await act(async () => { await vi.advanceTimersByTimeAsync(3_100); });
    expect(section()!.textContent).toContain(t.referencesPartial);
    expect(section()!.textContent).toContain(t.referencesForeign);
    expect(section()!.querySelector("[data-retraction=retracted]")!.textContent).toContain("Rad je povučen, 06. 02. 2020.");
    expect(section()!.querySelector("[data-retraction] a")!.getAttribute("href")).toBe(retraction.url);
  });
  it("stands without any match, and is not there when nothing was compared", async () => {
    await show([ready({ state: "done", ...DRAFT, report: { ...REPORT, matches: [], sources: [] }, exclusions: [], share: LESS })]);
    expect(section()).not.toBeNull();
    for (const references of [null, { entries: 0, foreign: "off" as const, found: [] }]) {
      act(() => root.unmount());
      root = createRoot(host);
      await show([ready({ state: "done", ...DRAFT, report: { ...REPORT, references }, exclusions: [], share: SHARE })]);
      expect(section()).toBeNull();
    }
  });
});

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
  it("says a first result is not the last one, and completes it by itself", async () => {
    vi.useFakeTimers();
    const first = { ...REPORT, matches: [], sources: [], internet: { running: true, passages: 9, notSearched: 9, pages: 0, wholeWeb: false } };
    const { read } = await show([ready({ state: "done", ...DRAFT, report: first, exclusions: [], share: LESS }), { kind: "unavailable" }, DONE]);
    expect(host.querySelector("[data-similarity-first]")?.textContent).toBe(t.firstResult);
    expect(host.textContent).toContain(t.emptySoFar);
    expect(host.textContent).not.toContain(t.empty);
    await act(async () => { await vi.advanceTimersByTimeAsync(9_200); });
    expect(host.querySelector("[data-similarity-first]")).toBeNull();
    expect(host.textContent).toContain("37,5 %");
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(read).toHaveBeenCalledTimes(3);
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
      ["Građani rjeđe ", "gradski autobus jer kasni"], ["Građani rjeđe ", "gradski autobus jer kasni"]]);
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
    const length = host.querySelector("[data-setting=minWords]") as HTMLSelectElement;
    await act(async () => { length.value = "30"; length.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(chosen().textContent).toContain(t.nothingShown);
    await click(button(t.showAll));
    expect(host.querySelectorAll("[id^=mjesto-]")).toHaveLength(2);
  });
  it("says so when nothing was found", async () => {
    await show([ready({ state: "done", ...DRAFT, report: { ...REPORT, percent: 0, matchedWords: 0, matches: [], sources: [] }, exclusions: [], share: LESS })], "teacher");
    expect(host.textContent).toContain(t.empty);
    expect(host.querySelector("[data-only-you]")).toBeNull();
  });
});

describe("the settings the teacher gave the assignment", () => {
  const SET = { categories: ["uncited" as const, "cited-without-quotes" as const, "own-earlier" as const], minWords: 15 as const, minSource: 0 as const, without: null, setAt: "2026-11-01T09:00:00.000Z" };
  const said = () => host.querySelector("[data-similarity-assignment]")?.textContent;
  it("stand before the first check", async () => {
    await show([ready({ state: "none", ...DRAFT, settings: SET })]);
    expect(said()).toContain(t.settings.assignment);
    expect(said()).toContain("Najmanje 15 riječi u nizu.");
  });
  it("count the share, and a choice of the reader is said beside theirs", async () => {
    await show([ready({ state: "done", ...DRAFT, settings: SET, report: REPORT, exclusions: [], share: SHARE })]);
    const share = () => host.querySelector("[data-similarity-share]")!.textContent;
    expect(share()).toBe("0 %");
    expect(host.querySelector("[data-similarity-changed]")).toBeNull();
    await click(button("Zadano"));
    expect(share()).toBe("37,5 %");
    expect(host.querySelector("[data-similarity-changed]")!.textContent).toContain(t.settings.usualAssignment("0 %"));
    await click(button(t.settings.resetAssignment));
    expect(share()).toBe("0 %");
    expect(said()).toContain("Najmanje 15 riječi u nizu.");
  });
});

describe("leaving a source out of the share", () => {
  const type = (box: HTMLTextAreaElement | HTMLSelectElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")!.set!.call(box, value);
    box.dispatchEvent(new Event(box instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
  const form = () => host.querySelector("[data-similarity-chosen] [role=group]")!;

  it("asks the teacher for a reason, sends it once and shows the new share with the first one", async () => {
    const exclude = vi.fn(async () => "ok" as const);
    await show([DONE, WITHOUT], "teacher", undefined, { exclude });
    await click(button(t.exclude));
    await click(button(t.excludeConfirm));
    expect(form().querySelector("[role=alert]")).not.toBeNull();
    expect(exclude).not.toHaveBeenCalled();
    await type(form().querySelector("select")!, "assignment_template");
    await click(button(t.excludeConfirm));
    expect(exclude).not.toHaveBeenCalled();
    await type(form().querySelector("textarea")!, " Rečenica je iz zadatka. ");
    await click(button(t.excludeConfirm));
    expect(exclude).toHaveBeenCalledExactlyOnceWith("rad-1", A, "assignment_template", "Rečenica je iz zadatka.");
    const notice = host.querySelector("[data-similarity-notice]")!;
    expect(notice.textContent).toBe(t.excludedDone(0));
    expect(document.activeElement).toBe(notice);
    expect(host.querySelector("[data-similarity-before]")?.textContent).toBe(t.before(37.5, 1));
    expect(host.querySelector("[data-similarity-excluded]")?.textContent).toContain("Rečenica je iz zadatka.");
    // Its places are no longer marked until the source is chosen.
    expect(host.querySelectorAll("[id^=mjesto-]")).toHaveLength(1);
    await click(button("Zašto građani čekaju autobus"));
    expect(host.querySelector("[data-similarity-chosen]")?.textContent).toContain(t.isExcluded);
  });
  it("keeps what was written when the server refuses", async () => {
    await show([DONE], "teacher", undefined, { exclude: async () => "unavailable" });
    await click(button(t.exclude));
    await type(form().querySelector("select")!, "other");
    await type(form().querySelector("textarea")!, "Razlog.");
    await click(button(t.excludeConfirm));
    expect(form().querySelector("[role=alert]")).not.toBeNull();
    expect(form().querySelector("textarea")!.value).toBe("Razlog.");
  });
  it("takes a source back with a reason and keeps the record of it", async () => {
    const { excludedBy: restoredBy, excludedAt: restoredAt } = EXCLUSION;
    const back = ready({ state: "done", revision: 2, submitted: true, settings: null, report: REPORT, share: SHARE,
      exclusions: [{ ...EXCLUSION, restoration: { text: "Ipak nije iz zadatka.", restoredBy, restoredAt } }] });
    const restore = vi.fn(async () => "ok" as const);
    await show([WITHOUT, back], "teacher", undefined, { restore });
    await click(button(t.restore));
    await type(host.querySelector("[data-similarity-excluded] textarea")!, "Ipak nije iz zadatka.");
    await click(button(t.restoreConfirm));
    expect(restore).toHaveBeenCalledExactlyOnceWith("rad-1", EXCLUSION.exclusionId, "Ipak nije iz zadatka.");
    expect(host.querySelector("[data-similarity-notice]")?.textContent).toBe(t.restoredDone(37.5));
    expect(host.querySelector("[data-similarity-excluded] details")?.textContent).toContain("Ipak nije iz zadatka.");
    expect(host.querySelector("[data-similarity-before]")).toBeNull();
  });
  it("shows the student the same record without the means to change it", async () => {
    await show([WITHOUT]);
    expect(host.querySelector("[data-similarity-excluded]")?.textContent).toContain("Vesna Lukić");
    expect(button(t.exclude)).toBeUndefined();
    expect(button(t.restore)).toBeUndefined();
  });
});

it("the link stands only where the check exists", async () => {
  for (const [value, shows] of [[{ state: "off" }, false], [{ state: "not_submitted" }, false], [{ state: "none", ...DRAFT }, true]] as const) {
    const port = { read: async () => ready(value), start: vi.fn(), exclude: vi.fn(), restore: vi.fn() };
    await act(async () => { root.render(h(SimilarityLink, { documentId: "rad-1", port, children: "ulaz" })); });
    expect(host.textContent).toBe(shows ? "ulaz" : "");
  }
});

describe("the settings of the report", () => {
  const share = () => host.querySelector("[data-similarity-share]")!.textContent;
  const box = (name: string) => host.querySelector<HTMLInputElement>(`[data-setting="${name}"]`)!;

  it("counts again when a kind is added, says what changed and goes back to the server's number", async () => {
    await show([DONE], "teacher");
    expect(share()).toBe("37,5 %");
    expect(box("correctly-cited").checked).toBe(false);
    expect(box("correctly-cited").closest("label")!.textContent).toContain(t.settings.with(t.share(62.5)));
    box("correctly-cited").focus();
    await click(box("correctly-cited"));
    expect(share()).toBe("62,5 %");
    expect(document.activeElement).toBe(box("correctly-cited"));
    const changed = host.querySelector("[data-similarity-changed]")!;
    expect(changed.textContent).toContain(t.settings.usual(t.share(37.5)));
    expect(changed.textContent).toContain(t.settings.added("citat s navodom"));
    expect(box("correctly-cited").closest("label")!.textContent).toContain(t.settings.without(t.share(37.5)));
    await click(button(t.settings.reset));
    expect(share()).toBe("37,5 %");
    expect(host.querySelector("[data-similarity-changed]")).toBeNull();
    expect(document.activeElement?.tagName).toBe("SUMMARY");
  });
  it("leaves an excluded source out under every setting", async () => {
    await show([WITHOUT]);
    expect(share()).toBe("0 %");
    await click(box("correctly-cited"));
    expect(share()).toBe("25 %");
  });
  it("offers nothing while the internet is still searched", async () => {
    const report = { ...REPORT, internet: { ...REPORT.internet!, running: true } };
    await show([ready({ state: "done", ...DRAFT, report, exclusions: [], share: SHARE })]);
    expect(host.querySelector("[data-similarity-settings]")).toBeNull();
  });
});

describe("the explanation of a place", () => {
  const chosen = () => host.querySelector("[data-similarity-chosen]")!;

  it("says why it is marked, pairs the replaced words and takes over the record of the source", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await show([DONE]);
    const why = chosen().querySelector("[data-similarity-why]")!.textContent;
    expect(why).toContain(t.explain.words(6, 7, true));
    expect(why).toContain(t.categories.uncited.about);
    expect(why).toContain("koriste");
    expect(why).toContain("biraju");
    expect(chosen().textContent).toContain(t.explain.fixes.uncited);
    await click(button(t.explain.take));
    expect(writeText).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("Zašto građani čekaju autobus. https://vijesti.example.invalid/a"));
    expect(chosen().textContent).toContain(t.explain.taken);
    await click(button(t.next));
    expect(chosen().textContent).not.toContain(t.explain.fix);
  });
  it("puts the places to look at first above the work, only when there is more than one", async () => {
    await show([DONE]);
    expect(host.querySelector("[data-similarity-first-places]")).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    const [cited, uncited] = REPORT.matches;
    const report = { ...REPORT, matches: [{ ...cited!, category: "cited-without-quotes" as const }, uncited!] };
    await show([ready({ state: "done", ...DRAFT, report, exclusions: [], share: SHARE })]);
    const list = [...host.querySelectorAll("[data-similarity-first-places] button")];
    expect(list.map((one) => one.querySelector("small")!.textContent)).toEqual([
      `${t.categories.uncited.name}, ${t.words(6)}`, `${t.categories["cited-without-quotes"].name}, ${t.words(4)}`]);
    await click(list[1]!);
    expect(chosen().textContent).toContain("Gradska mobilnost");
  });
});
