// @vitest-environment jsdom
// FUN-NAV-KOLEGIJI-KODOVI: the list of courses with the state of each enrolment code. Invented data only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { HostContext, type HostValue } from "../../context";
import CourseCodesPage, { type CourseCodesPorts } from "./CourseCodesPage";
import { courseCodesMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/kolegiji-i-kodovi" }, role: "teacher" } as unknown as HostValue;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const FAR = "2099-01-01T10:00:00.000Z";
const course = (id: string, name: string): TeacherCourse => ({ id, name, academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [] }) as TeacherCourse;
const COURSES = [course("k1", "Izmišljeni kolegij A"), course("k2", "Izmišljeni kolegij B"), course("k3", "Izmišljeni kolegij C")];
const team = (role: "holder" | "collaborator") => ({ kind: "ready", view: { role, students: [], groups: [] } }) as never;

function ports(over: Partial<CourseCodesPorts> = {}, asked: string[] = []): CourseCodesPorts {
  return {
    readTeam: async (id) => (id === "k1" ? team("holder") : id === "k2" ? team("collaborator") : ({ kind: "forbidden" }) as never),
    readCodeState: async (id) => { asked.push(id); return { ok: true, body: { current: { validUntil: FAR } } }; },
    ...over,
  };
}

describe("CourseCodesPage", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const mount = async (courses: readonly TeacherCourse[], p: CourseCodesPorts) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CourseCodesPage, { courses, ports: p }))); });
    return host;
  };
  const states = (host: HTMLElement) => [...host.querySelectorAll('[data-testid="kolegij-kod-stanje"]')].map((e) => e.textContent ?? "");

  it("lists the courses the read returned, each with the state its role allows", async () => {
    const asked: string[] = [];
    const host = await mount(COURSES, ports({}, asked));
    expect([...host.querySelectorAll("h2")].map((e) => e.textContent)).toEqual(COURSES.map((c) => c.name));
    const [holder, collaborator, unknown] = states(host);
    expect(holder).toContain("Vrijedi do");
    expect(collaborator).toBe("Izdaje nositelj kolegija.");
    expect(unknown).toContain("nije dostupno");
    // only the holder's state is asked, as on the course card
    expect(asked).toEqual(["k1"]);
  });
  it("shows no code, and offers the new one only to the holder, through the card's entry", async () => {
    const host = await mount(COURSES, ports());
    expect(host.textContent).not.toMatch(/\b[A-Z0-9]{6,}\b/);
    const links = [...host.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(links).toContain("/aplikacija/nastavnik/moji-kolegiji/k1?kod=k1");
    expect(links.filter((l) => l?.includes("?kod="))).toHaveLength(1);
    expect(links).toContain("/aplikacija/nastavnik/moji-kolegiji/k2/popis-studenata");
  });
  it("says unknown, never none, when the state read fails", async () => {
    const host = await mount([COURSES[0]!], ports({ readCodeState: async () => ({ ok: false, status: 500 }) }));
    expect(states(host)[0]).toContain("nije dostupno");
    expect(states(host)[0]).not.toContain("Nema izdanog koda");
  });
  it("says so when the teacher has no courses", async () => {
    const host = await mount([], ports());
    expect(host.querySelector('[data-testid="kolegiji-prazno"]')?.textContent).toContain(t.empty);
  });
  it("has no axe violation, with courses and without", async () => {
    for (const courses of [COURSES, []]) {
      const host = await mount(courses, ports());
      const results = await axe.run(host, { runOnly: { type: "tag", values: TAGS } });
      expect(results.violations.map((v) => v.id)).toEqual([]);
      act(() => root?.unmount());
      host.remove();
    }
  });
});
