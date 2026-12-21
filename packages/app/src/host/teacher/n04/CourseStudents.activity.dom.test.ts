// @vitest-environment jsdom
// NTE-KLG-1B on the screen: "Zadnja aktivnost" and "Ocijenjeno x od y" under each student; nothing when the read is silent.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../context";
import CourseStudents from "./CourseStudents";
import type { CourseStudentsPort, RosterStudent } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const w = (extra = {}) => ({ assignmentId: "a", title: "T", workType: "essay", status: "submitted" as const, ...extra });
const STUDENTS: RosterStudent[] = [
  { studentId: "1", name: "Ana Ogledna", group: null, works: [w({ lastActivityAt: "2026-11-05T20:14:00Z", graded: true })] },
  { studentId: "2", name: "Ivo Ogledni", group: null, works: [w({ lastActivityAt: null, graded: false })] },
  { studentId: "3", name: "Mara Ogledna", group: null, works: [w()] },
];
const port: CourseStudentsPort = { read: async () => ({ kind: "ready", data: { courseName: "Ogledni kolegij", students: STUDENTS } }) };

describe("CourseStudents activity and graded (NTE-KLG-1B)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  it("shows both lines where the read says and neither where it is silent", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, { courseId: "c1", port }))); });
    const rows = [...host.querySelectorAll('[data-testid="n04-student"]')].map((li) => [
      li.querySelector('[data-testid="n04-aktivnost"]')?.textContent ?? null,
      li.querySelector('[data-testid="n04-ocijenjeno"]')?.textContent ?? null,
    ]);
    expect(rows).toEqual([
      ["Zadnja aktivnost: 5. 11. 2026. u 21:14", "Ocijenjeno 1 od 1"],
      [null, null],
      ["Zadnja aktivnost: još nema", "Ocijenjeno 0 od 1"],
    ]);
  });
});
