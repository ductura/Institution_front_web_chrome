// @vitest-environment jsdom
// FUN-GRUPA-WEB: with a group chosen in the filter the roster links to that group's overview.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../context";
import CourseStudents from "./CourseStudents";
import { courseStudentsMessages as t } from "./messages.hr";
import type { CourseStudentsPort, RosterStudent } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const STUDENTS: RosterStudent[] = [
  { studentId: "1", name: "Ana Šarić", group: "Grupa A/1", works: [] },
  { studentId: "2", name: "Ivan Babić", group: "Grupa B", works: [] },
];
const port: CourseStudentsPort = { read: async () => ({ kind: "ready", data: { courseName: "Ogledni kolegij", students: STUDENTS } }) };

describe("CourseStudents group link", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  it("offers the overview only once a group is chosen, with the encoded group name", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, { courseId: "c 1", port }))); });
    expect(host.querySelector('[data-testid="n04-group-overview"]')).toBeNull();
    const field = [...host.querySelectorAll("label")].find((l) => l.textContent === t.filter)!;
    const select = document.getElementById(field.getAttribute("for")!) as HTMLSelectElement;
    await act(async () => { select.value = "Grupa A/1"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(host.querySelector('[data-testid="n04-group-overview"]')?.getAttribute("href"))
      .toBe("/aplikacija/nastavnik/moji-kolegiji/c%201/grupe/Grupa%20A%2F1");
  });

  it("opens the announcement shortcut in the selected group and restores the course target on clear", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, {
      courseId: "c1", port, announcements: (name, group) => h("output", {}, name + "/" + group),
    }))); });
    const label = [...host.querySelectorAll("label")].find(l => l.textContent === t.filter)!;
    const select = document.getElementById(label.htmlFor) as HTMLSelectElement;
    for (const group of ["Grupa A/1", "Grupa B", ""]) {
      await act(async () => { select.value = group; select.dispatchEvent(new Event("change", { bubbles: true })); });
      expect(host.querySelector("output")?.textContent).toBe("Ogledni kolegij/" + group);
      expect(host.querySelector(group ? 'a[href="#objava-grupi"]' : 'a[href="#nova-objava"]')).not.toBeNull();
    }
  });

  it("draws the announcements slot (NF-N-OBJAVA-WEB) with a roster, and with an empty one", async () => {
    for (const students of [STUDENTS, []]) {
      const host = document.createElement("div");
      document.body.append(host);
      root = createRoot(host);
      const slot = h("div", { "data-testid": "slot-objave" }, "Nova objava");
      const here: CourseStudentsPort = { read: async () => ({ kind: "ready", data: { courseName: "Ogledni kolegij", students } }) };
      await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, { courseId: "c1", port: here, announcements: slot }))); });
      expect(host.querySelectorAll('[data-testid="slot-objave"]')).toHaveLength(1);
      act(() => root?.unmount());
      host.remove();
    }
  });

  it("opens the seminar paper of a started work, and offers no link for a work without a document", async () => {
    const work = { title: "Ogledni seminar", workType: "seminar_paper", submittedAt: null } as const;
    const students: RosterStudent[] = [
      { studentId: "1", name: "Ana Šarić", group: null, works: [{ ...work, assignmentId: "a1", status: "writing", documentId: "ogledni-rad_1" }] },
      { studentId: "2", name: "Ivan Babić", group: null, works: [{ ...work, assignmentId: "a1", status: "not_submitted", documentId: null }] },
    ];
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const here: CourseStudentsPort = { read: async () => ({ kind: "ready", data: { courseName: "Ogledni kolegij", students } }) };
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, { courseId: "c1", port: here }))); });
    expect(host.querySelectorAll('[data-testid="n04-work"]')).toHaveLength(2);
    const links = [...host.querySelectorAll("a")].filter((a) => a.textContent === t.openSeminar);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/aplikacija/nastavnik/rad/ogledni-rad_1"]);
  });
});
