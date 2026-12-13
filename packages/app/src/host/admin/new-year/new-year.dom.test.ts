// @vitest-environment jsdom
// NF-A-NOVA-GODINA-WEB in the browser: react-dom/client over a stubbed fetch with invented answers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import NewYearRoute from "./routes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const O = "44444444-4444-4444-8444-444444444444";
const pc = (id: string, name: string, action: string) => ({ sourceCourseId: id, name, aiPolicy: "prohibited", holderId: O, groups: ["Grupa 1"], action, courseId: action === "create" ? null : O });
const PREVIEW = { academicYear: "2027/2028", sourceYear: "2026/2027", courses: [pc(A, "Izmišljeni seminar", "create"), pc(B, "Izmišljena vježba", "exists"), pc(C, "Drugi kolegij", "create")], settings: { facultyRules: [], milestoneTemplate: null, workTemplates: [] } };
const OPENING = { courseId: O, name: "Nastavnikov kolegij", academicYear: "2027/2028", aiPolicy: "prohibited", openedBy: O, openedAt: "2027-10-01T10:00:00.000Z", state: "pending", resolvedAt: null, mergedInto: null, similarCourseId: null };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
type Call = { method: string; path: string; body: unknown };
type Handlers = { years?: () => Response; preview?: () => Response; openings?: () => Response; open?: (body: unknown) => Response };

function stub(h: Handlers) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url, "https://ductura.example.invalid");
    const body = request.method === "POST" ? JSON.parse(await request.text()) : undefined;
    calls.push({ method: request.method, path: url.pathname, body });
    if (url.pathname.endsWith("/academic-years")) return (h.years ?? (() => Response.json({ years: ["2026/2027", "2025/2026"] })))();
    if (url.pathname.endsWith("/year-openings/preview")) return (h.preview ?? (() => Response.json(PREVIEW)))();
    if (url.pathname.endsWith("/year-openings")) return (h.open ?? (() => Response.json({ academicYear: "2027/2028", courses: [{ sourceCourseId: A, courseId: O }] })))(body);
    if (url.pathname.endsWith("/course-openings")) return (h.openings ?? (() => Response.json({ courses: [OPENING], truncated: false })))();
    return new Response("{}", { status: 404 });
  });
  return calls;
}
async function mount() {
  const page = PAGES.find((p) => p.path === "/ustanova/nova-godina") as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(NewYearRoute))); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const text = () => host!.textContent ?? "";
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;
const click = async (label: string) => { await act(async () => { button(label)!.click(); }); await settle(); };
const box = (label: string) => [...host!.querySelectorAll("input[type=checkbox]")].find((i) => i.closest("label")?.textContent === label) as HTMLInputElement;

describe("Nova akademska godina", () => {
  it("učitavanje: prvo prikazuje da se učitava", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => undefined));
    await mount();
    expect(text()).toContain("Učitavanje");
  });

  it("korak 1: predlaže godinu nakon najnovije poznate", async () => {
    stub({});
    await mount();
    expect(host!.querySelector("h1")?.textContent).toBe("Nova akademska godina");
    expect(text()).toContain("Korak 1 od 4: Godina");
    expect((host!.querySelector("select") as HTMLSelectElement).value).toBe("2027/2028");
  });

  it("korak 1: bez poznatih godina nudi ručni unos i čarobnjak ne ostaje blokiran", async () => {
    const calls = stub({ years: () => Response.json({ years: [] }) });
    await mount();
    expect(host!.querySelector("select")).toBeNull();
    const input = host!.querySelector("input[type=text], input:not([type])") as HTMLInputElement;
    expect(input).toBeTruthy();
    await click("Dalje");
    expect(text()).toContain("upišite akademsku godinu");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => { setter.call(input, "2027/2028"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    await click("Dalje");
    expect(text()).toContain("Korak 2 od 4");
    expect(calls.some((c) => c.path.endsWith("/year-openings/preview") && JSON.stringify(c.body).includes("2027/2028"))).toBe(true);
  });

  it("greška poslužitelja nije prazno stanje i nudi ponovni pokušaj; 403 kaže da je samo za administratora", async () => {
    stub({ years: () => new Response("{}", { status: 503 }) });
    await mount();
    expect(text()).toContain("trenutačno nisu dostupni");
    expect(button("Pokušaj ponovno")).toBeTruthy();
  });

  it("odbijeno (403): kaže da godinu otvara samo administrator, bez radnji", async () => {
    stub({ years: () => Response.json({ error: "forbidden" }, { status: 403 }) });
    await mount();
    expect(text()).toContain("samo administrator ustanove");
    expect(host!.querySelector("button")).toBeNull();
  });

  it("korak 2: prazan popis kaže da nema kolegija, a pad pregleda nije 'prazno'", async () => {
    stub({ preview: () => Response.json({ ...PREVIEW, courses: [] }) });
    await mount();
    await click("Dalje");
    expect(text()).toContain("nema kolegija koje bi se moglo prenijeti");
    expect(host!.querySelector("table")).toBeNull();
  });

  it("korak 2: pad pregleda prikazuje grešku, ne 'nema kolegija'", async () => {
    stub({ preview: () => new Response("{}", { status: 500 }) });
    await mount();
    await click("Dalje");
    expect(text()).toContain("trenutačno nisu dostupni");
    expect(text()).not.toContain("nema kolegija koje");
    expect(button("Dalje")!.disabled).toBe(true);
  });

  it("glavni tok: odabir, otvoreni kolegiji nastavnika, potvrda; šalje samo odabrani prenosivi kolegij", async () => {
    const calls = stub({});
    await mount();
    await click("Dalje");
    expect(text()).toContain("Korak 2 od 4");
    // Only the course the server would create has a box.
    expect(box("Prenesi kolegij Izmišljena vježba")).toBeUndefined();
    await click("Dalje");
    expect(text()).toContain("Odaberite barem jedan kolegij");
    await act(async () => { box("Prenesi kolegij Izmišljeni seminar").click(); });
    await click("Dalje");
    expect(text()).toContain("Korak 3 od 4");
    expect(text()).toContain("Nastavnikov kolegij");
    expect(text()).toContain("Čeka odluku");
    await click("Dalje");
    expect(text()).toContain("Korak 4 od 4");
    expect(calls.some((c) => c.path.endsWith("/year-openings"))).toBe(false);
    await click("Otvori godinu");
    const post = calls.find((c) => c.path.endsWith("/year-openings"));
    expect(post?.body).toEqual({ academicYear: "2027/2028", sourceCourseIds: [A] });
    expect(text()).toContain("Akademska godina 2027/2028 je otvorena");
  });

  it("odgovor koji ne dokazuje ishod (drugi kolegij) nije 'otvoreno'", async () => {
    stub({ open: () => Response.json({ academicYear: "2027/2028", courses: [{ sourceCourseId: B, courseId: O }] }) });
    await mount();
    await click("Dalje");
    await act(async () => { box("Prenesi kolegij Izmišljeni seminar").click(); });
    await click("Dalje"); await click("Dalje");
    await click("Otvori godinu");
    expect(text()).toContain("Ishod se nije mogao potvrditi");
    expect(text()).not.toContain("je otvorena:");
  });

  it("odgovor s ponovljenim ID-em ne potvrđuje sve kolegije", async () => {
    stub({ open: () => Response.json({ academicYear: "2027/2028", courses: [{ sourceCourseId: A, courseId: O }, { sourceCourseId: A, courseId: O }] }) });
    await mount();
    await click("Dalje");
    await act(async () => { box("Prenesi kolegij Izmišljeni seminar").click(); box("Prenesi kolegij Drugi kolegij").click(); });
    await click("Dalje"); await click("Dalje");
    await click("Otvori godinu");
    expect(text()).toContain("Ishod se nije mogao potvrditi");
    expect(text()).not.toContain("je otvorena:");
  });

  it("izbor godina ne raste uz odabir: nudi se samo jedna godina nakon najnovije poznate", async () => {
    stub({});
    await mount();
    const options = () => [...(host!.querySelector("select") as HTMLSelectElement).options].map((o) => o.value).filter(Boolean);
    expect(options()).toEqual(["2027/2028", "2026/2027", "2025/2026"]);
  });

  it("skraćen popis otvorenih kolegija se ne prikazuje kao potpun", async () => {
    stub({ openings: () => Response.json({ courses: [], truncated: true }) });
    await mount();
    await click("Dalje");
    await act(async () => { box("Prenesi kolegij Izmišljeni seminar").click(); });
    await click("Dalje");
    expect(text()).toContain("popis možda nije potpun");
    expect(text()).not.toContain("još nisu otvorili nijedan kolegij");
  });

  it("403 i 409 se kažu jasno; 409 vraća na pregled koji se čita ponovno", async () => {
    let previews = 0;
    stub({ preview: () => { previews += 1; return Response.json(PREVIEW); }, open: () => Response.json({ error: "conflict" }, { status: 409 }) });
    await mount();
    await click("Dalje");
    await act(async () => { box("Prenesi kolegij Izmišljeni seminar").click(); });
    await click("Dalje"); await click("Dalje");
    await click("Otvori godinu");
    expect(text()).toContain("Pregled kolegija se u međuvremenu promijenio");
    expect(text()).toContain("Korak 2 od 4");
    expect(previews).toBe(2);
  });

  it("403 pri potvrdi ostaje na potvrdi s porukom", async () => {
    stub({ open: () => Response.json({ error: "forbidden" }, { status: 403 }) });
    await mount();
    await click("Dalje");
    await act(async () => { box("Prenesi kolegij Izmišljeni seminar").click(); });
    await click("Dalje"); await click("Dalje");
    await click("Otvori godinu");
    expect(text()).toContain("Godinu može otvoriti samo administrator");
    expect(text()).toContain("Korak 4 od 4");
  });
});
