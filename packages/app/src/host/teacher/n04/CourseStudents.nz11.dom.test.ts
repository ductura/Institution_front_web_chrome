// @vitest-environment jsdom
// NZ-11 on the screen: the state filter and the order narrow and reorder the list, "Nije započelo n" stays.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../context";
import { ReturnContext } from "../../shared/return-state";
import CourseStudents from "./CourseStudents";
import { courseStudentsMessages as t } from "./messages.hr";
import type { CourseStudentsPort, RosterStudent } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const w = (status: "submitted" | "writing" | "not_submitted", extra = {}) => ({ assignmentId: "a", title: "T", workType: "essay", status, ...extra });
const STUDENTS: RosterStudent[] = [
  { studentId: "1", name: "Ana Šarić", group: null, works: [w("submitted", { afterDeadline: true })] },
  { studentId: "2", name: "Ivan Babić", group: null, works: [w("not_submitted")] },
  { studentId: "3", name: "Marta Čović", group: null, works: [w("writing")] },
];
const port: CourseStudentsPort = { read: async () => ({ kind: "ready", data: { courseName: "Ogledni kolegij", students: STUDENTS } }) };

describe("CourseStudents filters (NZ-11)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const choose = async (host: HTMLElement, label: string, value: string) => {
    const field = [...host.querySelectorAll("label")].find((l) => l.textContent === label)!;
    const select = document.getElementById(field.getAttribute("for")!) as HTMLSelectElement;
    await act(async () => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
  };
  const shown = (host: HTMLElement) => [...host.querySelectorAll('[data-testid="n04-student"] .title')].map((e) => e.textContent);

  it("keeps submission totals distinct from writing indicators for students with multiple tasks", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const students = STUDENTS.map(s => ({ ...s, works: [...s.works, { ...w("submitted"), assignmentId: "b" }] }));
    const multi: CourseStudentsPort = { read: async () => ({ kind: "ready", data: { students } }) };
    await act(async () => root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, { courseId: "c1", port: multi }))));
    const row = (id: string) => host.querySelector(`#n04-state-${id}`)!;
    expect(row("1").getAttribute("data-work-state")).toBe("submitted");
    expect(row("2").hasAttribute("data-work-state")).toBe(false);
    expect(row("3").textContent).toContain(t.submittedOf(1, 2));
    expect(row("3").querySelector('[data-work-state="writing"]')?.textContent).toBe(`${t.writing}: 1`);
  });
  it("restores the filtered roster and open student on return, keeping courses separate", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const visits = new Map<string, Map<string, unknown>>();
    root = createRoot(host);
    const mount = (courseId: string) => act(async () => {
      root?.render(h(ReturnContext.Provider, { value: visits },
        h(HostContext.Provider, { value: HOST }, h(CourseStudents, { courseId, port }))));
    });
    const row = () => host.querySelector<HTMLButtonElement>('[data-testid="n04-student"] button[aria-controls]')!;
    const detail = () => document.getElementById(row().getAttribute("aria-controls")!)!;
    await mount("k/1");
    expect(host.querySelector('a[href="/aplikacija/nastavnik/moji-kolegiji/k%2F1"]')).not.toBeNull();
    await choose(host, t.stateLabel, "submitted");
    expect(detail().hidden).toBe(true);
    act(() => row().click());
    expect(detail().hidden).toBe(false);
    expect(detail().textContent).toContain("Esej: T");
    await mount("k2");
    expect(shown(host)).toHaveLength(3);
    expect(detail().hidden).toBe(true);
    await mount("k/1");
    expect(shown(host)).toEqual(["Ana Šarić"]);
    expect(row().getAttribute("aria-expanded")).toBe("true");
    expect(detail().hidden).toBe(false);
    act(() => row().click());
    expect(detail().hidden).toBe(true);
  });

  it("combines name fragments with state and restores all students from an empty result", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, { courseId: "c1", port }))); });
    const input = host.querySelector<HTMLInputElement>(`input[aria-label="${t.search}"]`)!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "saric ana");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(shown(host)).toEqual(["Ana Šarić"]);
    await choose(host, t.stateLabel, "writing");
    expect(host.textContent).toContain(t.noMatch);
    act(() => [...host.querySelectorAll("button")].find(b => b.textContent === t.clearFilters)!.click());
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(shown(host)).toHaveLength(3);
  });

  it("filters by state, orders by state and says how many have not started", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, { courseId: "c1", port }))); });
    expect(host.querySelector('[data-testid="n04-not-started"]')?.textContent).toBe(t.notStartedCount(1));
    expect(shown(host)).toEqual(["Ivan Babić", "Marta Čović", "Ana Šarić"]);
    const quick = host.querySelectorAll<HTMLButtonElement>('[aria-label="Brzi odabir studenata"] button');
    act(() => quick[1]!.click());
    expect(shown(host)).toEqual(["Ana Šarić"]);
    expect(quick[1]!.getAttribute("aria-pressed")).toBe("true");
    await choose(host, t.stateLabel, "late");
    expect(quick[1]!.getAttribute("aria-pressed")).toBe("false");
    expect(shown(host)).toEqual(["Ana Šarić"]);
    await choose(host, t.stateLabel, "revision");
    expect(shown(host)).toEqual([]);
    expect(host.textContent).toContain(t.noMatch);
    await choose(host, t.stateLabel, "");
    await act(async () => host.querySelector<HTMLButtonElement>(`button[aria-label^="${t.orderLabel}:"]`)!.click());
    await act(async () => host.querySelector<HTMLButtonElement>('button[value="state"]')!.click());
    expect(shown(host)).toEqual(["Ivan Babić", "Marta Čović", "Ana Šarić"]);
  });
});
