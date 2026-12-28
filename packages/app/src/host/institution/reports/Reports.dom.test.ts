// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { HostContext } from "../../context";
import { PAGES } from "../../../routes";
import ExitsPage from "../../operator/institutions/ExitsPage";
import AiRules from "./AiRules";
import CertificatePanel from "../../operator/health/CertificatePanel";
import { CourseUnits, PeopleReports } from "./People";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

let host: HTMLElement;
let root: Root;
const routes: Record<string, string> = {
  "/api/v1/institution/users/search": "institution.users-search.get",
  "/api/v1/institution/ai-levels": "institution.ai-levels.get",
  "/api/v1/institution/admin/ai-records": "institution.admin-ai-records.get",
  "/api/v1/ops/certificates": "ops.certificates.get",
  "/api/v1/institution/admin/course-units": "institution.admin-course-units.get",
  "/api/v1/institution/admin/work-without-role": "institution.work-without-role.get",
  "/api/v1/institution/admin/people/00000000-0000-4000-8000-0000000000b2/study-status": "institution.study-status.get",
  "/api/v1/ops/institution-exits": "ops.institution-exits.get",
  "/api/v1/institution/admin/role-expiries": "institution.role-expiries.get",
};

async function mount(Page: typeof AiRules, path: string, deny = "") {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(req.url);
    calls.push(req.method + " " + url.pathname + url.search);
    if (url.pathname === deny) return Response.json({}, { status: 403 });
    const data = (vectors as Array<{ route: string; response: { status: number; body?: unknown } }>).find(
      item => item.route === routes[url.pathname] && item.response.status === 200,
    );
    return Response.json(data?.response.body ?? {});
  });
  const page = PAGES.find(p => p.path === path)!;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(h(HostContext.Provider, {
    value: { base: "/aplikacija", page, role: Page === ExitsPage ? null : "admin", institution: null },
  }, h(Page))));
  return calls;
}

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it("shows the institution rules and the current levels with only two reads", async () => {
  const calls = await mount(AiRules, "/ustanova/pravila-ai");
  expect(host.textContent).toContain("Fakultet Alfa (test)");
  expect(host.textContent).toContain("AI pomoć nije dopuštena");
  expect(calls.sort()).toEqual(["GET /api/v1/institution/admin/ai-records", "GET /api/v1/institution/ai-levels"]);
});
it("keeps levels visible when records are refused and never presents refusal as an empty result", async () => {
  await mount(AiRules, "/ustanova/pravila-ai", "/api/v1/institution/admin/ai-records");
  expect(host.textContent).toContain("AI pomoć nije dopuštena");
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("Podaci nisu dostupni");
  expect(host.textContent).not.toContain("Nema evidentiranih sastavnica");
});
it("keeps the exit list read-only", async () => {
  const calls = await mount(ExitsPage, "/operater/izlazak-ustanove");
  expect(host.textContent).toContain("Fakultet A, referada (test)");
  expect(calls).toEqual(["GET /api/v1/ops/institution-exits"]);
});
it("loads audited reads only on demand", async () => {
  const calls = await mount(PeopleReports, "/ustanova/korisnici");
  expect(calls).toHaveLength(0);
  const panel = host.querySelector("details")!;
  await act(async () => {
    panel.open = true;
    panel.dispatchEvent(new Event("toggle"));
  });
  expect(calls).toEqual(["GET /api/v1/institution/admin/role-expiries?page=1"]);
  expect(host.textContent).toContain("Ivo Kovač");
});
async function expand(index: number) {
  const panel = Array.from(host.querySelectorAll("details")).filter(el => !el.parentElement?.closest("details"))[index]!;
  await act(async () => {
    panel.open = true;
    panel.dispatchEvent(new Event("toggle"));
  });
}
it("loads certificates and distinguishes an expiring host from an unreachable host", async () => {
  const calls = await mount(CertificatePanel, "/operater/stanje-sustava");
  await expand(0);
  expect(calls).toEqual(["GET /api/v1/ops/certificates"]);
  expect(host.textContent).toContain("Uskoro istječe");
  expect(host.textContent).toContain("Nije dostupan");
});
it("reads the chosen academic year without making an assignment", async () => {
  const calls = await mount(() => h(CourseUnits, { year: "2026/2027" }), "/ustanova/kolegiji");
  await expand(0);
  expect(calls).toEqual(["GET /api/v1/institution/admin/course-units?academicYear=2026%2F2027"]);
  expect(host.textContent).toContain("Akademsko pisanje");
});
it("keeps duties distinct from role expiry and only inspects the student on submit", async () => {
  const calls = await mount(PeopleReports, "/ustanova/korisnici");
  await expand(1);
  expect(host.textContent).toContain("Mentorstva: 2");
  await expand(2);
  const input = host.querySelector("input")!;
  const id = "00000000-0000-4000-8000-0000000000b2";
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, id);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(calls).toEqual(["GET /api/v1/institution/admin/work-without-role?page=1"]);
  await act(async () => host.querySelector("form")!.requestSubmit());
  expect(calls.at(-1)).toBe(`GET /api/v1/institution/admin/people/${id}/study-status`);
  expect(host.textContent).toContain("Prijediplomski studij");
});

it("restricts assignment to changeable courses and asks for confirmation before writing", async () => {
  const calls = await mount(() => h(CourseUnits, { year: "2026/2027" }), "/ustanova/kolegiji");
  await expand(0);
  const first = host.querySelector("li details")!;
  expect(first).toBeTruthy();
  await act(async () => {
    first.setAttribute("open", "");
    first.dispatchEvent(new Event("toggle"));
  });
  const select = first.querySelector("select")!;
  const preview = first.querySelector("button")!;
  expect(preview.disabled).toBe(true);
  await act(async () => {
    select.value = "alfa-test";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(preview.disabled).toBe(false);
  await act(async () => preview.click());
  expect(document.querySelector("dialog")?.textContent).toContain("Akademsko pisanje (2026/2027) — Fakultet Alfa (test)");
  expect(calls).toHaveLength(1);
  const confirm = [...document.querySelectorAll("dialog button")].find(el => el.textContent === "Potvrdi") as HTMLButtonElement;
  await act(async () => confirm.click());
  expect(calls[1]).toBe("PUT /api/v1/institution/admin/courses/00000000-0000-4000-8000-000000494001/unit");
  expect(calls[2]).toBe(calls[0]);
  expect(host.textContent).toContain("Spremanje nije potvrđeno");
});

it("shows active roles but withholds actions when a name is ambiguous", async () => {
  const calls = await mount(PeopleReports, "/ustanova/korisnici");
  await expand(3);
  const input = host.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Ana");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => host.querySelector("form")!.requestSubmit());
  expect(calls).toHaveLength(1);
  expect(calls[0]).toContain("state=active");
  expect(host.textContent).toContain("Administrator · Nastavnik");
  expect(host.textContent).toContain("Više osoba ima isto ime");
  expect(host.textContent).not.toContain("Pregledaj rok");
});
