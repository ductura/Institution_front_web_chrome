// @vitest-environment jsdom
// ARH-D1 in the browser: react-dom/client over a stubbed fetch with invented people and answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { goToSignIn } from "@/client/api";

import { dateOf } from "../views";
import { AppointmentsPanel } from "./AppointmentsPanel";
import { appointmentMessages as t } from "./messages.hr";

vi.mock("@/client/api", async (original) => ({ ...(await original<typeof import("@/client/api")>()), goToSignIn: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const ADMIN = "11111111-1111-4111-8111-111111111111";
const ENGINEER = "22222222-2222-4222-8222-222222222222";
const TEACHER = "33333333-3333-4333-8333-333333333333";
const OTHER = "44444444-4444-4444-8444-444444444444";
const NAMELESS = "55555555-5555-4555-8555-555555555555";
const AT = "2026-12-01T10:00:00.000Z";
const ana = { givenName: "Ana", familyName: "Ogledna" };
const ivo = { givenName: "Ivo", familyName: "Primjer" };
const eva = { givenName: "Eva", familyName: "Zamišljena" };
const ENTRIES = { entries: [
  { personId: ADMIN, name: ana, role: "admin", grantedAt: AT, grantedBy: null },
  { personId: ENGINEER, name: ivo, role: "network_engineer", grantedAt: AT, grantedBy: { personId: ADMIN, name: ana } },
  { personId: TEACHER, name: eva, role: "teacher", grantedAt: AT, grantedBy: null },
] };
const person = (personId: string, name: typeof ana | null, roles: string[]) => ({ personId, name, roles, state: "active", lastSignInAt: null });
const USERS = { users: [person(TEACHER, eva, ["teacher"]), person(ENGINEER, ivo, ["teacher"])], page: 1, total: 2 };
const factor = (over: Record<string, unknown> = {}) => ({ required: true, totp: "active", webauthn: false, confirmed: false, recoveryCodesLeft: 5, locked: false, ...over });

let root: Root | undefined;
let host: HTMLElement;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; root = undefined; vi.unstubAllGlobals(); vi.mocked(goToSignIn).mockClear(); });

type Answer = Response | Promise<Response> | undefined;
/** Mounts the panel over the usual server; `extra` answers first. Records what was written. */
async function mount(extra: (path: string, method: string, query: URLSearchParams) => Answer = () => undefined) {
  const writes: { path: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const { pathname: path, searchParams } = new URL(req.url, "http://localhost");
    const body = await req.text();
    if (req.method === "POST" && path.includes("/admin/people/")) writes.push({ path, body: JSON.parse(body) });
    const own = extra(path, req.method, searchParams);
    if (own !== undefined) return own;
    if (path.endsWith("/institution/admin/appointments")) return Response.json(ENTRIES);
    if (path.endsWith("/auth/second-factor")) return Response.json(factor({ confirmed: true }));
    if (path.endsWith("-appointment")) return Response.json({ appointed: true });
    if (path.endsWith("-revocation")) return Response.json({ revoked: true });
    return Response.json(USERS);
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(AppointmentsPanel)); });
  await settle();
  await settle();
  return writes;
}
const buttons = (scope: ParentNode = host) => [...scope.querySelectorAll("button")];
const click = async (label: string, scope?: ParentNode) => {
  const found = buttons(scope).find((b) => b.textContent === label || b.getAttribute("aria-label") === label);
  expect(found, label).toBeDefined();
  await act(async () => { found!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  await settle();
  await settle();
};
const dialog = () => host.querySelector("dialog[open]")!;
const text = () => host.textContent ?? "";
const personSelect = () => [...dialog().querySelectorAll("select")][1]!;
const choose = (id: string) => act(async () => { personSelect().value = id; personSelect().dispatchEvent(new Event("change", { bubbles: true })); });
const violations = async () => (await axe.run(host, { rules: { "color-contrast": { enabled: false } } })).violations;
/** The code dialog is the one with a form; the appointment dialog under it has none. */
const enterCode = async () => {
  const input = host.querySelector<HTMLInputElement>("dialog[open] form input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "123456");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await settle();
  await settle();
};
const IVO = `Ivo Primjer (${t.grantedDetail.replace("{date}", dateOf(AT))})`;
const revokeIvo = t.revokeFor.replace("{name}", "Ivo Primjer");

describe("administrators and network engineers", () => {
  it("lists both offices without teachers and offers revocation only for the engineer", async () => {
    await mount();
    const titles = [...host.querySelectorAll("li")].map((li) => li.textContent);
    expect(titles).toHaveLength(2);
    expect(titles[0]).toContain(t.role.admin);
    expect(titles[1]).toContain(t.role.network_engineer);
    expect(buttons().filter((b) => b.textContent === t.revoke && b.closest("li") !== null)).toHaveLength(1);
    expect(await violations()).toEqual([]);
  });

  it.each([["appointAdmin", "admin-appointment"], ["appointEngineer", "network-engineer-appointment"]] as const)(
    "%s sends nothing before a person is chosen and confirmed", async (action, route) => {
      const writes = await mount();
      await click(t[action]);
      expect(dialog().textContent).toContain(t.dialog[action].note);
      expect(await violations()).toEqual([]);
      await click(t[action], dialog());
      expect(dialog().textContent).toContain(t.picker.required);
      expect(writes).toEqual([]);
      await choose(TEACHER);
      expect(writes).toEqual([]);
      await click(t[action], dialog());
      expect(writes).toEqual([{ path: `/api/v1/institution/admin/people/${TEACHER}/${route}`, body: {} }]);
      expect(text()).toContain(t.done[action].replace("{name}", "Eva Zamišljena (nastavnik)"));
    });

  it("does not offer a person who already holds the office", async () => {
    await mount();
    await click(t.appointEngineer);
    expect([...personSelect().options].map((o) => o.value)).toEqual(expect.arrayContaining([TEACHER]));
    expect([...personSelect().options].map((o) => o.value)).not.toContain(ENGINEER);
  });

  it("shows the roles beside the name, in the list and in what was done", async () => {
    await mount((path) => (path.endsWith("/users") ? Response.json({ users: [person(TEACHER, eva, ["teacher"]), person(OTHER, eva, ["student", "teacher"])], page: 1, total: 2 }) : undefined));
    await click(t.appointEngineer);
    const labels = [...personSelect().options].map((o) => o.textContent);
    expect(labels).toEqual(expect.arrayContaining([expect.stringMatching(/^Eva Zamišljena \(nastavnik\)$/u), expect.stringMatching(/^Eva Zamišljena \(.+, .+\)$/u)]));
    expect(dialog().textContent).not.toContain(t.picker.blocked);
  });

  it("shows people who cannot be told apart, with the reason, but does not let them be chosen", async () => {
    await mount((path) => (path.endsWith("/users")
      ? Response.json({ users: [person(TEACHER, eva, ["teacher"]), person(OTHER, eva, ["teacher"]), person(NAMELESS, null, ["teacher"]), person(ADMIN, ana, ["teacher"])], page: 1, total: 4 })
      : undefined));
    await click(t.appointEngineer);
    expect([...personSelect().options].map((o) => o.value).filter((value) => value !== "")).toEqual([ADMIN]);
    const shown = [...dialog().querySelectorAll("li")].map((li) => li.textContent);
    expect(shown).toHaveLength(2);
    expect(shown[0]).toContain("Eva Zamišljena (nastavnik)");
    expect(shown[0]).toContain(t.picker.reason.twin);
    expect(shown[0]).toContain(t.picker.count.replace("{count}", "2"));
    expect(shown[1]).toContain(t.unnamed);
    expect(shown[1]).toContain(t.picker.reason.nameless);
    expect(await violations()).toEqual([]);
  });

  const offered = () => [...personSelect().options].map((o) => o.value).filter((value) => value !== "");
  const idOf = (n: number) => `66666666-6666-4666-8666-${String(n).padStart(12, "0")}`;
  const crowd = Array.from({ length: 99 }, (_, n) => person(idOf(n), { givenName: "Osoba", familyName: `Broj${n}` }, ["teacher"]));
  const firstPage = [person(TEACHER, eva, ["teacher"]), ...crowd];

  it("offers nobody until the last page is read, and then finds the same name on it", async () => {
    let answer: (response: Response) => void = () => undefined;
    await mount((path, _method, query) => {
      if (!path.endsWith("/users")) return undefined;
      return query.get("page") === "1" ? Response.json({ users: firstPage, page: 1, total: 102 }) : new Promise((done) => { answer = done; });
    });
    await click(t.appointAdmin);
    expect(offered()).toEqual([]);
    expect(dialog().textContent).toContain(t.picker.progress.replace("{loaded}", "100").replace("{total}", "102"));
    expect(dialog().textContent).not.toContain(t.picker.none);
    expect(await violations()).toEqual([]);
    await act(async () => { answer(Response.json({ users: [person(OTHER, eva, ["teacher"]), person(idOf(99), ana, ["teacher"])], page: 2, total: 102 })); });
    await settle();
    expect(offered()).toHaveLength(100);
    expect(offered()).toContain(idOf(99));
    expect(offered()).not.toContain(TEACHER);
    expect(offered()).not.toContain(OTHER);
    expect(dialog().textContent).toContain(t.picker.reason.twin);
  });

  it("says that there are too many requests, keeps the read pages and offers no one until the rest is read", async () => {
    let limited = true;
    const pages: string[] = [];
    await mount((path, _method, query) => {
      if (!path.endsWith("/users")) return undefined;
      const page = query.get("page") ?? "1";
      pages.push(page);
      if (page === "1") return Response.json({ users: Array.from({ length: 100 }, (_, i) => person(`00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, { givenName: `Osoba${i}`, familyName: "Primjer" }, ["teacher"])), page: 1, total: 101 });
      return limited ? Response.json({ error: { code: "too_many_requests" } }, { status: 429 }) : Response.json({ users: [person(TEACHER, eva, ["teacher"])], page: 2, total: 101 });
    });
    await click(t.appointEngineer);
    expect(dialog().querySelector('[role="alert"]')!.textContent).toBe(t.picker.tooMany);
    expect(personSelect().options).toHaveLength(1);
    limited = false;
    await click(t.retry, dialog());
    expect(personSelect().options).toHaveLength(102);
    expect(pages).toEqual(["1", "2", "2"]);
  });

  it("offers nobody after a failed page, and the next try goes on from it", async () => {
    const pages: string[] = [];
    let down = true;
    await mount((path, _method, query) => {
      if (!path.endsWith("/users")) return undefined;
      pages.push(query.get("page")!);
      if (query.get("page") === "1") return Response.json({ users: firstPage, page: 1, total: 101 });
      return down ? new Response(null, { status: 503 }) : Response.json({ users: [person(OTHER, eva, ["teacher"])], page: 2, total: 101 });
    });
    await click(t.appointAdmin);
    expect(offered()).toEqual([]);
    expect(dialog().textContent).toContain(t.picker.unavailable);
    down = false;
    await click(t.retry, dialog());
    expect(pages).toEqual(["1", "2", "2"]);
    expect(offered()).toHaveLength(99);
    expect(offered()).not.toContain(TEACHER);
  });

  it.each([
    ["the total changes between two pages", [person(OTHER, ana, ["teacher"])], 102],
    ["fewer people came than the total says", [person(TEACHER, eva, ["teacher"])], 101],
  ])("reads from the start again when %s", async (_case, second, total) => {
    const pages: string[] = [];
    await mount((path, _method, query) => {
      if (!path.endsWith("/users")) return undefined;
      pages.push(query.get("page")!);
      if (query.get("page") === "1") return Response.json({ users: firstPage, page: 1, total: 101 });
      return Response.json(pages.length === 2 ? { users: second, page: 2, total } : { users: [person(OTHER, ana, ["teacher"])], page: 2, total: 101 });
    });
    await click(t.appointAdmin);
    expect(offered()).toEqual([]);
    expect(dialog().textContent).toContain(t.picker.unavailable);
    await click(t.retry, dialog());
    expect(pages).toEqual(["1", "2", "1", "2"]);
    expect(offered()).toHaveLength(101);
  });

  it("counts many people who cannot be told apart and lists them once the search is narrower", async () => {
    const pairs = Array.from({ length: 12 }, (_, n) => person(idOf(n), { givenName: "Osoba", familyName: `Par${"abcdef"[n % 6]}` }, ["teacher"]));
    await mount((path) => (path.endsWith("/users") ? Response.json({ users: pairs, page: 1, total: 12 }) : undefined));
    await click(t.appointAdmin);
    expect(dialog().textContent).toContain(t.picker.blockedMany.replace("{count}", "12"));
    expect(dialog().querySelectorAll("li")).toHaveLength(0);
    const search = dialog().querySelector<HTMLInputElement>("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "para");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(dialog().querySelectorAll("li")).toHaveLength(1);
    expect(offered()).toEqual([]);
  });

  it("sends a signed-out read of people to the sign-in", async () => {
    await mount((path) => (path.endsWith("/users") ? new Response(null, { status: 401 }) : undefined));
    await click(t.appointEngineer);
    expect(goToSignIn).toHaveBeenCalledTimes(1);
  });

  it("asks for the second factor when the read of people is refused, then reads them", async () => {
    let confirmed = false;
    const writes = await mount((path) => {
      if (path.endsWith("/totp/verify")) { confirmed = true; return new Response(null, { status: 204 }); }
      if (path.endsWith("/auth/second-factor")) return Response.json(factor({ confirmed }));
      return path.endsWith("/users") && !confirmed ? new Response(null, { status: 403 }) : undefined;
    });
    await click(t.appointEngineer);
    expect(dialog().textContent).toContain(t.refused.code);
    await click(t.byCode, dialog());
    await enterCode();
    expect([...personSelect().options].map((o) => o.value)).toContain(TEACHER);
    expect(writes).toEqual([]);
  });

  it("revokes the engineer only after the confirmation; cancelling sends nothing", async () => {
    const writes = await mount();
    await click(revokeIvo);
    await click(t.cancel, dialog());
    expect(writes).toEqual([]);
    await click(revokeIvo);
    await click(t.revoke, dialog());
    expect(writes).toEqual([{ path: `/api/v1/institution/admin/people/${ENGINEER}/network-engineer-revocation`, body: {} }]);
    expect(text()).toContain(t.done.revokeEngineer.replace("{name}", IVO));
  });

  it("says so when nothing changed", async () => {
    await mount((path) => (path.endsWith("-revocation") ? Response.json({ revoked: false }) : undefined));
    await click(revokeIvo);
    await click(t.revoke, dialog());
    expect(text()).toContain(t.unchanged.revokeEngineer.replace("{name}", IVO));
  });

  it.each([
    [404, factor(), t.failed.notFound],
    [403, factor({ confirmed: true }), t.refused.pass],
    [403, factor({ totp: "none" }), t.refused.enrol],
    [403, factor({ locked: true }), t.refused.locked],
  ])("explains a refusal with %i", async (status, state, line) => {
    await mount((path) => {
      if (path.endsWith("-revocation")) return new Response(null, { status });
      return path.endsWith("/auth/second-factor") ? Response.json(state) : undefined;
    });
    await click(revokeIvo);
    await click(t.revoke, dialog());
    expect(host.querySelector('[role="alert"]')!.textContent).toBe(line);
    expect(buttons().some((b) => b.textContent === t.byCode)).toBe(false);
  });

  it("asks for the code when the second factor is missing and repeats the confirmed action only after it", async () => {
    let confirmed = false;
    const writes = await mount((path) => {
      if (path.endsWith("/totp/verify")) { confirmed = true; return new Response(null, { status: 204 }); }
      if (path.endsWith("/auth/second-factor")) return Response.json(factor({ confirmed }));
      return path.endsWith("-revocation") && !confirmed ? new Response(null, { status: 403 }) : undefined;
    });
    await click(revokeIvo);
    await click(t.revoke, dialog());
    expect(text()).toContain(t.refused.code);
    await click(t.byCode);
    expect(writes).toHaveLength(1);
    await enterCode();
    expect(writes).toHaveLength(2);
    expect(text()).toContain(t.done.revokeEngineer.replace("{name}", IVO));
  });

  it("keeps an unknown outcome open and reads the list again instead of repeating the action", async () => {
    let reads = 0;
    let answer: (response: Response) => void = () => undefined;
    const writes = await mount((path) => {
      if (path.endsWith("/admin/appointments") && ++reads === 2) return new Promise((done) => { answer = done; });
      return path.endsWith("-revocation") ? new Response(null, { status: 503 }) : undefined;
    });
    await click(revokeIvo);
    await click(t.revoke, dialog());
    expect(dialog().textContent).toContain(t.failed.unknown);
    await click(t.check, dialog());
    expect(writes).toHaveLength(1);
    expect(reads).toBe(2);
    const revoke = () => buttons().find((b) => b.getAttribute("aria-label") === revokeIvo)!;
    expect(text()).toContain(t.checking);
    expect(revoke().disabled).toBe(true);
    await act(async () => { answer(Response.json(ENTRIES)); });
    await settle();
    const line = t.checked.holds.network_engineer.replace("{name}", IVO);
    expect(text()).not.toContain(t.checking);
    expect(revoke().disabled).toBe(false);
    expect(document.activeElement!.textContent).toContain(line);
    expect([...host.querySelectorAll('[role="status"]')].some((live) => live.textContent!.includes(line))).toBe(true);
  });

  it.each([
    ["the role is gone", () => Response.json({ entries: [ENTRIES.entries[0]] }), t.checked.lacks.network_engineer.replace("{name}", IVO)],
    ["the read fails", () => new Response(null, { status: 503 }), t.checked.failed],
  ])("says the outcome of the check when %s", async (_case, second, line) => {
    let reads = 0;
    await mount((path) => {
      if (path.endsWith("/admin/appointments") && ++reads === 2) return second();
      return path.endsWith("-revocation") ? new Response(null, { status: 503 }) : undefined;
    });
    await click(revokeIvo);
    await click(t.revoke, dialog());
    await click(t.check, dialog());
    expect(text()).toContain(line);
    expect(document.activeElement!.textContent).toContain(line);
  });

  it("explains a refused read and does not show an empty list", async () => {
    await mount((path) => (path.endsWith("/admin/appointments") ? new Response(null, { status: 403 }) : undefined));
    expect(text()).toContain(t.refused.pass);
    expect(text()).not.toContain(t.empty);
    expect(buttons()).toHaveLength(0);
  });
});
