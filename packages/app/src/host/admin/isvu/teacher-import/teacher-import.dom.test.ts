// @vitest-environment jsdom
// NF-A-UVOZ-NASTAVNIKA-WEB in the browser: the teacher import over a stubbed fetch with invented answers.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../../routes";
import { HostContext } from "../../../context";
import TeacherImportRoute from "./routes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/api", async (original) => ({ ...(await original<typeof import("@/client/api")>()), goToSignIn: vi.fn() }));

const IMPORT = "5b1f2c3d-0000-4000-8000-000000000003";
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
type Call = { method: string; path: string; body: string };
type Handler = (call: Call) => Response | undefined;

const row = (line: number, status: string, reason: string | null, id: string) => ({ line, identifier: id, givenName: "Ana", familyName: `Ogledna${line}`, status, reason });
const preview = (rows: unknown[], counts = { new: 1, alreadyImported: 1, unsuitable: 1 }) => ({ importId: IMPORT, expiresAt: "2099-01-01T10:00:00.000Z", counts, rows });
const mixed = preview([row(2, "new", null, "a@aai-test.hr"), row(3, "already_imported", null, "b@aai-test.hr"), row(4, "unsuitable", "invalid_identifier", "pogresan")]);
const CSV = "identifikator,ime,prezime\na@aai-test.hr,Ana,Ogledna2\n";
const SENT = "identifikator;ime;prezime\na@aai-test.hr;Ana;Ogledna2\n";
const isPreview = (c: Call) => c.path === "/api/v1/institution/admin/teacher-imports";
const isConfirm = (c: Call) => c.path === `/api/v1/institution/admin/teacher-imports/${IMPORT}/confirm`;

function stub(handler: Handler) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const r = input instanceof Request ? input : new Request(String(input), init);
    const call = { method: r.method, path: new URL(r.url, "http://localhost").pathname, body: await r.clone().text() };
    calls.push(call);
    return handler(call) ?? Response.json({ error: "not_found" }, { status: 404 });
  });
  return calls;
}
async function mount() {
  const page = PAGES.find((p) => p.path === "/ustanova/uvoz-nastavnika") as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(TeacherImportRoute))); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const text = () => host!.textContent ?? "";
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;
const click = async (label: string) => { await act(async () => { button(label)!.click(); }); await settle(); };
const paste = async (value: string) => {
  const t = host!.querySelector('textarea[name="teacher-csv"]') as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(t, value);
    t.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe("Uvoz nastavnika", () => {
  it("shows the heading and sends nothing before the click", async () => {
    const calls = stub(() => undefined);
    await mount();
    expect(host!.querySelector("h1")?.textContent).toBe("Uvoz nastavnika");
    await paste(CSV);
    expect(calls).toHaveLength(0);
  });

  it("the preview sends the three columns, imports nobody and shows new, existing and refused rows with a reason", async () => {
    const calls = stub((c) => (isPreview(c) ? Response.json(mixed) : undefined));
    await mount(); await paste(CSV); await click("Pregledaj popis");
    expect(JSON.parse(calls.find(isPreview)!.body)).toEqual({ csv: SENT });
    expect(text()).toContain("Novi: 1");
    expect(text()).toContain("Već uvezeni: 1");
    expect(text()).toContain("Neodgovarajući: 1");
    expect(text()).toContain("Identifikator nije valjan.");
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(3);
    await click("Potvrdi uvoz…");
    expect(calls.some(isConfirm)).toBe(false); // the dialog alone imports nobody
  });

  it("empty state: a preview without rows says so and offers no confirmation", async () => {
    stub((c) => (isPreview(c) ? Response.json(preview([], { new: 0, alreadyImported: 0, unsuitable: 0 })) : undefined));
    await mount(); await paste(CSV); await click("Pregledaj popis");
    expect(text()).toContain("Popis nema nijednog retka za pregled.");
    expect(button("Potvrdi uvoz…")).toBeUndefined();
  });

  it("a list without a new teacher offers no confirmation", async () => {
    stub((c) => (isPreview(c) ? Response.json(preview([row(2, "already_imported", null, "b@aai-test.hr")], { new: 0, alreadyImported: 1, unsuitable: 0 })) : undefined));
    await mount(); await paste(CSV); await click("Pregledaj popis");
    expect(text()).toContain("Nema novih nastavnika za uvoz.");
    expect(button("Potvrdi uvoz…")).toBeUndefined();
  });

  it("loading state: the button is busy while the server answers", async () => {
    let finish: (r: Response) => void = () => undefined;
    stub((c) => (isPreview(c) ? (new Promise<Response>((done) => { finish = done; }) as unknown as Response) : undefined));
    await mount(); await paste(CSV);
    await act(async () => { button("Pregledaj popis")!.click(); });
    expect(text()).toContain("Pregled u tijeku…");
    await act(async () => { finish(Response.json(mixed)); });
    await settle();
    expect(text()).toContain("Pregled uvoza");
  });

  it("rejected state: a refused list (422) says why and shows no table", async () => {
    stub((c) => (isPreview(c) ? Response.json({ error: "roster_columns_missing" }, { status: 422 }) : undefined));
    await mount(); await paste(CSV); await click("Pregledaj popis");
    expect(text()).toContain("U popisu nedostaju obavezni stupci");
    expect(host!.querySelector("table")).toBeNull();
  });

  it("a list without the columns is refused in the browser and nothing is sent", async () => {
    const calls = stub(() => undefined);
    await mount(); await paste("a;b\n1;2\n"); await click("Pregledaj popis");
    expect(text()).toContain("U popisu nedostaju obavezni stupci");
    expect(calls).toHaveLength(0);
  });

  it("error state: a server error is not an empty list, and it can be tried again", async () => {
    let n = 0;
    stub((c) => (isPreview(c) ? (++n === 1 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json(mixed)) : undefined));
    await mount(); await paste(CSV); await click("Pregledaj popis");
    expect(text()).toContain("Pregled trenutačno nije dostupan.");
    expect(text()).not.toContain("Nema novih nastavnika");
    await click("Pokušaj ponovno");
    expect(text()).toContain("Novi: 1");
  });

  it("403 shows the shared denial, not an error of the list", async () => {
    stub((c) => (isPreview(c) ? Response.json({ error: "forbidden" }, { status: 403 }) : undefined));
    await mount(); await paste(CSV); await click("Pregledaj popis");
    expect(host!.querySelector("h1")?.textContent).not.toBe("Uvoz nastavnika");
    expect(host!.querySelector("table")).toBeNull();
  });

  it("the confirmation imports once and then links to the confirmation of the roles", async () => {
    const calls = stub((c) => (isPreview(c) ? Response.json(mixed) : isConfirm(c) ? Response.json({ imported: 1, alreadyImported: 1, alreadyConfirmed: false }) : undefined));
    await mount(); await paste(CSV); await click("Pregledaj popis"); await click("Potvrdi uvoz…");
    expect(text()).toContain("Uvozi se nastavnika: 1.");
    await click("Potvrdi uvoz");
    expect(calls.filter(isConfirm)).toHaveLength(1);
    expect(text()).toContain("Uvezeno: 1");
    expect(text()).toContain("Već uvezeno: 1");
    expect(host!.querySelector("table")).toBeNull();
    const link = [...host!.querySelectorAll("a")].find((a) => a.textContent === "Potvrdi uloge nastavnika");
    expect(link?.getAttribute("href")).toBe("/aplikacija/ustanova/korisnici");
  });

  it("a failed confirmation keeps the preview; an expired one (410) asks for a new preview", async () => {
    let status = 503;
    stub((c) => (isPreview(c) ? Response.json(mixed) : isConfirm(c) ? Response.json({ error: status === 410 ? "import_expired" : "unavailable" }, { status }) : undefined));
    await mount(); await paste(CSV); await click("Pregledaj popis"); await click("Potvrdi uvoz…"); await click("Potvrdi uvoz");
    expect(text()).toContain("Uvoz nije uspio. Pregled je ostao");
    expect(host!.querySelector("table")).not.toBeNull();
    status = 410;
    await click("Potvrdi uvoz");
    expect(text()).toContain("Pregled je istekao.");
    expect(host!.querySelector("table")).toBeNull();
    expect(button("Novi pregled")).toBeDefined();
  });

  it("an edited list drops the old preview", async () => {
    stub((c) => (isPreview(c) ? Response.json(mixed) : undefined));
    await mount(); await paste(CSV); await click("Pregledaj popis");
    expect(host!.querySelector("table")).not.toBeNull();
    await paste(CSV + "b@aai-test.hr,Ivo,Test\n");
    expect(host!.querySelector("table")).toBeNull();
  });
});
