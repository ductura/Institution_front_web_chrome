// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../context";
import RubricAnalytics from "./RubricAnalytics";
import type { Call } from "./port";
import { rubricAnalyticsMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const LV = [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "" }, { label: "Odlično", descriptor: "" }];
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const student = (id: string, groupName: string) =>
  ({ studentId: id, givenName: "Ogledna", familyName: `Osoba ${id}`, groupName, assignments: [{ assignmentId: "z1", documentId: `d${id}`, workState: "submitted", title: "Ogledni esej" }] });
const LEVELS: Record<string, [number, number]> = { d1: [0, 2], d2: [0, 1], d3: [2, 0] };

function client(rubricVersion = 3): Call {
  return (async (id: string, req: { params: { documentId?: string } }) => {
    if (id === "teacher.course-students.get") return ok({ students: [student("1", "A"), student("2", "A"), student("3", "B")] });
    if (id === "teacher.assignment-rubric.get") return ok({ version: rubricVersion, criteria: [{ id: "teza", title: "Teza", levels: LV }, { id: "izvori", title: "Izvori", levels: LV }] });
    const [teza, izvori] = LEVELS[req.params.documentId!]!;
    return ok({ rubricVersion: 3, marks: [{ criterionId: "teza", level: teza, note: null }, { criterionId: "izvori", level: izvori, note: null }] });
  }) as unknown as Call;
}

describe("RubricAnalytics (NTE-NOV-3)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const render = async (props: { group?: string; client: Call }) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(RubricAnalytics, { courseId: "c1", assignmentId: "z1", ...props }))); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    return host;
  };
  const text = (host: HTMLElement, id: string) => host.querySelector(`[data-testid="${id}"]`)?.textContent ?? "";

  it("shows the group's distribution per criterion and its weakest criterion, without any name", async () => {
    const host = await render({ group: "A", client: client() });
    expect(host.querySelector("h1")?.textContent).toBe(t.titleOf("Ogledni esej"));
    expect(text(host, "rubrika-brojke")).toContain(t.submitted(2));
    const teza = host.querySelectorAll('[data-testid="rubrika-kriterij"]')[0]!;
    expect([...teza.querySelectorAll('[data-testid="rubrika-razina"]')].map((li) => li.textContent)).toEqual([t.levelCount("Slabo", 2), t.levelCount("Dobro", 0), t.levelCount("Odlično", 0)]);
    expect(text(host, "rubrika-najslabiji")).toContain(t.weakest("Teza", "Slabo", 2, 2));
    expect(host.textContent).not.toContain("Osoba");
    expect(host.querySelector('a.btn')?.getAttribute("href")).toBe("/aplikacija/nastavnik/moji-kolegiji/c1/grupe/A");
  });

  it("counts the whole course and switches to one group", async () => {
    const host = await render({ client: client() });
    expect(text(host, "rubrika-brojke")).toContain(t.submitted(3));
    expect(text(host, "rubrika-najslabiji")).toContain(t.weakest("Teza", "Slabo", 2, 3));
    expect(text(host, "rubrika-najslabiji")).not.toContain(t.weakestTie);
    const select = host.querySelector("select") as HTMLSelectElement;
    await act(async () => { select.value = "B"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(text(host, "rubrika-brojke")).toContain(t.submitted(1));
    expect(text(host, "rubrika-najslabiji")).toContain(t.weakest("Izvori", "Slabo", 1, 1));
  });

  it("does not count marks of an older rubric version", async () => {
    const host = await render({ client: client(4) });
    expect(text(host, "rubrika-brojke")).toContain(t.otherVersion(3));
    expect(text(host, "rubrika-najslabiji")).toContain(t.weakestNone);
  });
});
