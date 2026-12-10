// @vitest-environment jsdom
// NF-N-IZVOZ-WEB: the download links of the overview (per task and per course) and of the submissions page.
// The links are plain downloads of the contract's paths; no state changes on a click. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import ExportActions from "./ExportActions";
import { n17Messages as text } from "./messages.hr";
import type { N17Card, N17Port } from "./model";
import N17Overview from "./Overview";

vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const card = (assignmentId: string, title: string, courseName: string, courseId?: string): N17Card => ({
  assignmentId, title, courseName, ...(courseId === undefined ? {} : { courseId }), rows: [],
});

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

async function render(node: ReturnType<typeof h>): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(node); });
  return host;
}
const showOverview = (cards: readonly N17Card[]) => {
  const port: N17Port = { read: async () => ({ kind: "ready", cards }) };
  return render(h(N17Overview, { port }));
};

describe("N-17 export links", () => {
  it("gives each task its CSV and Excel link and the personal-data note once", async () => {
    const page = await showOverview([card("a-1", "Esej", "Kolegij A", "k-1")]);
    const group = page.querySelector('[role="group"][aria-label="Izvoz stanja predaja: Esej"]')!;
    const links = [...group.querySelectorAll("a")];
    expect(links.map((a) => a.textContent)).toEqual([text.export.csv, text.export.excel]);
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/api/v1/teacher/assignments/a-1/status-export?format=csv",
      "/api/v1/teacher/assignments/a-1/status-export?format=xlsx",
    ]);
    expect(links.map((a) => a.getAttribute("aria-label"))).toEqual(["Preuzmi CSV: Esej", "Preuzmi Excel: Esej"]);
    expect(links.every((a) => a.hasAttribute("download"))).toBe(true);
    const noteId = links[0]!.getAttribute("aria-describedby")!;
    expect(page.querySelector(`#${noteId}`)!.textContent).toBe(text.export.notice);
  });

  it("gives each course one pair of links, alphabetically, and none for a card without its course", async () => {
    const page = await showOverview([
      card("a-1", "Esej", "Žurnalistika", "k-2"), card("a-2", "Prikaz", "Analiza", "k-1"), card("a-3", "Esej 2", "Žurnalistika", "k-2"), card("a-4", "Bez", "Nepoznat"),
    ]);
    const section = page.querySelector('[data-testid="n17-course-exports"]')!;
    expect(section.querySelector("h2")!.textContent).toBe(text.export.coursesHeading);
    const hrefs = [...section.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([
      "/api/v1/teacher/courses/k-1/status-export?format=csv", "/api/v1/teacher/courses/k-1/status-export?format=xlsx",
      "/api/v1/teacher/courses/k-2/status-export?format=csv", "/api/v1/teacher/courses/k-2/status-export?format=xlsx",
    ]);
    expect([...section.querySelectorAll('[role="group"]')].map((g) => g.getAttribute("aria-label"))).toEqual([
      "Izvoz stanja predaja za kolegij: Analiza", "Izvoz stanja predaja za kolegij: Žurnalistika",
    ]);
    // Four tasks, four task groups of their own.
    expect(page.querySelectorAll('[data-testid="n17-export"]').length).toBe(2 + 4);
  });

  it("shows no course section when no card names its course, and none of it for an empty overview", async () => {
    const page = await showOverview([card("a-1", "Esej", "Kolegij A")]);
    expect(page.querySelector('[data-testid="n17-course-exports"]')).toBeNull();
    expect(page.querySelectorAll('[data-testid="n17-export"]').length).toBe(1);
    act(() => root?.unmount());
    host?.remove();
    const empty = await showOverview([]);
    expect(empty.querySelector('[data-testid="n17-export"]')).toBeNull();
  });
});

describe("ExportActions", () => {
  it("renders nothing for a blank id (no broken link)", async () => {
    const page = await render(h(ExportActions, { scope: "assignment", id: " ", label: "Esej", noteId: "n" }));
    expect(page.querySelector("a")).toBeNull();
    expect(page.textContent).toBe("");
  });

  it("names a course by its own group label", async () => {
    const page = await render(h(ExportActions, { scope: "course", id: "k-9", label: "Kolegij A", noteId: "n9" }));
    expect(page.querySelector('[role="group"]')!.getAttribute("aria-label")).toBe("Izvoz stanja predaja za kolegij: Kolegij A");
  });
});
