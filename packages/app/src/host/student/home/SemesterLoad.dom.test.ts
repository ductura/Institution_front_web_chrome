// @vitest-environment jsdom
// STU-OPTERECENJE-WEB: the semester's load on Moji zadaci. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { SemesterLoad } from "./SemesterLoad";
import type { TaskRow } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

const NOW = Date.parse("2026-12-16T10:00:00.000Z");
const row = (id: string, title: string, dueAt: string): TaskRow => ({
  id, title, course: "Probni kolegij", kind: "zadatak", dueAt, extended: false, originalDueAt: dueAt, typeLabel: "Zadatak", practice: false,
});

function mount(rows: TaskRow[]) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(h(SemesterLoad, { rows, now: NOW })));
  return host;
}

it("lists the weeks with their deadlines and says a crowded week and a close pair", () => {
  const host = mount([
    row("a", "Probni esej", "2026-12-17T10:00:00Z"),
    row("b", "Probna zadaća", "2026-12-18T10:00:00Z"),
    row("c", "Probni seminar", "2026-12-27T20:00:00Z"),
    row("d", "Probni prikaz", "2026-12-29T10:00:00Z"),
  ]);
  expect(host.querySelector("h2")?.textContent).toBe("Opterećenje semestra");
  const clashes = [...host.querySelectorAll('[role="group"][aria-label="Rokovi koji se preklapaju"] p')].map((li) => li.textContent);
  expect(clashes).toEqual([
    "U tjednu 14. do 20. prosinca 2026. imate 2 roka: Probni esej, Probna zadaća.",
    "Rokovi zadataka „Probni seminar” i „Probni prikaz” razmaknuti su manje od 48 sati.",
  ]);
  // No list item names a task, so the task list's rows stay the only ones found by title.
  expect([...host.querySelectorAll("li")].some((li) => li.textContent?.includes("Probni esej"))).toBe(false);
  const weeks = [...host.querySelectorAll('ul[aria-label="Rokovi po tjednima"] li')].map((li) => li.textContent);
  expect(weeks[0]).toBe("14. do 20. prosinca 2026.: 2 roka, za predaju 2. Gust tjedan.");
  expect(weeks[2]).toBe("28. prosinca 2026. do 3. siječnja 2027.: 1 rok, za predaju 1.");
});

it("says no deadline clashes and shows nothing with no deadline ahead", () => {
  expect(mount([row("a", "Probni esej", "2026-12-17T10:00:00Z")]).textContent).toContain("Nijedan rok se ne preklapa s drugim.");
  act(() => root?.unmount());
  expect(mount([row("a", "Probni esej", "2026-12-01T10:00:00Z")]).innerHTML).toBe("");
});
