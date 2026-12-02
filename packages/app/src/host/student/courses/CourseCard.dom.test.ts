// @vitest-environment jsdom
// VIZ-KARTICA-KOLEGIJA: the course card is one link with no control inside, shows only what the read proves, and
// sets no style attribute (CSP style-src 'self'). Invented data only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { CourseCards, CourseCardsSkeleton } from "./CourseCard";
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
const cards = (host: HTMLElement) => Array.from(host.querySelectorAll<HTMLAnchorElement>("a"));

describe("CourseCards", () => {
  it("is one link per course to its section, with no control inside and the bar width set as a variable", async () => {
    const host = await mount(h(CourseCards, { courses: COURSES, states: STATES, now: NOW }));
    expect(cards(host).map((a) => a.getAttribute("href"))).toEqual(["#kolegij-c1", "#kolegij-c2", "#kolegij-c3"]);
    expect(host.querySelectorAll("button, input, select, a a").length).toBe(0);
    // The bar width goes through the CSSOM (jsdom mirrors it as an attribute; a real browser does not count it against CSP).
    expect(Array.from(host.querySelectorAll<HTMLElement>("i")).map((i) => i.style.getPropertyValue("--p"))).toEqual(["25%", "100%"]);
    expect(host.querySelectorAll("h2").length).toBe(3);
  });

  it("shows the next deadline with a gold badge within 3 days, progress and the later ones", async () => {
    const host = await mount(h(CourseCards, { courses: COURSES, states: STATES, now: NOW }));
    const first = cards(host)[0]!;
    expect(first.textContent).toContain("Esej o metodi");
    const badge = first.querySelector<HTMLElement>("[data-near]")!;
    expect(badge.textContent).toBe("2 dana");
    expect(badge.dataset.near).toBe("true");
    expect(first.textContent).toContain(t.cardProgress);
    expect(first.textContent).toContain("1/4");
    expect(first.textContent).toContain(t.cardLater);
    expect(first.textContent).toContain("Prikaz članka");
    expect(first.textContent).toContain("za 9 dana");
    expect(first.textContent).not.toContain("Stari rad");
  });

  it("says why it is empty, with no button, and has no panel when there is nothing to say", async () => {
    const host = await mount(h(CourseCards, { courses: COURSES, states: STATES, now: NOW }));
    const [, done, none] = cards(host);
    expect(done!.textContent).toContain(t.cardNoDeadlines);
    expect(done!.textContent).toContain(t.cardAllSubmitted);
    expect(none!.textContent).toContain(t.cardNoDeadlines);
    expect(none!.textContent).not.toContain(t.cardLater);
    expect(none!.textContent).not.toContain(t.cardProgress);
  });

  it("draws no progress when the work states were not read (never 0 of n)", async () => {
    const host = await mount(h(CourseCards, { courses: COURSES, states: null, now: NOW }));
    expect(host.textContent).not.toContain(t.cardProgress);
    expect(host.textContent).toContain("Esej o metodi");
  });

  it("draws no teacher line: student.assignments.get carries none (waits for SRV)", async () => {
    const host = await mount(h(CourseCards, { courses: COURSES, states: STATES, now: NOW }));
    expect(host.textContent).not.toMatch(/prof\.|doc\./u);
  });

  it("passes axe, and the skeleton is busy", async () => {
    const host = await mount(h("div", null, h(CourseCards, { courses: COURSES, states: STATES, now: NOW }), h(CourseCardsSkeleton)));
    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
    const result = await axe.run(host, { runOnly: { type: "tag", values: TAGS } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});