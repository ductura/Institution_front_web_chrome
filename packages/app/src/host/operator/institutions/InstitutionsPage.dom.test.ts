// @vitest-environment jsdom
// "Ustanove" as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import InstitutionsPage from "./InstitutionsPage";
import { institutionsMessages as t } from "./messages.hr";
import { INSTITUTIONS } from "./path";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const institution = (over: Record<string, unknown> = {}) => ({ slug: "ogledna", displayName: "Ogledna ustanova", aaiHomeOrg: "ogledna.example.hr", studentSeats: 10, teacherSeats: 2, networkEngineerSeats: 1, institutionAdminSeats: 1, administrators: 0, branded: false, createdAt: "2026-12-01T08:00:00.000Z", ...over });
const event = { eventId: "00000000-0000-4000-8000-000000000001", action: "created", slug: "ogledna", operatorId: "20000000-0000-4000-8000-000000000001", requestRef: "web-created-1", userId: null, at: "2026-12-01T08:00:00.000Z" };

type Handler = (body: unknown) => Response | Promise<Response>;
function stub(routes: Record<string, Handler>) {
  const calls: { key: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const key = `${request.method} ${new URL(request.url).pathname.replace("/api/v1/ops", "")}`;
    const text = await request.clone().text();
    const body = text === "" ? undefined : JSON.parse(text);
    calls.push({ key, body });
    const handler = routes[key];
    return handler ? handler(body) : Response.json({ error: "not_found" }, { status: 404 });
  });
  return calls;
}
const list = (institutions: unknown[], events: unknown[] = []): Handler => () => Response.json({ institutions, events, truncated: false });

async function mount(settled = true) {
  const page = PAGES.find((p) => p.path === INSTITUTIONS) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(InstitutionsPage)));
  });
  if (settled) await settle();
}
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes(label)) as HTMLButtonElement;
const click = async (el: HTMLElement) => { await act(async () => { el.click(); }); await settle(); };
const field = (label: string) => {
  const l = [...host!.querySelectorAll("label")].find((x) => x.textContent?.includes(label))!;
  return host!.querySelector(`#${CSS.escape(l.getAttribute("for")!)}`) as HTMLInputElement;
};
const type = async (label: string, value: string) => {
  const el = field(label);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

async function fillAll() {
  await click(button(t.newInstitution));
  await type(t.wizard.data.slug, "nova-ustanova");
  await type(t.wizard.data.displayName, "Nova ustanova");
  await type(t.wizard.data.aaiHomeOrg, "nova.example.hr");
  await click(button(t.wizard.next));
  await click(button(t.wizard.next));
  await type(t.wizard.admin.id, "admin-1@nova.example.hr");
  await click(button(t.wizard.next));
  await type(t.wizard.brand.shortLabel, "NOV");
  await click(button(t.wizard.next));
}

describe("Ustanove: stanja", () => {
  it("učitavanje: kartica je zauzeta, još nema popisa", async () => {
    stub({ "GET /institutions": () => new Promise<Response>(() => {}) });
    await mount(false);
    expect(host!.querySelector("[data-e2='institutions']")).toBeNull();
    expect(host!.querySelector("[aria-busy='true']")).not.toBeNull();
    await audit();
  });

  it("prazno: kaže da nema ustanova i nudi unos prve", async () => {
    stub({ "GET /institutions": list([]) });
    await mount();
    expect(host!.textContent).toContain(t.list.empty);
    expect(button(t.newInstitution)).toBeDefined();
    await audit();
  });

  it("greška: poruka, ništa se ne prikazuje kao prazno, i ponovni pokušaj čita ponovno", async () => {
    let fail = true;
    const calls = stub({ "GET /institutions": () => (fail ? Response.json({ error: "unavailable" }, { status: 503 }) : list([institution()])(undefined)) });
    await mount();
    expect(host!.textContent).toContain(t.unavailable);
    expect(host!.textContent).not.toContain(t.list.empty);
    await audit();
    fail = false;
    await click(button(t.retry));
    expect(calls.filter((c) => c.key === "GET /institutions")).toHaveLength(2);
    expect(host!.textContent).toContain("Ogledna ustanova");
  });

  it("odbijeno: kaže da nema prava i ne prikazuje ni popis ni gumb za unos", async () => {
    stub({ "GET /institutions": () => Response.json({ error: "forbidden" }, { status: 403 }) });
    await mount();
    expect(host!.textContent).toContain(t.denied);
    expect(host!.querySelector("[data-e2='institutions']")).toBeNull();
    expect(host!.textContent).not.toContain(t.newInstitution);
    await audit();
  });

  it("popis: stanje uvođenja po ustanovi, i zapisnik", async () => {
    stub({ "GET /institutions": list([institution(), institution({ slug: "druga", displayName: "Druga", administrators: 1, branded: true, createdAt: "2026-12-02T08:00:00.000Z" })], [event]) });
    await mount();
    const items = [...host!.querySelectorAll("[data-e2='institution']")];
    expect(items.map((i) => i.getAttribute("data-slug"))).toEqual(["druga", "ogledna"]);
    expect(items[0]!.textContent).toContain(t.onboarding.done);
    expect(items[1]!.textContent).toContain(t.onboarding.steps(1, 3));
    expect(items[1]!.textContent).toContain(t.onboarding.adminMissing);
    expect(host!.textContent).toContain("Ustanova unesena");
    await audit();
  });
});

describe("Ustanove: čarobnjak", () => {
  it("ne ide dalje s lošim podacima i kaže zašto", async () => {
    const calls = stub({ "GET /institutions": list([]) });
    await mount();
    await click(button(t.newInstitution));
    await type(t.wizard.data.slug, "A");
    await click(button(t.wizard.next));
    expect(host!.textContent).toContain(t.wizard.errors.slug);
    expect(host!.textContent).toContain(t.wizard.errors.displayName);
    expect(host!.textContent).toContain(t.wizard.errors.aaiHomeOrg);
    expect(host!.textContent).toContain(t.wizard.stepOf(1, 5, "Podaci"));
    await audit();
    expect(calls.every((c) => c.key === "GET /institutions")).toBe(true);
  });

  it("glavni tok: tri zapisa redom, svaki sa svojom referencom, pa popis se čita ponovno", async () => {
    let listed = list([]);
    const calls = stub({
      "GET /institutions": (b) => listed(b),
      "POST /institutions": () => { listed = list([institution({ slug: "nova-ustanova" })]); return Response.json({ slug: "nova-ustanova", created: true, createdAt: "2026-12-03T08:00:00.000Z" }); },
      "POST /institutions/nova-ustanova/administrators": () => Response.json({ slug: "nova-ustanova", userId: "00000000-0000-4000-8000-000000000001", appointed: true, appointedAt: "2026-12-03T08:00:01.000Z" }),
      "PUT /institutions/nova-ustanova/branding": () => Response.json({ shortLabel: "NOV", universityNameHr: null, universityNameEn: null, logo: null, sourceUrl: null, permissionNote: null, updatedAt: "2026-12-03T08:00:02.000Z" }),
    });
    await mount();
    await fillAll();
    expect(host!.textContent).toContain("Nova ustanova (nova-ustanova), nova.example.hr");
    await audit();
    await click(button(t.wizard.submit));
    expect(calls.filter((c) => c.key !== "GET /institutions").map((c) => c.key)).toEqual(["POST /institutions", "POST /institutions/nova-ustanova/administrators", "PUT /institutions/nova-ustanova/branding"]);
    const refs = calls.filter((c) => c.key !== "GET /institutions").map((c) => (c.body as { requestRef: string }).requestRef);
    expect(new Set(refs).size).toBe(3);
    expect(calls[1]!.body).toMatchObject({ slug: "nova-ustanova", studentSeats: 0, institutionAdminSeats: 1 });
    expect(host!.textContent).toContain(t.progress.allDone);
    expect(calls.filter((c) => c.key === "GET /institutions")).toHaveLength(2);
    expect(host!.querySelector("[data-e2='institution'][data-slug='nova-ustanova']")).not.toBeNull();
    await audit();
  });

  it("odbijeno imenovanje: prikazuje što jest a što nije zapisano, a ponovni pokušaj ne ponavlja zapisano", async () => {
    let appoint = 403;
    const calls = stub({
      "GET /institutions": list([]),
      "POST /institutions": () => Response.json({ slug: "nova-ustanova", created: true, createdAt: "2026-12-03T08:00:00.000Z" }),
      "POST /institutions/nova-ustanova/administrators": () => (appoint === 403 ? Response.json({ error: "forbidden" }, { status: 403 }) : Response.json({ slug: "nova-ustanova", userId: "00000000-0000-4000-8000-000000000001", appointed: true, appointedAt: "2026-12-03T08:00:01.000Z" })),
      "PUT /institutions/nova-ustanova/branding": () => Response.json({ shortLabel: "NOV", universityNameHr: null, universityNameEn: null, logo: null, sourceUrl: null, permissionNote: null, updatedAt: "2026-12-03T08:00:02.000Z" }),
    });
    await mount();
    await fillAll();
    await click(button(t.wizard.submit));
    const progress = host!.querySelector("[data-e2='institution-progress']")!;
    expect(progress.textContent).toContain(`${t.progress.created}: ${t.progress.done}`);
    expect(progress.textContent).toContain(`${t.progress.adminAppointed}: ${t.progress.failed}`);
    expect(progress.textContent).toContain(`${t.progress.brandingSet}: ${t.progress.pending}`);
    expect(progress.querySelector("[role='alert']")!.textContent).toContain(t.status.denied);
    expect(host!.textContent).not.toContain(t.progress.allDone);
    await audit();
    appoint = 200;
    const refBefore = (calls.find((c) => c.key.endsWith("/administrators"))!.body as { requestRef: string }).requestRef;
    await click(button(t.progress.retry));
    expect(calls.filter((c) => c.key === "POST /institutions")).toHaveLength(1);
    const appointCalls = calls.filter((c) => c.key.endsWith("/administrators"));
    expect(appointCalls).toHaveLength(2);
    expect((appointCalls[1]!.body as { requestRef: string }).requestRef).toBe(refBefore);
    expect(host!.textContent).toContain(t.progress.allDone);
  });

  it.each([["nepotvrđen", 503, t.progress.unconfirmed], ["odbijen", 403, t.progress.failed]] as const)("ustanova je unesena, upis administratora %s, a popis se ne pročita: ishod i unos ostaju, a nastavak šalje iste reference", async (_name, status, state) => {
    let listed = 200;
    let appoint: number = status;
    const calls = stub({
      "GET /institutions": () => (listed === 200 ? list([])(undefined) : Response.json({ error: "unavailable" }, { status: listed })),
      "POST /institutions": () => { listed = 503; return Response.json({ slug: "nova-ustanova", created: true, createdAt: "2026-12-03T08:00:00.000Z" }); },
      "POST /institutions/nova-ustanova/administrators": () => (appoint === 200 ? Response.json({ slug: "nova-ustanova", userId: "00000000-0000-4000-8000-000000000001", appointed: true, appointedAt: "2026-12-03T08:00:01.000Z" }) : Response.json({ error: "x" }, { status: appoint })),
      "PUT /institutions/nova-ustanova/branding": () => Response.json({ shortLabel: "NOV", universityNameHr: null, universityNameEn: null, logo: null, sourceUrl: null, permissionNote: null, updatedAt: "2026-12-03T08:00:02.000Z" }),
    });
    await mount();
    await fillAll();
    await click(button(t.wizard.submit));
    const progress = () => host!.querySelector("[data-e2='institution-progress']");
    expect(host!.textContent).toContain(t.unavailable);
    expect(progress()?.textContent).toContain(`${t.progress.created}: ${t.progress.done}`);
    expect(progress()!.textContent).toContain(`${t.progress.adminAppointed}: ${state}`);
    expect(document.activeElement).toBe(progress()!.querySelector("[role='alert']"));
    await audit();
    await click(button(t.retry));
    expect(progress()?.textContent).toContain(`${t.progress.created}: ${t.progress.done}`);
    appoint = 200;
    await click(button(t.progress.retry));
    expect(calls.filter((c) => c.key === "POST /institutions")).toHaveLength(1);
    const refs = calls.filter((c) => c.key.endsWith("/administrators")).map((c) => (c.body as { requestRef: string }).requestRef);
    expect(refs).toHaveLength(2);
    expect(refs[1]).toBe(refs[0]);
    expect(host!.textContent).toContain(t.progress.allDone);
  });

  it("oznaka već postoji s drugim podacima: 409 se kaže, ništa dalje se ne šalje", async () => {
    const calls = stub({ "GET /institutions": list([]), "POST /institutions": () => Response.json({ error: "conflict" }, { status: 409 }) });
    await mount();
    await fillAll();
    await click(button(t.wizard.submit));
    expect(host!.textContent).toContain(t.status.conflict);
    expect(calls.filter((c) => c.key !== "GET /institutions")).toHaveLength(1);
  });

  const appointed = () => Response.json({ slug: "nova-ustanova", userId: "00000000-0000-4000-8000-000000000001", appointed: true, appointedAt: "2026-12-03T08:00:01.000Z" });
  const branded = () => Response.json({ shortLabel: "NOV", universityNameHr: null, universityNameEn: null, logo: null, sourceUrl: null, permissionNote: null, updatedAt: "2026-12-03T08:00:02.000Z" });
  const created = (slug = "nova-ustanova") => Response.json({ slug, created: true, createdAt: "2026-12-03T08:00:00.000Z" });
  const refOf = (call: { body: unknown }) => (call.body as { requestRef: string }).requestRef;

  it("dok prvo slanje traje nema povratka na unos, a nastavak ide ustanovi iz poslanog zahtjeva", async () => {
    let answer!: (response: Response) => void;
    let appoint = 503;
    const calls = stub({
      "GET /institutions": list([]),
      "POST /institutions": () => new Promise<Response>((done) => { answer = done; }),
      "POST /institutions/nova-ustanova/administrators": () => (appoint === 200 ? appointed() : Response.json({ error: "x" }, { status: appoint })),
      "PUT /institutions/nova-ustanova/branding": branded,
    });
    await mount();
    await fillAll();
    // A click that was already on its way when the first request left.
    const back = button(t.wizard.back);
    await click(button(t.wizard.submit));
    expect(button(t.wizard.back)).toBeUndefined();
    await click(back);
    expect(host!.querySelectorAll("input")).toHaveLength(0);
    await act(async () => { answer(created()); });
    await settle();
    expect(button(t.wizard.back)).toBeUndefined();
    appoint = 200;
    await click(button(t.progress.retry));
    expect(calls.filter((c) => c.key !== "GET /institutions").map((c) => c.key)).toEqual([
      "POST /institutions", "POST /institutions/nova-ustanova/administrators", "POST /institutions/nova-ustanova/administrators", "PUT /institutions/nova-ustanova/branding",
    ]);
    expect(host!.textContent).toContain(t.progress.allDone);
  });

  it.each([[409, t.status.conflict], [422, t.status.invalid]] as const)("prvi korak odbijen (%i): unos se ispravlja i šalje kao nov zahtjev", async (status, message) => {
    let first = true;
    const calls = stub({
      "GET /institutions": list([]),
      "POST /institutions": () => { if (first) { first = false; return Response.json({ error: "x" }, { status }); } return created("druga-ustanova"); },
      "POST /institutions/druga-ustanova/administrators": () => Response.json({ slug: "druga-ustanova", userId: "00000000-0000-4000-8000-000000000001", appointed: true, appointedAt: "2026-12-03T08:00:01.000Z" }),
      "PUT /institutions/druga-ustanova/branding": branded,
    });
    await mount();
    await fillAll();
    await click(button(t.wizard.submit));
    expect(host!.textContent).toContain(message);
    for (let i = 0; i < 4; i += 1) await click(button(t.wizard.back));
    expect(field(t.wizard.data.slug).disabled).toBe(false);
    expect(field(t.wizard.data.slug).value).toBe("nova-ustanova");
    await audit();
    await type(t.wizard.data.slug, "druga-ustanova");
    for (let i = 0; i < 4; i += 1) await click(button(t.wizard.next));
    await click(button(t.progress.retry));
    const sent = calls.filter((c) => c.key === "POST /institutions");
    expect(sent.map((c) => (c.body as { slug: string }).slug)).toEqual(["nova-ustanova", "druga-ustanova"]);
    expect(refOf(sent[1]!)).not.toBe(refOf(sent[0]!));
    expect(host!.textContent).toContain(t.progress.allDone);
  });

  it("nepotvrđen prvi korak ostaje zaključan i kad je ponovno slanje odbijeno", async () => {
    let status = 503;
    const calls = stub({ "GET /institutions": list([]), "POST /institutions": () => Response.json({ error: "x" }, { status }) });
    await mount();
    await fillAll();
    await click(button(t.wizard.submit));
    expect(button(t.wizard.back)).toBeUndefined();
    status = 403;
    await click(button(t.progress.retry));
    await click(button(t.progress.retry));
    expect(button(t.wizard.back)).toBeUndefined();
    const refs = calls.filter((c) => c.key === "POST /institutions").map(refOf);
    expect(refs).toHaveLength(3);
    expect(new Set(refs).size).toBe(1);
  });

  it("odustajanje zatvara čarobnjak bez ijednog zapisa", async () => {
    const calls = stub({ "GET /institutions": list([]) });
    await mount();
    await click(button(t.newInstitution));
    await click(button(t.wizard.cancel));
    expect(host!.querySelector("[data-e2='institution-wizard']")).toBeNull();
    expect(calls).toHaveLength(1);
  });
});
