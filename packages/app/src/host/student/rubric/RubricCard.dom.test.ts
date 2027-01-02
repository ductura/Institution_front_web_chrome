// @vitest-environment jsdom
// WEB-V17-RUBRIC-STUDENT: the card mounted in jsdom with a test double for the client. Invented texts only.
import { besideRetry } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { rubricText as t } from "./messages.hr";

const signIn = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => api, goToSignIn: signIn }));
const { RubricCard } = await import("./RubricCard");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = "11111111-1111-4111-8111-111111111111";
const LEVELS = [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "Jasno." }, { label: "Odlično", descriptor: "Vrlo jasno." }];
const BODY = { version: 1, criteria: [{ id: "b", title: "Struktura", levels: LEVELS }, { id: "a", title: "Tema", levels: LEVELS }] };

let host: HTMLElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); api.mockReset(); signIn.mockReset(); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const mount = async () => { await act(async () => { root.render(h(RubricCard, { assignmentId: A, here: "/student/radni-prostor/x" })); }); };

describe("RubricCard", () => {
  it("lists the criteria in the contract's order with the three levels, and shows no mark, number or grade", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    await mount();
    const titles = [...host.querySelectorAll("[data-testid=rubric-criterion] > strong")].map((e) => e.textContent);
    expect(titles).toEqual(["Struktura", "Tema"]); // order of the answer, not sorted
    expect(host.querySelectorAll("[data-testid=rubric-criterion] li")).toHaveLength(6);
    // A level without a description shows its label alone, with no placeholder text.
    const bare = [...host.querySelectorAll("[data-testid=rubric-criterion] li")].filter((li) => li.querySelectorAll("span").length === 1);
    expect(bare.length).toBeGreaterThan(0);
    expect(host.textContent).not.toContain("Bez opisa");
    expect(host.querySelector("[data-testid=rubric-criteria]")?.textContent).not.toMatch(/bod|%|zbroj/i);
  });
  it("loading, unavailable (with a retry that reads again), empty and not found are different states", async () => {
    api.mockResolvedValueOnce({ ok: false, status: 503, code: "unavailable" });
    await mount();
    expect(host.querySelector("[data-testid=rubric-state] [role=alert]")?.textContent).toBe(besideRetry(t.unavailable));
    expect(host.querySelector("[data-testid=rubric-state] button")?.textContent).toBe(t.retry);
    api.mockResolvedValueOnce({ ok: true, status: 200, body: BODY });
    await act(async () => { (host.querySelector("button") as HTMLButtonElement).click(); });
    expect(host.querySelectorAll("[data-testid=rubric-criterion]")).toHaveLength(2);
    expect(api.mock.calls.filter(([id]) => id === "student.assignment-rubric.get")).toHaveLength(2);
    await act(async () => { root.unmount(); }); root = createRoot(host);
    api.mockResolvedValueOnce({ ok: true, status: 200, body: { version: 0, criteria: [] } });
    await mount();
    expect(host.querySelector("[data-testid=rubric-state]")?.textContent).toBe(t.empty);
    await act(async () => { root.unmount(); }); root = createRoot(host);
    api.mockResolvedValueOnce({ ok: false, status: 404, code: "not_found" });
    await mount();
    expect(host.querySelector("[data-testid=rubric-state]")?.textContent).toBe(t.gone);
  });
  it("a lost session goes to the sign-in, back to the work", async () => {
    api.mockResolvedValue({ ok: false, status: 401, code: "unauthorized" });
    await mount();
    expect(signIn).toHaveBeenCalledWith("/student/radni-prostor/x");
  });
  it("translates the built-in keys of version 0 and keeps the teacher's own criteria as sent", async () => {
    const keyed = ["assignmentRubric.levelLow", "assignmentRubric.levelMid", "assignmentRubric.levelHigh"].map((label) => ({ label, descriptor: "" }));
    api.mockResolvedValueOnce({ ok: true, status: 200, body: { version: 0, criteria: [{ id: "topic", title: "workingCriteria.topic", levels: keyed }] } });
    await mount();
    expect(host.textContent).not.toContain("workingCriteria.");
    expect(host.textContent).not.toContain("assignmentRubric.");
    expect(host.querySelector("[data-testid=rubric-criterion] > strong")?.textContent).toBe("Tema, cilj i istraživačko pitanje");
    expect(host.textContent).toContain("treba doraditi");
    expect(host.textContent).toContain("vrlo dobro");
    act(() => root.unmount());
    root = createRoot(host);
    api.mockResolvedValueOnce({ ok: true, status: 200, body: { version: 2, criteria: [{ id: "topic", title: "Moja tema", levels: LEVELS }] } });
    await mount();
    expect(host.querySelector("[data-testid=rubric-criterion] > strong")?.textContent).toBe("Moja tema");
    expect(host.textContent).toContain("Odlično");
  });
  const scaled = (scale: unknown[]) => api.mockImplementation(async (id: string) => ({ ok: true, status: 200, body: id === "student.assignment-rubric.get" ? BODY : { version: 1, scale } }));
  it("shows the teacher's weight and points as written, without a sum (OC-4)", async () => {
    scaled([{ id: "b", weight: 30, points: [0, 2.5, 5] }]);
    await mount();
    expect(host.querySelector("[data-testid=rubric-weight]")?.textContent).toBe(t.weight.replace("{n}", "30"));
    expect([...host.querySelectorAll("[data-testid=rubric-points]")].map((e) => e.textContent)).toEqual(["0", "2,5", "5"].map((n) => t.points.replace("{n}", n)));
    expect(host.textContent).toContain(t.leadScaled);
    expect(host.textContent).not.toMatch(/zbroj|ukupno|7,5/i);
  });
  it("says a rubric of words has no points, and claims nothing when the numbers were not read", async () => {
    scaled([]);
    await mount();
    expect(host.textContent).toContain(t.wordsOnly);
    await act(async () => { root.unmount(); }); root = createRoot(host);
    api.mockImplementation(async (id: string) => id === "student.assignment-rubric.get" ? { ok: true, status: 200, body: BODY } : { ok: false, status: 503, code: "unavailable" });
    await mount();
    expect(host.textContent).not.toContain(t.wordsOnly);
    expect(host.textContent).not.toContain(t.lead);
    expect(host.textContent).toContain(t.leadUnread);
    expect(host.textContent).toContain(t.scaleUnread);
    expect(host.querySelectorAll("[data-testid=rubric-criterion]")).toHaveLength(2);
  });
});
