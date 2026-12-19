// @vitest-environment jsdom
// VIZ-UPIS-MJESTO-3: the courses search. A hit lists the course and jumps to it; no hit says so and offers the one
// existing enrol flow (/upis). Invented data only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
import { CourseSearch } from "./CourseSearch";
import { coursesText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const COURSES = [{ id: "c1", name: "Fonetika i fonologija" }, { id: "c2", name: "Sintaksa hrvatskoga" }];

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; push.mockReset(); });

async function mount(courses: { id: string; name: string; academicYear?: string }[] = COURSES) {
  const host = document.createElement("main");
  host.setAttribute("lang", "hr");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h("div", null, h(CourseSearch, { base: "/aplikacija", courses }), h("h2", { id: "kolegij-c2" }, "Sintaksa hrvatskoga"))); });
  return host;
}
const input = (host: HTMLElement) => host.querySelector<HTMLInputElement>("input")!;
async function type(host: HTMLElement, text: string) {
  await act(async () => {
    const el = input(host);
    el.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("CourseSearch", () => {
  it("offers no panel before anything is typed", async () => {
    const host = await mount();
    await act(async () => input(host).focus());
    expect(host.querySelector('[role="listbox"], [role="group"]')).toBeNull();
  });

  it("with no hit names the query and opens /upis through the quiet action", async () => {
    const host = await mount();
    await type(host, "Fonet");
    expect(host.querySelector('[role="option"]')?.textContent).toBe("Fonetika i fonologija");
    await type(host, "Pragmatika");
    expect(host.textContent).toContain(t.searchNone.replace("{q}", "Pragmatika"));
    const action = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === t.searchEnrol)!;
    expect(action).toBeTruthy();
    await act(async () => action.click());
    expect(push).toHaveBeenCalledWith("/student/upis-u-kolegij");
  });

  it("choosing a hit moves the focus to that course", async () => {
    const host = await mount();
    const target = document.getElementById("kolegij-c2")!;
    target.scrollIntoView = vi.fn();
    await type(host, "sintak");
    await act(async () => host.querySelector<HTMLElement>('[role="option"]')!.click());
    expect(document.activeElement).toBe(target);
  });

  it("distinguishes namesakes by year and lets Enter jump to a unique match", async () => {
    const host = await mount([
      { id: "c1", name: "Sintaksa hrvatskoga", academicYear: "2024/2025" },
      { id: "c2", name: "Sintaksa hrvatskoga", academicYear: "2025/2026" },
    ]);
    const target = document.getElementById("kolegij-c2")!;
    target.scrollIntoView = vi.fn();
    await type(host, "sintak");
    expect(Array.from(host.querySelectorAll('[role="option"]'), el => el.textContent)).toEqual([expect.stringContaining("2024./25."), expect.stringContaining("2025./26.")]);
    await type(host, "sintak 2025./26.");
    expect(host.querySelectorAll('[role="option"]')).toHaveLength(1);
    await act(async () => { input(host).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(document.activeElement).toBe(target);
  });

  it("has no axe violation with a hit and with none", async () => {
    const host = await mount();
    const check = async () => (await axe.run(host, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } })).violations.map((v) => v.id);
    await type(host, "fon");
    expect(await check()).toEqual([]);
    await type(host, "xyz");
    expect(await check()).toEqual([]);
  });
});
