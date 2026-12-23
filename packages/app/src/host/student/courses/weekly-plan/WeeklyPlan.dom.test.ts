// @vitest-environment jsdom
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WeeklyPlan as Plan } from "./model";
import type { PlanPort } from "./port";
import { weeklyPlanText as t } from "./messages.hr";
import { WeeklyPlan } from "./WeeklyPlan";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Every id, title and date below is invented.
const C = "00000000-0000-4000-8000-0000000000c1";
const M = "00000000-0000-4000-8000-0000000000d1";
const A = "00000000-0000-4000-8000-0000000000a1";
const material = { materialId: M, kind: "presentation" as const, title: "Predavanje 1", fileName: "p1.pdf", mediaType: "application/pdf", byteSize: 2048, url: null, addedAt: "2026-12-01T10:00:00.000Z" };
const PLAN: Plan = { courseId: C, weeks: [
  { weekNumber: 2, title: "Metode", startsOn: "2027-03-01", note: null, materials: [], assignments: [{ assignmentId: A, title: "Esej 1", dueAt: "2027-03-08T22:59:00.000Z" }] },
  { weekNumber: 1, title: "Uvod", startsOn: "2027-02-22", note: "Dođite pripremljeni.", materials: [material], assignments: [] },
] };

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });

const port = (over: Partial<PlanPort> = {}): PlanPort => ({
  read: vi.fn(async () => ({ kind: "ready", plan: PLAN }) as const),
  saveWeek: vi.fn(async () => ({ kind: "unconfirmed" }) as const),
  addMaterial: vi.fn(async () => ({ kind: "unconfirmed" }) as const),
  removeMaterial: vi.fn(async () => ({ kind: "unconfirmed" }) as const),
  ...over,
});
const mount = async (p: PlanPort, role: "student" | "teacher") => {
  await act(async () => root.render(createElement(WeeklyPlan, { courseId: C, role, port: p, assignments: [{ id: A, title: "Esej 1" }] })));
};
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const click = async (name: string) => { await act(async () => button(name)!.click()); };
const type = async (el: Element, value: string) => {
  await act(async () => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const field = (label: string) => document.getElementById([...document.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.htmlFor)!;

describe("student", () => {
  it("shows the weeks in order with their materials and tasks, and no editing control", async () => {
    const p = port();
    await mount(p, "student");
    expect(p.read).toHaveBeenCalledWith("student", C);
    expect([...document.querySelectorAll("[data-testid=tjedan]")].map((e) => e.getAttribute("data-week"))).toEqual(["1", "2"]);
    expect(document.body.textContent).toContain("1. tjedan: Uvod");
    expect(document.body.textContent).toContain("Dođite pripremljeni.");
    expect(document.body.textContent).toContain("Esej 1");
    expect(document.querySelector(`a[href="/api/v1/courses/${C}/weekly-plan/materials/${M}"]`)).not.toBeNull();
    expect(document.querySelector("button[aria-label^=\"Uredi\"]")).toBeNull();
    expect(button(t.addWeek)).toBeUndefined();
    expect(document.querySelector("button[aria-label^=\"Ukloni\"]")).toBeNull();
  });
  it("says an empty plan is empty, and a failed read is not an empty plan", async () => {
    await mount(port({ read: vi.fn(async () => ({ kind: "ready", plan: { courseId: C, weeks: [] as Plan["weeks"] } }) as const) }), "student");
    expect(document.body.textContent).toContain(t.empty);
    const read = vi.fn().mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce({ kind: "ready", plan: PLAN });
    await mount(port({ read }), "student");
    expect(document.body.textContent).toContain(t.unavailable);
    expect(document.body.textContent).not.toContain(t.empty);
    await click(t.retry);
    expect(document.querySelectorAll("[data-testid=tjedan]")).toHaveLength(2);
  });
  it("tells a student who may not read it, and one who is signed out", async () => {
    await mount(port({ read: vi.fn(async () => ({ kind: "forbidden" }) as const) }), "student");
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.forbidden);
    await mount(port({ read: vi.fn(async () => ({ kind: "signedOut" }) as const) }), "student");
    expect(button(t.signIn)).toBeDefined();
  });
  it("has no axe violation", async () => {
    await mount(port(), "student");
    const r = await axe.run(host, { rules: { "color-contrast": { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});

describe("teacher", () => {
  it("saves an edited week and says so only after the server's answer", async () => {
    const saved: Plan = { ...PLAN, weeks: PLAN.weeks.map((w) => (w.weekNumber === 1 ? { ...w, title: "Novi uvod" } : w)) };
    const saveWeek = vi.fn(async () => ({ kind: "saved", plan: saved }) as const);
    await mount(port({ saveWeek }), "teacher");
    await click(t.editNamed.replace("{week}", "1. tjedan: Uvod"));
    await type(field(t.weekTitle), "Novi uvod");
    await click(t.save);
    expect(saveWeek).toHaveBeenCalledWith(C, 1, { title: "Novi uvod", startsOn: "2027-02-22", note: "Dođite pripremljeni.", assignmentIds: [] });
    expect(document.querySelector("[data-testid=tjedni-plan-poruka]")?.textContent).toBe(t.saved);
    expect(document.body.textContent).toContain("1. tjedan: Novi uvod");
  });
  it("does not say saved when the answer is lost, and offers to read again", async () => {
    await mount(port(), "teacher");
    await click(t.editNamed.replace("{week}", "2. tjedan: Metode"));
    await click(t.save);
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.unconfirmed);
    expect(button(t.reload)).toBeDefined();
    expect(document.body.textContent).not.toContain(t.saved);
  });
  it("adds a week with a bad number without calling the server", async () => {
    const p = port();
    await mount(p, "teacher");
    await click(t.addWeek);
    await type(field(t.weekNumber), "61");
    await click(t.save);
    expect(p.saveWeek).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(t.problem.weekNumber);
  });
  it("refuses a week number that already exists", async () => {
    const p = port();
    await mount(p, "teacher");
    await click(t.addWeek);
    await type(field(t.weekNumber), "1");
    await click(t.save);
    expect(p.saveWeek).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(t.problem.weekTaken);
  });
  it("removes a material and shows the plan the server returned", async () => {
    const removeMaterial = vi.fn(async () => ({ kind: "saved", plan: { ...PLAN, weeks: PLAN.weeks.map((w) => ({ ...w, materials: [] })) } }) as const);
    await mount(port({ removeMaterial }), "teacher");
    await click(t.removeNamed.replace("{title}", "Predavanje 1"));
    expect(removeMaterial).toHaveBeenCalledWith(C, M);
    expect(document.body.textContent).not.toContain("Predavanje 1");
    expect(document.querySelector("[data-testid=tjedni-plan-poruka]")?.textContent).toBe(t.removed);
  });
  it("keeps the material when the removal fails", async () => {
    await mount(port({ removeMaterial: vi.fn(async () => ({ kind: "forbidden" }) as const) }), "teacher");
    await click(t.removeNamed.replace("{title}", "Predavanje 1"));
    expect(document.body.textContent).toContain("Predavanje 1");
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.forbidden);
  });
  it("adds a link material to a week and refuses an http link without a call", async () => {
    const added: Plan = { ...PLAN, weeks: PLAN.weeks.map((w) => (w.weekNumber === 2 ? { ...w, materials: [{ ...material, kind: "literature" as const, title: "Članak", fileName: null, mediaType: null, byteSize: null, url: "https://primjer.hr/c" }] } : w)) };
    const addMaterial = vi.fn(async () => ({ kind: "saved", plan: added }) as const);
    await mount(port({ addMaterial }), "teacher");
    await click(t.editNamed.replace("{week}", "2. tjedan: Metode"));
    await type(field(t.materialTitle), "Članak");
    await type(field(t.materialUrl), "http://primjer.hr/c");
    await click(t.upload);
    expect(addMaterial).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(t.problem.materialUrl);
    await type(field(t.materialUrl), "https://primjer.hr/c");
    await click(t.upload);
    expect(addMaterial).toHaveBeenCalledWith(C, 2, { kind: "presentation", title: "Članak", fileName: null, fileBase64: null, url: "https://primjer.hr/c" });
    expect(document.body.textContent).toContain("Članak");
  });
  it("says the outcome is not known and offers a reload when the answer about a material is lost", async () => {
    await mount(port(), "teacher");
    await click(t.editNamed.replace("{week}", "2. tjedan: Metode"));
    await type(field(t.materialTitle), "Članak");
    await type(field(t.materialUrl), "https://primjer.hr/c");
    await click(t.upload);
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.materialUnconfirmed);
    expect(button(t.reload)).toBeDefined();
  });
  it("says a removal without an answer is not confirmed, and offers to load the plan again", async () => {
    await mount(port(), "teacher");
    await click(t.removeNamed.replace("{title}", "Predavanje 1"));
    expect(document.querySelector("[data-testid=tjedni-plan-poruka]")?.textContent).toBe(t.removeUnconfirmed);
    expect([...document.querySelectorAll("button")].map((b) => b.textContent)).toContain(t.reload);
  });
  it("has no axe violation while editing", async () => {
    await mount(port(), "teacher");
    await click(t.editNamed.replace("{week}", "1. tjedan: Uvod"));
    const r = await axe.run(host, { rules: { "color-contrast": { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
