// @vitest-environment jsdom
import { besideRetry } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../context";
import type { CourseStudentsPort, RosterRead } from "../n04/model";
import GroupOverview from "./GroupOverview";
import { groupOverviewMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const w = (assignmentId: string, status: "submitted" | "writing" | "not_submitted") => ({ assignmentId, title: "Ogledni zadatak", workType: "essay", status });
const ready: RosterRead = { kind: "ready", data: { courseName: "Ogledni kolegij", students: [
  { studentId: "1", name: "Ana Šarić", group: "A", works: [w("a", "submitted")] },
  { studentId: "2", name: "Ivan Babić", group: "A", works: [w("a", "not_submitted")] },
] } };

describe("GroupOverview", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const render = async (read: () => Promise<RosterRead>, group: string) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const port: CourseStudentsPort = { read };
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(GroupOverview, { courseId: "c1", group, port }))); });
    return host;
  };

  it("draws the announcements slot of the group (NF-N-OBJAVA-WEB) only when the group is found", async () => {
    const withSlot = async (group: string) => {
      const host = document.createElement("div");
      document.body.append(host);
      root = createRoot(host);
      const port: CourseStudentsPort = { read: async () => ready };
      await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(GroupOverview, { courseId: "c1", group, port, announcements: h("div", { "data-testid": "slot-objave" }, "Nova objava") }))); });
      return host;
    };
    expect((await withSlot("A")).querySelectorAll('[data-testid="slot-objave"]')).toHaveLength(1);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    expect((await withSlot("Nema")).querySelector('[data-testid="slot-objave"]')).toBeNull();
  });
  it("shows counts, who has not submitted and each student's state", async () => {
    const host = await render(async () => ready, "A");
    expect(host.querySelector("h1")?.textContent).toBe(t.title("A"));
    expect(host.querySelector('[data-testid="grupa-zadatak"]')?.textContent).toContain(`${t.submittedCount(1)}. ${t.notSubmittedCount(1)}.`);
    expect(host.querySelector('[data-testid="grupa-nepredano"]')?.textContent).toContain("Ivan Babić");
    expect([...host.querySelectorAll('[data-testid="grupa-student"] .title')].map((e) => e.textContent)).toEqual(["Ivan Babić", "Ana Šarić"]);
  });
  it("filters only known states of the current assignment and clears the filter when changing assignment", async () => {
    const host = await render(async () => ({ kind: "ready", data: { students: [
      { studentId: "1", name: "Ana", group: "A", works: [w("a", "submitted"), w("b", "writing")] },
      { studentId: "2", name: "Iva", group: "A", works: [w("a", "writing")] },
      { studentId: "3", name: "Luka", group: "A", works: [{ ...w("a", "writing"), status: "unknown" }] },
      { studentId: "4", name: "Marko", group: "B / 3", works: [w("a", "submitted")] },
    ] } }), "A");
    const names = () => [...host.querySelectorAll('[data-testid="grupa-student"] .title')].map(e => e.textContent);
    const filter = async (label: string) => {
      const button = [...host.querySelectorAll("button")].find(b => b.textContent === label)!;
      await act(async () => button.click());
    };
    expect(host.querySelector('nav a[aria-current="page"]')?.textContent).toBe("Grupa A");
    expect(host.querySelector('nav a:last-child')?.getAttribute("href")).toContain("/grupe/B%20%2F%203");
    expect(names()).toEqual(["Ana", "Iva", "Luka"]);
    await filter(t.pending);
    expect(names()).toEqual(["Iva"]);
    await filter(t.done);
    expect(names()).toEqual(["Ana"]);
    const field = host.querySelector("select")!;
    await act(async () => { field.value = "b"; field.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(names()).toEqual(["Ana", "Iva", "Luka"]);
    expect(host.querySelector('button[aria-pressed="true"]')?.textContent).toBe(t.all);
    expect(host.querySelector('a[href$="/b/predaje"]')).not.toBeNull();
    await filter(t.pending);
    expect(names()).toEqual(["Ana"]);
    await filter(t.done);
    expect(names()).toEqual([]);
    expect(host.textContent).toContain(t.none);
  });
  it("says everyone submitted only when that is true, and says so for no assignments", async () => {
    const mk = (works: ReturnType<typeof w>[]): RosterRead => ({ kind: "ready", data: { students: [{ studentId: "1", name: "Ana Šarić", group: "A", works }] } });
    let host = await render(async () => mk([w("a", "submitted")]), "A");
    expect(host.textContent).toContain(t.everyoneSubmitted);
    act(() => root?.unmount()); document.body.innerHTML = "";
    host = await render(async () => mk([]), "A");
    expect(host.textContent).not.toContain(t.everyoneSubmitted);
    expect(host.textContent).toContain(t.noAssignments);
    act(() => root?.unmount()); document.body.innerHTML = "";
    host = await render(async () => mk([{ ...w("a", "submitted"), status: "unknown" as never }]), "A");
    expect(host.textContent).not.toContain(t.everyoneSubmitted);
  });
  it("says an unknown group is not found, not empty", async () => {
    const host = await render(async () => ready, "Z");
    expect(host.querySelector('[data-testid="grupa-nema"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="grupa-student"]')).toBeNull();
  });
  it("returns to this group after sign-in, not to the roster", async () => {
    const left: string[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const port: CourseStudentsPort = { read: async () => ({ kind: "signedOut" }) };
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(GroupOverview, { courseId: "c1", group: "Grupa A 1", port, leave: (href: string) => { left.push(href); } }))); });
    expect(left).toHaveLength(1);
    expect(decodeURIComponent(left[0] ?? "")).toContain("/nastavnik/moji-kolegiji/c1/grupe/Grupa%20A%201");
  });
  it("says unavailable with a button when the read fails, never an empty list", async () => {
    const host = await render(async () => { throw new Error("x"); }, "A");
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(besideRetry(t.unavailable));
    expect(host.querySelector('[data-testid="grupa-student"]')).toBeNull();
    expect(host.querySelector('[data-testid="grupa-nema"]')).toBeNull();
  });
});
