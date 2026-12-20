// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HostContext, type HostValue } from "../../context";
import { AssignmentCards } from "./AssignmentCards";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import type { TeachingTeamView } from "../../../../../../src/client/teaching-team";

HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
const { readTeam } = vi.hoisted(() => ({ readTeam: vi.fn() }));
vi.mock("../teaching-team/team-read", () => ({ readTeam }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({}) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const course = { id: "00000000-0000-4000-8000-0000000000c1", name: "Metode", academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [] } as unknown as TeacherCourse;
const host = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji/00000000-0000-4000-8000-0000000000c1" }, role: "teacher" } as unknown as HostValue;
const group = { id: "g1", name: "Grupa Č", assistantIds: [] };
const holder = {
  role: "holder", holderId: "t1", assistantIds: [], assistants: [], groups: [group],
  students: [{ id: "s1", name: "Ema Ogledna", groupId: "g1" }],
} as TeachingTeamView;
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("fetch", async () => { throw new Error("offline"); });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function mount(view: TeachingTeamView | null) {
  readTeam.mockResolvedValue(view ? { kind: "ready", view } : { kind: "unavailable" });
  await act(async () => root.render(h(HostContext.Provider, { value: host },
    h(AssignmentCards, {
      courses: [course], head: false, here: "/aplikacija/nastavnik/moji-kolegiji/00000000-0000-4000-8000-0000000000c1",
      setting: () => h("input", { "aria-label": "Ritam", type: "checkbox" }),
      teamPanel: (_, update) => h("div", {},
        h("input", { "aria-label": "Naziv grupe" }),
        h("button", { onClick: () => update({ ...holder, groups: [] }) }, "Spremi tim"),
        h("button", { onClick: () => update(null) }, "Nedostupno"),
        h("button", { onClick: () => update({ role: "assistant", groups: [] }) }, "Suradnik")),
    }))));
}
const button = (name: string) => [...container.querySelectorAll("button")].find(el => el.textContent === name)!;
async function choose(name: string) {
  await act(async () => button(name).click());
  expect(button(name).getAttribute("aria-pressed")).toBe("true");
}

it("keeps the team draft, updates groups after a save, and links to the current course", async () => {
  await mount(holder);
  expect(button("Zadaci").getAttribute("aria-pressed")).toBe("true");
  expect(container.querySelector("details")!.open).toBe(false);
  await choose("Studenti");
  expect(container.querySelector('a[href="/aplikacija/nastavnik/moji-kolegiji/00000000-0000-4000-8000-0000000000c1/popis-studenata"]')).toBeTruthy();
  expect(container.querySelector('a[href$="/grupe/Grupa%20%C4%8C"]')).toBeTruthy();
  expect(container.textContent).toContain("Nova objava");
  const input = container.querySelector<HTMLInputElement>('[aria-label="Naziv grupe"]')!;
  expect(input.closest("details")!.open).toBe(true);
  input.value = "Nacrt";
  await choose("Postavke");
  expect(container.querySelector('[aria-label="Ritam"]')?.closest("[hidden]")).toBeNull();
  await choose("Zadaci");
  await choose("Studenti");
  expect(container.querySelector<HTMLInputElement>('[aria-label="Naziv grupe"]')!.value).toBe("Nacrt");
  await act(async () => button("Spremi tim").click());
  expect(container.textContent).toContain("Nema grupa za prikaz.");
  expect(container.querySelector('a[href*="/grupe/"]')).toBeNull();
});

it("limits group links to the assistant's scope and hides holder actions", async () => {
  await mount({ role: "assistant", groups: [{ id: "g2", name: "Grupa B", students: [{ id: "s2", name: "Iva Ogledna" }] }] });
  await choose("Studenti");
  expect(container.querySelectorAll('a[href*="/grupe/"]')).toHaveLength(1);
  expect(container.textContent).not.toContain("Nova objava");
  expect(container.textContent).not.toContain("Novi kod za upis");
});

it("distinguishes an unreadable team from an empty group list", async () => {
  await mount(null);
  await choose("Studenti");
  expect(container.textContent).toContain("Grupe nisu dostupne.");
  expect(container.textContent).not.toContain("Nema grupa za prikaz.");
});

it.each(["Nedostupno", "Suradnik"])("clears the issued code and holder entries after a team refresh (%s)", async state => {
  vi.stubGlobal("fetch", async (input: string) => new Response(JSON.stringify(
    String(input).includes("enrollment-code/state") ? { current: null } : { code: "ABCD-1234-ABCD-1234" },
  ), { status: 200, headers: { "content-type": "application/json" } }));
  await mount(holder);
  await choose("Studenti");
  await act(async () => button("Novi kod za upis").click());
  await act(async () => button("Izdaj novi kod").click());
  expect(container.textContent).toContain("ABCD-1234-ABCD-1234");
  await act(async () => button(state).click());
  expect(container.textContent).not.toContain("ABCD-1234-ABCD-1234");
  expect(container.querySelector('a[href*="/zadatak/novi"]')).toBeNull();
  expect(container.textContent).not.toContain("Opozovi kod");
  await act(async () => button("Spremi tim").click());
  expect(container.querySelector('a[href*="/zadatak/novi"]')).not.toBeNull();
  expect(container.textContent).not.toContain("ABCD-1234-ABCD-1234");
});

it("ignores an issue reply from a previous holder session", async () => {
  let reply!: (response: Response) => void;
  const delayed = new Promise<Response>(resolve => { reply = resolve; });
  vi.stubGlobal("fetch", async (input: string) => String(input).includes("enrollment-code/state")
    ? new Response('{"current":null}', { headers: { "content-type": "application/json" } }) : delayed);
  await mount(holder);
  await choose("Studenti");
  await act(async () => button("Novi kod za upis").click());
  await act(async () => button("Izdaj novi kod").click());
  expect(container.querySelector("dialog")).toBeTruthy();
  await act(async () => button("Suradnik").click());
  expect(container.querySelector("dialog")).toBeNull();
  await act(async () => button("Spremi tim").click());
  await act(async () => reply(new Response('{"code":"ABCD-1234-ABCD-1234"}', { headers: { "content-type": "application/json" } })));
  expect(container.textContent).not.toContain("ABCD-1234-ABCD-1234");
  expect(container.textContent).toContain("Nema izdanog koda.");
});
