// @vitest-environment jsdom
// VIZ-KARTICA-KOLEGIJA, Daniel 6. 12.: the course summary in the head of the course card shows only what the read
// proves, has no control of its own and no style attribute (CSP style-src 'self'). Invented data only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { CourseSummary } from "./CourseCard";
import { coursesText as t } from "./messages.hr";
import type { Course } from "./read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NOW = new Date("2026-11-22T10:00:00Z");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const COURSES: Course[] = [
  { id: "c1", name: "Uvod u sociologiju", assignments: [
    { id: "a1", title: "Esej o metodi", dueAt: "2026-11-24T10:00:00Z", noticeFirst: false },
    { id: "a2", title: "Prikaz članka", dueAt: "2026-12-01T10:00:00Z", noticeFirst: false },
    { id: "a3", title: "Kolokvij", dueAt: "2026-12-08T10:00:00Z", noticeFirst: false },
    { id: "a4", title: "Stari rad", dueAt: "2026-11-01T10:00:00Z", noticeFirst: false },
  ] },
  { id: "c2", name: "Statistika", assignments: [{ id: "b1", title: "Zadaća", dueAt: "2026-11-30T10:00:00Z", noticeFirst: false }] },
  { id: "c3", name: "Etika istraživanja", assignments: [] },
];
const STATES = new Map<string, "not_started" | "in_progress" | "submitted">([["a4", "submitted"], ["b1", "submitted"]]);

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
async function mount(node: ReturnType<typeof h>) {
  const host = document.createElement("main");
  host.setAttribute("lang", "hr");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(node); });
  return host;
}
type States = ReadonlyMap<string, "not_started" | "in_progress" | "submitted"> | null;
const summaries = (states: States) =>
  h("div", null, COURSES.map((c) => h("section", { key: c.id, "data-course": c.id }, h(CourseSummary, { course: c, states, now: NOW }))));
const of = (host: HTMLElement, id: string) => host.querySelector<HTMLElement>(`[data-course="${id}"]`)!;

describe("CourseSummary", () => {
  // DIZ-KARTICE-KOLEGIJI: the summary is plain parts of the task card's line; the bar left with the old tile. The
  // card's leaf and time bar are for the eye only, so the days badge stays in the line, with the full date as title.
  it("has no control, no link and no style attribute, and is three plain parts of the card's line", async () => {
    const host = await mount(summaries(STATES));
    expect(host.querySelectorAll("a, button, input, select").length).toBe(0);
    expect(host.querySelector("[style]")).toBeNull();
    const parts = Array.from(of(host, "c1").children);
    expect(parts.map((e) => e.tagName)).toEqual(["SPAN", "SPAN", "SPAN"]);
    expect(parts[1]?.getAttribute("title")).toBeTruthy();
    expect(parts[1]?.textContent?.trim()).toBeTruthy();
  });

  it("shows the next open deadline's task, in bold, and the progress", async () => {
    const host = await mount(summaries(STATES));
    const first = of(host, "c1");
    expect(first.textContent).toContain(`${t.cardNext}: Esej o metodi`);
    expect(first.querySelector("b")?.textContent).toBe("Esej o metodi");
    expect(first.textContent).not.toContain("Stari rad");
    expect(first.textContent).toContain(`${t.cardProgress} 1/4`);
  });

  it("says why there is no next deadline, and draws nothing for a course with no task", async () => {
    const host = await mount(summaries(STATES));
    expect(of(host, "c2").textContent).toContain(t.cardAllSubmitted);
    expect(of(host, "c2").textContent).toContain("1/1");
    expect(of(host, "c3").childElementCount).toBe(0);
  });

  it("draws no progress when the work states were not read (never 0 of n)", async () => {
    const host = await mount(summaries(null));
    expect(host.textContent).not.toContain(t.cardProgress);
    expect(host.textContent).toContain("Esej o metodi");
    expect(of(host, "c2").textContent).toContain("Zadaća");
  });

  it("draws no teacher line: student.assignments.get carries none (waits for SRV)", async () => {
    const host = await mount(summaries(STATES));
    expect(host.textContent).not.toMatch(/prof\.|doc\./u);
  });

  it("passes axe", async () => {
    const host = await mount(summaries(STATES));
    const result = await axe.run(host, { runOnly: { type: "tag", values: TAGS } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
