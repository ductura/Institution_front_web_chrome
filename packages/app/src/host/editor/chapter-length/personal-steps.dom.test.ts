// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { installFakePlanServer, settlePlans } from "../../student/home/plan-fake.test-support";
import { PersonalSteps } from "./PersonalSteps";
import { deadlineLine, nextDated, stepStanding } from "./personal-steps";

// STU-PLANER: invented data only.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ID = "33333333-3333-4333-8333-333333333333";
const NOW = Date.parse("2099-05-10T10:00:00Z");
const DUE = "2099-05-20T21:59:00Z";

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(PersonalSteps, { assignmentId: ID, dueAt: DUE, now: NOW })); await settlePlans(); });
  return host;
}
function type(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
const button = (el: Element, name: string) => [...el.querySelectorAll("button")].find((b) => b.textContent === name)!;

describe("mini deadlines", () => {
  it("stands each against today and the work's deadline by Zagreb day", () => {
    const step = (day?: string, done = false) => ({ id: "s1", text: "Uvod", done, ...(day ? { day } : {}) });
    expect(stepStanding(step("2099-05-09"), DUE, NOW)).toBe("mini rok je prošao");
    expect(stepStanding(step("2099-05-10"), DUE, NOW)).toBe("mini rok je danas");
    expect(stepStanding(step("2099-05-11"), DUE, NOW)).toBe("mini rok za 1 dan");
    expect(stepStanding(step("2099-05-21"), DUE, NOW)).toBe("mini rok za 11 dana, mini rok je nakon roka predaje");
    expect(stepStanding(step("2099-05-09", true), DUE, NOW)).toBe("dovršeno");
    expect(stepStanding(step(), DUE, NOW)).toBe("bez mini roka");
    expect(deadlineLine(null, NOW)).toBe("Rok predaje nije dostupan.");
    expect(deadlineLine("nije datum", NOW)).toBe("Rok predaje nije dostupan.");
  });
  it("names the nearest open mini deadline from today on, never a passed or finished one", () => {
    const steps = [
      { id: "a", text: "prošao", done: false, day: "2099-05-01" }, { id: "b", text: "gotov", done: true, day: "2099-05-11" },
      { id: "c", text: "kasniji", done: false, day: "2099-05-15" }, { id: "d", text: "bliži", done: false, day: "2099-05-12" },
    ];
    expect(nextDated(steps, NOW)?.id).toBe("d");
    expect(nextDated(steps.slice(0, 2), NOW)).toBeNull();
  });
});

describe("Moj plan do roka", () => {
  it("shows the server's steps with their own mini deadlines and the work's deadline", async () => {
    const server = installFakePlanServer();
    server.seed(ID, [{ id: "s1", text: "Skupiti izvore", done: false, day: "2099-05-12" }]);
    const el = await mount();
    expect(el.textContent).toContain("Rok predaje: 20. svibnja 2099., za 10 dana.");
    expect(el.textContent).toContain("Najbliži mini rok: 12. svibnja 2099., Skupiti izvore");
    expect(el.textContent).toContain("mini rok za 2 dana");
  });
  it("adds a step with its mini deadline in one write", async () => {
    const server = installFakePlanServer();
    const el = await mount();
    const text = el.querySelector<HTMLInputElement>("form input:not([type])")!;
    const date = el.querySelector<HTMLInputElement>("form input[type=date]")!;
    await act(async () => { type(text, "Napisati uvod"); type(date, "2099-05-14"); });
    await act(async () => { button(el, "Dodaj korak").click(); await settlePlans(); });
    expect(server.steps(ID)).toEqual([{ id: "s1", text: "Napisati uvod", done: false, day: "2099-05-14" }]);
    expect(server.version(ID)).toBe(1);
  });
  it("does not show an unread plan as empty, and reads it on retry", async () => {
    const server = installFakePlanServer();
    server.seed(ID, [{ id: "s1", text: "Skupiti izvore", done: false }]);
    server.fail("get", 503);
    const el = await mount();
    expect(el.textContent).toContain("Plan trenutačno nije dostupan.");
    expect(el.textContent).not.toContain("Još nema koraka.");
    expect(el.querySelector("form")).toBeNull();
    await act(async () => { button(el, "Pokušaj ponovno").click(); await settlePlans(); });
    expect(el.textContent).toContain("Skupiti izvore");
  });
});
