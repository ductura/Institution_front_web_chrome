// @vitest-environment jsdom
// NF-A-OTVARANJA-WEB in the browser: react-dom/client over a stubbed fetch with invented answers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import CourseOpeningsRoute from "./routes";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const P = "44444444-4444-4444-8444-444444444444";
const row = (courseId: string, name: string, over: object = {}) => ({
  courseId, name, academicYear: "2026/2027", aiPolicy: "prohibited", openedBy: P, openedAt: "2026-10-01T10:00:00.000Z",
  state: "pending", resolvedAt: null, mergedInto: null, similarCourseId: null, ...over,
});
const PENDING = [row(A, "Ogledni seminar", { similarCourseId: C }), row(B, "Drugi ogledni kolegij", { state: "kept", resolvedAt: "2026-10-05T10:00:00.000Z" })];
const YEAR = { academicYear: "2026/2027", courses: [A, B, C].map((courseId, i) => ({ courseId, name: ["Ogledni seminar", "Drugi ogledni kolegij", "Postojeći kolegij"][i], students: 0, holder: null, team: [], groups: [] })) };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
type Call = { method: string; path: string; body: unknown };

function stub(handlers: { list: () => Response; post?: (courseId: string, body: unknown) => Response }) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url, "https://ductura.example.invalid");
    const method = request.method;
    const body = method === "POST" ? JSON.parse(await request.text()) : undefined;
    calls.push({ method, path: url.pathname, body });
    if (method === "POST") return handlers.post!(url.pathname.split("/").at(-2)!, body);
    if (url.pathname.endsWith("/admin/courses")) return Response.json(YEAR);
    return handlers.list();
  });
  return calls;
}
async function mount() {
  const page = PAGES.find((p) => p.path === "/ustanova/otvoreni-kolegiji") as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(CourseOpeningsRoute))); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const text = () => host!.textContent ?? "";
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label || b.getAttribute("aria-label") === label) as HTMLButtonElement;
const click = async (label: string) => { await act(async () => { button(label).click(); }); await settle(); };
const list = (courses: unknown[], truncated = false) => () => Response.json({ courses, truncated });

describe("Otvoreni kolegiji", () => {
  it("učitavanje: prvo prikazuje da se učitava", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => undefined));
    await mount();
    expect(text()).toContain("Učitavanje otvorenih kolegija");
  });

  it("prikazuje popis po godini sa stanjem; radnje samo za kolegij koji čeka odluku", async () => {
    stub({ list: list(PENDING) });
    await mount();
    expect(host!.querySelector("h1")?.textContent).toBe("Otvoreni kolegiji");
    expect(text()).toContain("Akademska godina 2026/2027");
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(text()).toContain("Čeka odluku");
    expect(text()).toContain("Zadržan");
    expect(button("Zadrži kolegij Ogledni seminar")).toBeTruthy();
    expect(button("Zadrži kolegij Drugi ogledni kolegij")).toBeUndefined();
  });

  it("prazno: kaže da nastavnici nisu otvorili nijedan kolegij", async () => {
    stub({ list: list([]) });
    await mount();
    expect(text()).toContain("Nastavnici još nisu otvorili nijedan kolegij");
    expect(host!.querySelector("table")).toBeNull();
  });

  it("greška poslužitelja nije 'prazno' i nudi ponovni pokušaj", async () => {
    stub({ list: () => new Response("{}", { status: 503 }) });
    await mount();
    expect(text()).toContain("trenutačno nisu dostupni");
    expect(text()).not.toContain("još nisu otvorili");
    expect(button("Pokušaj ponovno")).toBeTruthy();
  });

  it("403 (odbijeno) kaže da odlučuje samo administrator, bez radnji", async () => {
    stub({ list: () => Response.json({ error: "forbidden" }, { status: 403 }) });
    await mount();
    expect(text()).toContain("samo administrator ustanove");
    expect(host!.querySelector("button")).toBeNull();
  });

  it("zadrži: traži potvrdu, šalje kept s null ciljem i osvježava popis", async () => {
    let lists = 0;
    const calls = stub({
      list: () => Response.json({ courses: ++lists === 1 ? PENDING : [{ ...PENDING[0], state: "kept", resolvedAt: "2026-12-01T10:00:00.000Z" }, PENDING[1]], truncated: false }),
      post: (courseId) => Response.json({ courseId, resolution: "kept" }),
    });
    await mount();
    await click("Zadrži kolegij Ogledni seminar");
    expect(text()).toContain("Zadržati kolegij?");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    await click("Zadrži kolegij");
    const posts = calls.filter((c) => c.method === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ path: `/api/v1/institution/admin/course-openings/${A}/resolution`, body: { resolution: "kept", targetCourseId: null } });
    expect(lists).toBe(2);
    expect(text()).toContain("Kolegij Ogledni seminar je zadržan.");
    expect(button("Zadrži kolegij Ogledni seminar")).toBeUndefined();
  });

  it("spoji u: nudi druge kolegije godine, predlaže sličan i šalje merged s ciljem", async () => {
    const calls = stub({ list: list(PENDING), post: (courseId) => Response.json({ courseId, resolution: "merged" }) });
    await mount();
    await click("Spoji kolegij Ogledni seminar u postojeći");
    const select = host!.querySelector("dialog select") as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(["Odaberite kolegij", "Drugi ogledni kolegij", "Postojeći kolegij"]);
    expect(select.value).toBe(C);
    await click("Spoji kolegij");
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ resolution: "merged", targetCourseId: C });
    expect(text()).toContain("Kolegij Ogledni seminar je spojen.");
  });

  it("spoji bez odabranog cilja ne šalje ništa", async () => {
    const calls = stub({ list: list([row(A, "Ogledni seminar")]), post: () => Response.json({}) });
    await mount();
    await click("Spoji kolegij Ogledni seminar u postojeći");
    await click("Spoji kolegij");
    expect(text()).toContain("Odaberite kolegij u koji se spaja.");
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("409 se prikazuje jasno i popis se ponovno čita", async () => {
    let lists = 0;
    stub({ list: () => { lists++; return Response.json({ courses: PENDING, truncated: false }); }, post: () => Response.json({ error: "conflict" }, { status: 409 }) });
    await mount();
    await click("Zadrži kolegij Ogledni seminar");
    await click("Zadrži kolegij");
    expect(text()).toContain("odluka je već donesena");
    expect(lists).toBe(2);
    expect(text()).not.toContain("Zadržati kolegij?");
  });

  it("403 pri odluci ostaje u dijalogu s jasnom porukom i ništa ne označava kao odlučeno", async () => {
    stub({ list: list(PENDING), post: () => Response.json({ error: "forbidden" }, { status: 403 }) });
    await mount();
    await click("Zadrži kolegij Ogledni seminar");
    await click("Zadrži kolegij");
    expect(text()).toContain("Poslužitelj ne dopušta ovu odluku");
    expect(text()).not.toContain("je zadržan.");
  });

  it("odgovor 200 za drugi kolegij ili drugu odluku ne vrijedi kao odluka", async () => {
    stub({ list: list(PENDING), post: () => Response.json({ courseId: B, resolution: "kept" }) });
    await mount();
    await click("Zadrži kolegij Ogledni seminar");
    await click("Zadrži kolegij");
    expect(text()).toContain("Nije potvrđeno je li promjena spremljena");
    expect(text()).not.toContain("je zadržan.");
  });

  it("zadržano, a popis se ne može ponovno učitati: ishod ostaje i ima fokus, popis je označen kao možda star", async () => {
    let lists = 0;
    stub({
      list: () => (++lists === 2 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json({ courses: PENDING, truncated: false })),
      post: (courseId) => Response.json({ courseId, resolution: "kept" }),
    });
    await mount();
    await click("Zadrži kolegij Ogledni seminar");
    await click("Zadrži kolegij");
    expect(lists).toBe(2);
    expect(document.activeElement?.textContent).toBe("Kolegij Ogledni seminar je zadržan.");
    expect(text()).toContain("Drugi ogledni kolegij");
    expect(text()).toContain("Prikaz se nije osvježio");
    expect(button("Zadrži kolegij Ogledni seminar")).toBeUndefined();
    await click("Osvježi prikaz");
    expect(text()).not.toContain("Prikaz se nije osvježio");
    // A fresh list decides again what is on offer; this one still holds the course as pending.
    expect(button("Zadrži kolegij Ogledni seminar")).toBeDefined();
    expect(text()).toContain("Prikaz je osvježen.");
  });

  it("409, a popis se ne može ponovno učitati: poruka ostaje i ne tvrdi da je popis osvježen", async () => {
    let lists = 0;
    stub({
      list: () => (++lists === 1 ? Response.json({ courses: PENDING, truncated: false }) : Response.json({ error: "unavailable" }, { status: 503 })),
      post: () => Response.json({ error: "conflict" }, { status: 409 }),
    });
    await mount();
    await click("Zadrži kolegij Ogledni seminar");
    await click("Zadrži kolegij");
    expect(document.activeElement?.textContent).toContain("odluka je već donesena");
    expect(text()).not.toContain("Prikaz je osvježen");
    expect(text()).toContain("Prikaz se nije osvježio");
  });

  it("503 pri odluci: ishod je nepoznat, poruka je na stranici u fokusu i popis se odmah ponovno čita", async () => {
    let lists = 0;
    stub({ list: () => { lists++; return Response.json({ courses: PENDING, truncated: false }); }, post: () => Response.json({ error: "unavailable" }, { status: 503 }) });
    await mount();
    await click("Zadrži kolegij Ogledni seminar");
    await click("Zadrži kolegij");
    expect(host!.querySelector("dialog")).toBeNull();
    expect(document.activeElement?.textContent).toContain("Nije potvrđeno je li promjena spremljena");
    expect(text()).not.toContain("nije upisana");
    expect(text()).not.toContain("je zadržan.");
    expect(lists).toBe(2);
    // Nothing was confirmed, so the refreshed row still offers the decision.
    expect(button("Zadrži kolegij Ogledni seminar")).toBeDefined();
  });

  it("403 zbog drugog koraka ne tvrdi da administrator nema pravo", async () => {
    stub({ list: list(PENDING), post: () => Response.json({ error: "forbidden", reason: "second_factor_required" }, { status: 403 }) });
    await mount();
    await click("Zadrži kolegij Ogledni seminar");
    await click("Zadrži kolegij");
    expect(host!.querySelector("dialog")!.textContent).toContain("Najprije potvrdite prijavu drugim korakom");
    expect(text()).not.toContain("Poslužitelj ne dopušta ovu odluku");
  });
});
