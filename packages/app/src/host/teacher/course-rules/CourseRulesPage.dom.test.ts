// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import CourseRulesPage from "./CourseRulesPage";
import type { CourseRulesPort, RulesRead, RulesSave } from "./client";
import { courseRulesMessages as t } from "./messages.hr";
import type { PassingRules } from "./model";

vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const COURSE = "00000000-0000-4000-8000-0000000000c1";
const rules: PassingRules = {
  elements: [{ name: "Kolokvij 1", points: 30, sharePercent: 30, threshold: { value: 15, unit: "points" }, week: 8, date: "2026-11-20" }],
  passThreshold: { value: 50, unit: "percent" }, signatureCondition: "Prisustvo", examCondition: null, partialValidity: null,
  gradeScale: [{ grade: "2", minPoints: 50 }, { grade: "3", minPoints: 60 }], enteredByRole: "holder", enteredAt: "2026-11-20T10:00:00.000Z",
};
let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

async function open(read: RulesRead, save: RulesSave = { kind: "saved", rules }) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const saveFn = vi.fn<CourseRulesPort["save"]>().mockResolvedValue(save);
  const port: CourseRulesPort = { read: async () => read, save: saveFn };
  await act(async () => root?.render(createElement(CourseRulesPage, { courseId: COURSE, port })));
  const field = (label: string) => [...host.querySelectorAll("label")].find((l) => l.textContent === label);
  const input = (label: string) => host.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("#" + field(label)!.htmlFor)!;
  const type = (label: string, value: string) => act(() => {
    const el = input(label);
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
  const click = (name: string) => act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!.click());
  return { host, saveFn, input, type, click };
}

describe("course rules form", () => {
  it("shows the rules of the course and saves them as entered", async () => {
    const page = await open({ kind: "ready", rules });
    expect(page.input(t.elements.name(1)).value).toBe("Kolokvij 1");
    expect(page.input(t.passing.threshold).value).toBe("50");
    expect(page.host.textContent).toContain("nositelj kolegija");
    await page.type(t.elements.name(1), "Kolokvij A");
    await page.click(t.save);
    expect(page.saveFn).toHaveBeenCalledTimes(1);
    expect(page.saveFn.mock.calls[0]![0]).toBe(COURSE);
    expect(page.saveFn.mock.calls[0]![1].elements[0]).toMatchObject({ name: "Kolokvij A", points: 30, thresholdUnit: "points" });
    expect(page.host.textContent).toContain(t.saved);
  });

  it("starts empty with no defaults and adds and removes elements and grades", async () => {
    const page = await open({ kind: "ready", rules: null });
    expect(page.host.textContent).toContain(t.noRules);
    // No element group before one is added (each element is a titled group inside the elements card).
    expect(page.host.textContent).not.toContain(t.elements.legend(1));
    await page.click(t.elements.add);
    await page.click(t.elements.add);
    expect(page.input(t.elements.name(2)).value).toBe("");
    expect(page.input(t.elements.points(1)).value).toBe("");
    expect((page.input(t.elements.unit(1)) as HTMLSelectElement).value).toBe("");
    await page.click(t.elements.remove(1));
    expect(page.host.textContent).not.toContain(t.elements.legend(2));
    await page.click(t.scale.add);
    expect((page.input(t.scale.grade(1)) as HTMLSelectElement).value).toBe("");
    await page.click(t.scale.remove(1));
    expect(page.host.textContent).toContain(t.scale.empty);
    await page.click(t.save);
    expect(page.saveFn.mock.calls[0]![1]).toEqual({
      elements: [{ name: null, points: null, sharePercent: null, threshold: null, thresholdUnit: null, week: null, date: null }],
      passThreshold: null, passThresholdUnit: null, signatureCondition: null, examCondition: null, partialValidity: null, gradeScale: [],
    });
  });

  it("refuses a broken input beside its field and sends nothing", async () => {
    const page = await open({ kind: "ready", rules });
    await page.type(t.elements.share(1), "130");
    await page.type(t.elements.points(1), "abc");
    await page.click(t.save);
    expect(page.saveFn).not.toHaveBeenCalled();
    const points = page.input(t.elements.points(1));
    expect(points.getAttribute("aria-invalid")).toBe("true");
    expect(page.host.querySelector("#" + points.getAttribute("aria-describedby"))?.textContent).toBe(t.errors.number);
    expect(page.host.textContent).toContain(t.errors.percentRange);
    expect(page.host.textContent).toContain(t.fixFirst);
  });

  it("says a 422 and a 403 of the save in words and keeps the input", async () => {
    const invalid = await open({ kind: "ready", rules }, { kind: "invalid" });
    await invalid.click(t.save);
    expect(invalid.host.textContent).toContain(t.request.invalid);
    expect(invalid.input(t.elements.name(1)).value).toBe("Kolokvij 1");
    const forbidden = await open({ kind: "ready", rules }, { kind: "forbidden" });
    await forbidden.click(t.save);
    expect(forbidden.host.textContent).toContain(t.request.forbidden);
  });

  it("shows no form to a teacher who is not on the course (403) or for a missing course (404)", async () => {
    const forbidden = await open({ kind: "forbidden" });
    expect(forbidden.host.querySelector("form")).toBeNull();
    expect(forbidden.host.querySelector("[role=alert]")?.textContent).toBe(t.request.forbidden);
    const missing = await open({ kind: "missing" });
    expect(missing.host.querySelector("form")).toBeNull();
    expect(missing.host.querySelector("[role=alert]")?.textContent).toBe(t.request.missing);
  });

  it("offers a new read when the rules cannot be loaded, and a sign-in link when the session ended", async () => {
    const down = await open({ kind: "unavailable" });
    expect(down.host.textContent).toContain(t.unavailable);
    const out = await open({ kind: "signedOut" });
    expect(out.host.querySelector("a")?.getAttribute("href")).toContain("returnTo=%2Faplikacija%2Fnastavnik%2Fmoji-kolegiji%2F" + COURSE + "%2Fkako-se-polaze");
  });

  it("says so when saving empty rules removed them", async () => {
    const page = await open({ kind: "ready", rules }, { kind: "saved", rules: null });
    await page.click(t.save);
    expect(page.host.textContent).toContain(t.savedEmpty);
    expect(page.host.textContent).toContain(t.noRules);
  });
});
