// @vitest-environment jsdom
// NF-N-ISVU-OCJ-WEB in the browser: react-dom/client over a stubbed fetch with invented answers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import IsvuGradesRoute from "./IsvuGradesRoute";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const COURSE = "5b1f2c3d-0000-4000-8000-000000000001";
const EXPORT = "5b1f2c3d-0000-4000-8000-000000000002";
const S1 = "5b1f2c3d-0000-4000-8000-0000000000a1";
const S2 = "5b1f2c3d-0000-4000-8000-0000000000a2";
const S3 = "5b1f2c3d-0000-4000-8000-0000000000a3";
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
type Call = { method: string; path: string; body: string };
type Handler = (call: Call) => Response | undefined;

const person = (id: string, givenName: string, familyName: string) => ({ studentId: id, givenName, familyName, groupName: null, assignments: [] });
// Deliberately not alphabetical: Žuta, Babić, Čular.
const roster = { students: [person(S3, "Ana", "Žuta"), person(S1, "Ivo", "Babić"), person(S2, "Eva", "Čular")] };
const preview = {
  exportId: EXPORT, mode: "mock", expiresAt: "2026-12-20T10:00:00.000Z", counts: { ready: 1, notEnrolled: 1 },
  rows: [{ studentId: S3, grade: 5, rowStatus: "ready" }, { studentId: S1, grade: 2, rowStatus: "not_enrolled" }],
};
const confirmed = { sent: 1, mode: "mock", confirmedAt: "2026-12-19T10:00:00.000Z", replayed: false };

function stub(handler: Handler) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const r = input instanceof Request ? input : new Request(String(input), init);
    const call = { method: r.method, path: new URL(r.url, "http://localhost").pathname, body: r.method === "GET" ? "" : await r.clone().text() };
    calls.push(call);
    const own = handler(call);
    if (own) return own;
    if (call.path.endsWith("/students")) return Response.json(roster);
    return Response.json({ code: "not_found" }, { status: 404 });
  });
  return calls;
}
async function mount() {
  const page = PAGES.find((p) => p.path === "/nastavnik/moji-kolegiji/[courseId]/izvoz-ocjena-u-isvu") as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext, { value: { base: "/aplikacija", page, role: "teacher", institution: null } }, createElement(IsvuGradesRoute, { courseId: COURSE }))); });
  await settle(); await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const text = () => host!.textContent ?? "";
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;
const click = async (label: string) => { await act(async () => { button(label)!.click(); }); await settle(); };
const type = async (name: string, value: string) => {
  const el = host!.querySelector(`input[name="${name}"]`) as HTMLInputElement;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => { set.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
};
const isPreview = (c: Call) => c.path.endsWith("/isvu-grades/preview");
const isConfirm = (c: Call) => c.path.endsWith("/confirm");
const fill = async () => { await type("sourceKey", "K1"); await type(`grade-${S3}`, "5"); await type(`grade-${S1}`, "2"); };

describe("Izvoz ocjena u ISVU", () => {
  it("lists the students alphabetically, with the heading and the trial notice", async () => {
    stub(() => undefined);
    await mount();
    expect(host!.querySelector("h1")?.textContent).toBe("Izvoz ocjena u ISVU (probni izvor)");
    expect(text()).toContain("Probni izvor, ogledni podaci");
    const names = [...host!.querySelectorAll("tbody th")].map((n) => n.textContent);
    expect(names).toEqual(["Babić Ivo", "Čular Eva", "Žuta Ana"]);
  });

  it("sends nothing before the confirmation: a preview posts only the typed grades, blanks dropped", async () => {
    const calls = stub((c) => (isPreview(c) ? Response.json(preview) : undefined));
    await mount();
    await fill();
    await click("Pregledaj izvoz");
    expect(calls.filter(isConfirm)).toHaveLength(0);
    const sent = JSON.parse(calls.find(isPreview)!.body);
    expect(sent).toEqual({ sourceCourseKey: "K1", grades: [{ studentId: S1, grade: 2 }, { studentId: S3, grade: 5 }] /* alphabetical: Babić, Žuta */ });
    expect(text()).toContain("Spremno za slanje: 1. Nije upisano u izvoru: 1.");
    expect(text()).not.toMatch(/prosjek|zbroj/i);
    expect(button("Potvrdi i pošalji")).toBeDefined();
  });

  it("confirms through the dialog sentence and shows the server's count", async () => {
    const calls = stub((c) => (isPreview(c) ? Response.json(preview) : isConfirm(c) ? Response.json(confirmed) : undefined));
    await mount();
    await fill();
    await click("Pregledaj izvoz");
    await click("Potvrdi i pošalji");
    expect(document.querySelector("dialog")?.textContent).toContain("Potvrđujem da su ove ocjene moje");
    expect(calls.filter(isConfirm)).toHaveLength(0);
    const dialogButton = [...document.querySelectorAll("dialog button")].find((b) => b.textContent === "Potvrdi i pošalji") as HTMLButtonElement;
    await act(async () => { dialogButton.click(); }); await settle();
    expect(calls.filter(isConfirm)).toHaveLength(1);
    expect(text()).toContain("Poslano ocjena: 1");
  });

  it("repeats the same request key after an unclear answer", async () => {
    let n = 0;
    const calls = stub((c) => (isPreview(c) ? Response.json(preview) : isConfirm(c) ? (++n === 1 ? new Response("", { status: 502 }) : Response.json({ ...confirmed, replayed: true })) : undefined));
    await mount();
    await fill();
    await click("Pregledaj izvoz");
    await click("Potvrdi i pošalji");
    const inDialog = () => [...document.querySelectorAll("dialog button")].find((b) => b.textContent === "Potvrdi i pošalji") as HTMLButtonElement;
    await act(async () => { inDialog().click(); }); await settle();
    expect(document.querySelector("dialog")?.textContent).toContain("Slanje nije potvrđeno");
    await act(async () => { inDialog().click(); }); await settle();
    const keys = calls.filter(isConfirm).map((c) => JSON.parse(c.body).requestKey);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(text()).toContain("Ovaj izvoz već je potvrđen.");
  });

  it("blocks the preview on an invalid grade, a missing key or no grades, with no call", async () => {
    const calls = stub(() => undefined);
    await mount();
    await click("Pregledaj izvoz");
    expect(text()).toContain("Upišite šifru kolegija u izvoru.");
    await type("sourceKey", "K1");
    await click("Pregledaj izvoz");
    expect(text()).toContain("Nijedna ocjena nije upisana");
    await type(`grade-${S1}`, "7");
    await click("Pregledaj izvoz");
    expect(text()).toContain("Neke ocjene nisu ispravne");
    expect(calls.some(isPreview)).toBe(false);
  });

  it("asks for a new preview after an edit and after expiry (410), and shows the state texts", async () => {
    stub((c) => (isPreview(c) ? Response.json(preview) : isConfirm(c) ? Response.json({ code: "import_expired" }, { status: 410 }) : undefined));
    await mount();
    await fill();
    await click("Pregledaj izvoz");
    await type(`grade-${S1}`, "3");
    expect(text()).toContain("napravite novi pregled prije slanja");
    expect(button("Potvrdi i pošalji")).toBeUndefined();
    await click("Pregledaj izvoz");
    await click("Potvrdi i pošalji");
    const inDialog = [...document.querySelectorAll("dialog button")].find((b) => b.textContent === "Potvrdi i pošalji") as HTMLButtonElement;
    await act(async () => { inDialog.click(); }); await settle();
    expect(text()).toContain("Pregled je istekao.");
    expect(button("Napravi novi pregled")).toBeDefined();
  });

  it.each([
    [{ students: [] }, 200, "Kolegij još nema studenata."],
    [{ code: "forbidden" }, 404, "Nemate ovlasti za izvoz ocjena na ovom kolegiju."],
    [{ code: "unavailable" }, 503, "Čitanje nije uspjelo. Pokušajte ponovno."],
  ])("the read %# shows its own state, never a list", async (body, status, expected) => {
    stub((c) => (c.path.endsWith("/students") ? Response.json(body, { status }) : undefined));
    await mount();
    expect(text()).toContain(expected);
    expect(host!.querySelector("tbody")).toBeNull();
  });

  it("shows 'disabled' when the source is off", async () => {
    stub((c) => (isPreview(c) ? Response.json({ code: "disabled" }, { status: 503 }) : undefined));
    await mount();
    await fill();
    await click("Pregledaj izvoz");
    expect(text()).toContain("Izvor nije uključen za ovu ustanovu.");
  });
});
