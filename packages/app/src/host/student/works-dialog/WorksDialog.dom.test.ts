// @vitest-environment jsdom
// ED-LIJEVO-ZAGLAVLJE: the "Moji radovi" dialog (sample `listWorks`): "Novi rad" first, the works as links, the open one marked.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import type { CoursesRead } from "../courses/read";
import { WorksDialog, workLine } from "./WorksDialog";
import { worksDialogHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const assignment = (id: string, title: string) => ({ id, title, dueAt: "2027-01-10T10:00:00Z", noticeFirst: false });
const ready: CoursesRead = {
  kind: "ready",
  courses: [{ id: "c1", name: "Kolegij A", assignments: [assignment("w1", "Ogledni esej"), assignment("w2", "Ogledni seminar")] }] as never,
  states: new Map([["w2", "submitted"]]),
};

async function show(load: () => Promise<CoursesRead>, onClose = () => undefined) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(h(WorksDialog, { currentId: "w1", load, onClose, newHref: "/aplikacija/student/skica/nova", enrolHref: "/aplikacija/student/upis-u-kolegij",
    hrefOf: (id: string) => `/aplikacija/student/radni-prostor/${id}` })));
}

it("lists the works as links after 'Novi rad', marks the open one and the submitted one", async () => {
  let closed = 0;
  await show(() => Promise.resolve(ready), () => { closed += 1; });
  const dialog = document.querySelector<HTMLElement>("dialog")!;
  expect(dialog.querySelector("h2")?.textContent).toBe(t.title);
  const newWork = [...dialog.querySelectorAll("a")].find((a) => a.textContent === t.newWork)!;
  expect(newWork.getAttribute("href")).toBe("/aplikacija/student/skica/nova");
  const enrol = [...dialog.querySelectorAll("a")].find((a) => a.textContent === t.enrol)!;
  expect(enrol.getAttribute("href")).toBe("/aplikacija/student/upis-u-kolegij");
  const works = [...dialog.querySelectorAll<HTMLAnchorElement>("[data-works-list] a")];
  expect(works.map((a) => a.getAttribute("href"))).toEqual(["/aplikacija/student/radni-prostor/w1", "/aplikacija/student/radni-prostor/w2"]);
  expect(works.map((a) => a.querySelector("b")?.textContent)).toEqual(["Ogledni esej", "Ogledni seminar"]);
  expect(works[0]!.getAttribute("aria-current")).toBe("page");
  expect(works[1]!.hasAttribute("aria-current")).toBe(false);
  expect(works.map((a) => a.querySelector("small")?.textContent)).toEqual([`Kolegij A · ${t.open}`, `Kolegij A · ${t.submitted}`]);
  act(() => [...dialog.querySelectorAll("button")].find((b) => b.textContent === t.close)!.click());
  expect(closed).toBe(1);
});

it("says so quietly when the works cannot be read, and when there are none", async () => {
  await show(() => Promise.resolve({ kind: "unavailable" }));
  expect(document.querySelector('dialog [role="status"]')?.textContent).toBe(t.failed);
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  await show(() => Promise.reject(new Error("offline")));
  expect(document.querySelector('dialog [role="status"]')?.textContent).toBe(t.failed);
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  await show(() => Promise.resolve({ kind: "ready", courses: [], states: null }));
  expect(document.querySelector("dialog")?.textContent).toContain(t.none);
});

it("workLine joins the course with 'Predano' and 'Otvoren' only when they hold", () => {
  const work = { assignmentId: "w1", title: "E", courseName: "Kolegij A", academicYear: "", dueAt: "", extendedDueAt: null, noticeFirst: false, state: null };
  expect(workLine(work, "w9")).toBe("Kolegij A");
  expect(workLine({ ...work, state: "submitted" }, "w1")).toBe(`Kolegij A · ${t.submitted} · ${t.open}`);
});
