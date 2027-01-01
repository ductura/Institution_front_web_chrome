// @vitest-environment jsdom
// NTE-PRD-1: filters and order of "Predaje". Invented data only; the fakes stand in for src/client.
import { act, createElement as h, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { SubmittedRow, TeacherSubmissionsPort } from "../../../../../../../src/client/teacher-submissions";
import FilteredSubmissions from "./FilteredSubmissions";
import { filtersMessages as t } from "./messages.hr";
import { factsReader, type ReadFacts } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const row = (studentId: string, minute: string | null, late: boolean | null): SubmittedRow =>
  ({ studentId, documentId: `doc-${studentId}`, revision: 1, late, requestedMinute: minute });
const ROWS = [row("b", "2026-12-16T09:00:00.000Z", true), row("a", "2026-12-01T09:00:00.000Z", false)];
const NAMES = { a: "Ana Oglednić", b: "Bruno Oglednić", c: "Cvita Oglednić" };
const port = (rows: SubmittedRow[]) => ({ list: async () => ({ kind: "ready", rows }), open: async () => ({ kind: "nepoznato" }) }) as TeacherSubmissionsPort;
const facts: ReadFacts = async () => ({ missing: ["c"], graded: new Set(["doc-b"]) });

/** Stands in for TeacherSubmissions: prints the students its port lists. */
function List({ port }: { port: TeacherSubmissionsPort }) {
  const [ids, setIds] = useState("");
  useEffect(() => { void port.list("z").then((r) => { if (r.kind === "ready") setIds(r.rows.map((x) => x.studentId).join(",")); }); }, [port]);
  return h("output", null, ids);
}

describe("Predaje filters", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  async function mount(rows = ROWS, readFacts = facts) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const p = port(rows);
    await act(async () => {
      root!.render(h(FilteredSubmissions, { port: p, assignmentId: "z", names: NAMES, readFacts, children: (f: TeacherSubmissionsPort, key: string) => h(List, { key, port: f }) }));
    });
    return host;
  }
  const choose = async (host: HTMLElement, label: string) => {
    const el = [...host.querySelectorAll<HTMLElement>("button, label, input")].find((e) => e.textContent?.startsWith(label))!;
    await act(async () => { el.click(); });
  };
  const listed = (host: HTMLElement) => host.querySelector("output")?.textContent;

  it("lists submitted works oldest first and turns the order", async () => {
    const host = await mount();
    expect(listed(host)).toBe("a,b");
    const select = host.querySelector("select")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, "newest");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(listed(host)).toBe("b,a");
  });

  it("filters late, graded and not submitted", async () => {
    const host = await mount();
    await choose(host, t.late);
    expect(listed(host)).toBe("b");
    await choose(host, t.graded);
    expect(listed(host)).toBe("b");
    await choose(host, t.missing);
    expect([...host.querySelectorAll("li")].map((li) => li.textContent)).toEqual([`${NAMES.c}${t.missing}`]);
  });

  it("tells a saved grade from a published one, and neither while the names are hidden", async () => {
    const call = (hidden: boolean) => (async (op: string) => ({ ok: true, body:
      op === "teacher.course-work-grades.get" ? { official: false, anonymousAssignmentIds: hidden ? ["z"] : [], grades: hidden ? [] : [
        { assignmentId: "z", documentId: "doc-a", published: false }, { assignmentId: "z", documentId: "doc-b", published: true },
        { assignmentId: "drugi", documentId: "doc-x", published: true }] }
        : op === "teacher.course-students.get" ? { students: [{ assignments: [{ assignmentId: "z", documentId: "doc-a", graded: true }] }] }
          : op === "teacher.courses.get" ? { courses: [{ id: "k", name: "Kolegij", assignments: [{ id: "z", title: "Zadatak", dueAt: "2026-12-10T09:00:00.000Z" }] }] }
            : null })) as unknown as Parameters<typeof factsReader>[0];
    const readCourses = async (hidden: boolean) => factsReader(call(hidden))("z");
    const shown = await readCourses(false);
    expect([[...shown.graded!], [...shown.drafts!]]).toEqual([["doc-b"], ["doc-a"]]);
    const hidden = await readCourses(true);
    expect([[...hidden.graded!], hidden.drafts]).toEqual([["doc-a"], undefined]);
  });

  it("has its own empty, error and loading states", async () => {
    const empty = await mount([row("a", null, false)], async () => ({ missing: [], graded: null }));
    await choose(empty, t.late);
    expect(empty.textContent).toContain(t.emptyLate);
    await choose(empty, t.graded);
    expect(empty.querySelector("[role=alert]")?.textContent).toBe(t.unavailable);
    act(() => root?.unmount());
    const waiting = await mount(ROWS, () => new Promise(() => {}));
    await choose(waiting, t.missing);
    expect(waiting.querySelector("[role=status]")?.textContent).toBe(t.loading);
  });
});
