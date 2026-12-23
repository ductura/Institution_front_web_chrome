// @vitest-environment jsdom
// NF-O-PRIJAVE-WEB as it runs in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, PROBLEM_REPORTS, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { actionsHr } from "../../shared/actions/messages.hr";
import { problemReportsMessages as t } from "./messages.hr";
import ProblemReportsPage from "./ProblemReportsPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const report = (n: number, category: "technical" | "account" | "course", status: "received" | "resolved") => ({
  reference: `PR-00000000A${n}`, category, routedTo: category === "technical" ? "network_engineer" : category === "course" ? "course_teacher" : "institution_admin",
  courseId: null, description: `Ogledni opis ${n}`, route: null, appVersion: "1.2.3", browser: { family: "chromium", major: 130 }, syncState: null,
  createdAt: `2026-12-0${n}T09:00:00.000Z`, status, statusChangedAt: null, statusChangedByRole: null, statusChangedByMe: false,
});
const demo = { truncated: false, reports: [report(1, "technical", "received"), report(2, "account", "received"), report(3, "technical", "resolved")] };
const changed = { reference: "PR-00000000A2", status: "resolved", statusChangedAt: "2026-12-05T08:00:00.000Z" };
const resolved = { ...demo, reports: demo.reports.map((r) => (r.reference === changed.reference ? { ...r, ...changed } : r)) };
const incident = { incidentId: "0b0d7a52-1111-4222-8333-444455556666", institutionId: null, alarmId: null, state: "investigating", publicMessage: null, openedAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T09:00:00.000Z", resolvedAt: null };

/** Answers each request by method and path; records "METHOD path". */
function stub(handler: (key: string) => Response) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    const key = `${init?.method ?? "GET"} ${url.pathname}`;
    calls.push(key);
    return handler(key);
  });
  return calls;
}
async function mount() {
  const page = PAGES.find((p) => p.path === PROBLEM_REPORTS) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(ProblemReportsPage))); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });

const text = () => host!.textContent ?? "";
const cards = () => [...host!.querySelectorAll("li")].filter((li) => /^Prijava br\. \d+/.test(li.textContent ?? ""));
const rows = () => cards().length;
/** The number of one state, read from the one quiet counts line. */
const tile = (title: string) => new RegExp(`${title}: (\\d+)`).exec(host!.querySelector("[data-e2=report-counts]")?.textContent ?? "")?.[1];
const button = (label: string) => [...host!.querySelectorAll("button")].filter((b) => b.textContent?.includes(label));
const selects = () => [...host!.querySelectorAll("select")];
const choose = async (select: HTMLSelectElement, value: string) => { await act(async () => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); }); };
const audit = async () => { const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } }); expect(r.violations.map((v) => v.id)).toEqual([]); };
const click = async (label: string) => { await act(async () => { button(label)[0]!.click(); }); await settle(); };
/** Opens the question and confirms it. */
const escalate = async () => { await click(t.escalate); await click(t.confirmConfirm); };
const ok = (key: string) => key.startsWith("GET") ? Response.json(demo) : Response.json(incident);

describe("Prijave problema: pretinac operatera", () => {
  it("čita jednom; filtri vrste i stanja sužavaju bez novog zahtjeva; axe bez nalaza", async () => {
    const calls = stub(ok);
    await mount();
    expect(rows()).toBe(3);
    expect(tile(t.tileTitles.received)).toBe("2");
    expect(tile(t.tileTitles.resolved)).toBe("1");
    const routing = host!.querySelector("details")!;
    expect(routing.open).toBe(false);
    expect(routing.querySelector("summary")!.textContent).toBe(t.routingTitle);
    const [category, state] = selects();
    await choose(category!, "technical");
    expect(rows()).toBe(2);
    await choose(state!, "resolved");
    expect(rows()).toBe(1);
    expect(text()).toContain("Prikazano 1 od 3");
    await choose(category!, "course");
    expect(rows()).toBe(0);
    expect(text()).toContain(t.filteredEmptyTitle);
    expect(calls).toEqual(["GET /api/v1/problem-reports"]);
    await choose(category!, "technical");
    await audit();
  });

  it("eskalacija šalje incident, javlja ishod, a stanje prijave ostaje; riješena prijava nema gumb", async () => {
    const calls = stub(ok);
    await mount();
    expect(button(t.escalate)).toHaveLength(2);
    await click(t.escalate);
    expect(calls).toEqual(["GET /api/v1/problem-reports"]);
    expect(text()).toContain(t.confirmTitle);
    await click(actionsHr.cancel);
    expect(calls).toEqual(["GET /api/v1/problem-reports"]);
    await escalate();
    expect(calls).toEqual(["GET /api/v1/problem-reports", "POST /api/v1/ops/incidents", "GET /api/v1/problem-reports"]);
    expect(text()).toContain("je eskalirana u incident");
    expect(document.activeElement?.textContent).toContain("je eskalirana u incident");
    expect(rows()).toBe(3);
    expect(button(t.escalate)).toHaveLength(2);
  });

  it("odbijena i neuspjela eskalacija ne javljaju uspjeh", async () => {
    stub((key) => key.startsWith("GET") ? Response.json(demo) : Response.json({}, { status: 403 }));
    await mount();
    await escalate();
    expect(host!.querySelector("dialog[open] [role='alert']")?.textContent).toContain(actionsHr.refused.denied);
    expect(text()).not.toContain("je eskalirana");
    act(() => root?.unmount()); host?.remove(); vi.unstubAllGlobals();
    stub((key) => key.startsWith("GET") ? Response.json(demo) : new Response("{}", { status: 500 }));
    await mount();
    await escalate();
    expect(host!.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement?.textContent).toContain("Prije ponovnog pokušaja provjerite popis incidenata u alarmima.");
    expect(text()).not.toContain("je eskalirana");
    expect(text()).not.toContain("nije otvoren");
  });

  it("nepoznat ishod promjene stanja ne tvrdi da promjene nema; poruka dobiva fokus", async () => {
    stub((key) => key.startsWith("GET") ? Response.json(demo) : Response.json({ error: "unavailable" }, { status: 503 }));
    await mount();
    await click(t.markResolved);
    expect(text()).toContain(actionsHr.unconfirmed);
    expect(text()).not.toContain("nije upisana");
    expect(text()).not.toContain("je promijenjeno");
    expect(document.activeElement?.querySelector("[role='status']")?.textContent).toBe(actionsHr.unconfirmed);
    expect(button(t.markResolved)).toHaveLength(2);
  });

  it("kad prijave više nema, a popis se ne učita, ostaju ishod i popis", async () => {
    let reads = 0;
    stub((key) => key.startsWith("GET")
      ? (reads++ === 1 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json(demo))
      : Response.json({ error: "not_found" }, { status: 404 }));
    await mount();
    await click(t.markResolved);
    expect(text()).toContain("više ne postoji");
    expect(text()).not.toContain(actionsHr.reloaded);
    expect(rows()).toBe(3);
    expect(text()).toContain(actionsHr.stale);
    await click(actionsHr.reload);
    expect(text()).not.toContain(actionsHr.stale);
    expect(rows()).toBe(3);
  });

  it("nepoznat ishod eskalacije ne tvrdi da incident nije otvoren", async () => {
    stub((key) => key.startsWith("GET") ? Response.json(demo) : new Response("{}", { status: 500 }));
    await mount();
    await escalate();
    expect(text()).toContain("Nije potvrđeno je li incident");
    expect(text()).not.toContain("nije otvoren");
    expect(text()).not.toContain("je eskalirana");
  });

  it("odbijanje nakon izgubljenog odgovora ne tvrdi da incident nije otvoren", async () => {
    const lone = { truncated: false, reports: [report(4, "technical", "received")] };
    let writes = 0;
    stub((key) => key.startsWith("GET") ? Response.json(lone) : new Response("{}", { status: ++writes === 1 ? 503 : 422 }));
    await mount();
    await escalate();
    await escalate();
    expect(writes).toBe(2);
    expect(text()).toContain(actionsHr.afterUnknown.other);
    expect(text()).not.toContain("nije otvoren");
  });

  it("promjena stanja pokazuje novo stanje tek nakon odgovora", async () => {
    let written = false;
    stub((key) => {
      if (key.startsWith("GET")) return Response.json(written ? resolved : demo);
      written = true;
      return Response.json(changed);
    });
    await mount();
    expect(button(t.markResolved)).toHaveLength(2);
    await act(async () => { button(t.markResolved)[0]!.click(); });
    await settle();
    expect(text()).toContain("je promijenjeno");
    expect(button(t.markResolved)).toHaveLength(1);
    expect(tile(t.tileTitles.received)).toBe("1");
    expect(tile(t.tileTitles.resolved)).toBe("2");
  });

  it("redak nosi stanje riječju, a opis je čisti tekst; kraćeni popis to kaže i u retku brojeva", async () => {
    stub(() => Response.json({ truncated: true, reports: [{ ...report(1, "course", "received"), description: "<img src=x> prvi redak\ndrugi" }] }));
    await mount();
    const [card] = cards();
    expect(card!.textContent).toContain(t.stateNames.received);
    expect(card!.textContent).toContain("<img src=x> prvi redak\ndrugi");
    expect(card!.querySelector("img")).toBeNull();
    expect(host!.textContent).toContain(t.tileTruncated);
    await audit();
  });

  it("promjena uspije, a popis se ne osvježi: ishod ostaje, ista promjena se ne nudi ponovno dok popis nije svjež", async () => {
    let reads = 0;
    const calls = stub((key) => {
      if (!key.startsWith("GET")) return Response.json(changed);
      reads += 1;
      return reads === 1 ? Response.json(demo) : reads === 2 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json(resolved);
    });
    await mount();
    await click(t.markResolved);
    expect(text()).toContain("je promijenjeno");
    expect(text()).toContain(actionsHr.stale);
    expect(rows()).toBe(3);
    expect(button(t.markResolved)).toHaveLength(1);
    expect(button(t.markReceived)).toHaveLength(1);
    await click(actionsHr.reload);
    expect(button(t.markResolved)).toHaveLength(1);
    expect(button(t.markReceived)).toHaveLength(2);
    expect(calls.filter((key) => key.startsWith("POST"))).toHaveLength(1);
  });

  it("403 zbog drugog koraka ne govori da nema prava, ni za promjenu ni za eskalaciju", async () => {
    // A report of its own: no other test left an escalation of it unknown.
    const own = { truncated: false, reports: [report(5, "technical", "received")] };
    stub((key) => key.startsWith("GET") ? Response.json(own) : Response.json({ error: "forbidden", reason: "second_factor_required" }, { status: 403 }));
    await mount();
    await click(t.markResolved);
    expect(text()).toContain(actionsHr.refused.secondFactor);
    await escalate();
    expect(host!.querySelector("dialog[open] [role='alert']")?.textContent).toContain(actionsHr.refused.secondFactor);
    expect(text()).not.toContain("Nemate");
  });

  it("stanja: učitavanje, prazno, greška i odbijeno nisu isto što i 'nema podataka'", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    await mount();
    expect(host!.querySelector("[aria-busy='true']")).not.toBeNull();
    act(() => root?.unmount()); host?.remove(); vi.unstubAllGlobals();
    stub(() => Response.json({ reports: [], truncated: false }));
    await mount();
    expect(text()).toContain(t.emptyTitle);
    expect(selects()).toHaveLength(0);
    act(() => root?.unmount()); host?.remove(); vi.unstubAllGlobals();
    stub(() => new Response("{}", { status: 503 }));
    await mount();
    expect(text()).toContain(t.unavailable);
    expect(text()).not.toContain(t.emptyTitle);
    act(() => root?.unmount()); host?.remove(); vi.unstubAllGlobals();
    stub(() => Response.json({}, { status: 403 }));
    await mount();
    expect(text()).toContain(t.denied);
    expect(text()).not.toContain(t.emptyTitle);
    expect(rows()).toBe(0);
    await audit();
  });
});

