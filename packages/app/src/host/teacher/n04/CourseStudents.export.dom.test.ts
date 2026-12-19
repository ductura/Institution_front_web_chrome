// @vitest-environment jsdom
// NTE-KLG-1 on the screen: "Predano x od y" per student and the CSV of exactly the shown list.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import CourseStudents from "./CourseStudents";
import { courseStudentsMessages as t } from "./messages.hr";
import type { CourseStudentsPort, RosterStudent } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const w = (status: "submitted" | "writing" | "not_submitted") => ({ assignmentId: "a", title: "Ogledni esej", workType: "essay", status });
const STUDENTS: RosterStudent[] = [
  { studentId: "1", name: "Ana Ogledna", group: "A", works: [w("submitted")] },
  { studentId: "2", name: "Ivo Ogledni", group: "B", works: [w("writing")] },
];
const port: CourseStudentsPort = { read: async () => ({ kind: "ready", data: { courseName: "Ogledni kolegij", students: STUDENTS } }) };

describe("CourseStudents export (NTE-KLG-1)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; vi.restoreAllMocks(); });

  it("shows the submitted count and exports only the students of the chosen group", async () => {
    const blobs: Blob[] = [];
    let name = "";
    URL.createObjectURL = vi.fn((b: Blob) => { blobs.push(b); return "blob:x"; }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, { courseId: "c1", port }))); });
    expect([...host.querySelectorAll('[data-testid="n04-predano"]')].map((p) => p.textContent)).toEqual([t.submittedOf(1, 1), t.submittedOf(0, 1)]);
    const field = [...host.querySelectorAll("label")].find((l) => l.textContent === t.filter)!;
    const select = document.getElementById(field.getAttribute("for")!) as HTMLSelectElement;
    await act(async () => { select.value = "B"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-testid="n04-izvoz"]')!.click(); });
    expect(name).toBe("Ogledni kolegij - popis studenata.csv");
    const csv = await blobs[0]!.text();
    expect(csv).toContain("Ivo Ogledni");
    expect(csv).not.toContain("Ana Ogledna");
  });
});
