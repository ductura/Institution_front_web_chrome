// @vitest-environment jsdom
// ARH-D1 in the browser: react-dom/client over a stubbed fetch with invented people and answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppointmentsPanel } from "./AppointmentsPanel";
import { appointmentMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const ADMIN = "11111111-1111-4111-8111-111111111111";
const ENGINEER = "22222222-2222-4222-8222-222222222222";
const TEACHER = "33333333-3333-4333-8333-333333333333";
const AT = "2026-12-01T10:00:00.000Z";
const ana = { givenName: "Ana", familyName: "Ogledna" };
const ivo = { givenName: "Ivo", familyName: "Primjer" };
const eva = { givenName: "Eva", familyName: "Zamišljena" };
const ENTRIES = { entries: [
  { personId: ADMIN, name: ana, role: "admin", grantedAt: AT, grantedBy: null },
  { personId: ENGINEER, name: ivo, role: "network_engineer", grantedAt: AT, grantedBy: { personId: ADMIN, name: ana } },
  { personId: TEACHER, name: eva, role: "teacher", grantedAt: AT, grantedBy: null },
] };
const person = (personId: string, name: typeof ana, roles: string[]) => ({ personId, name, roles, state: "active", lastSignInAt: null });
const USERS = { users: [person(TEACHER, eva, ["teacher"]), person(ENGINEER, ivo, ["teacher"])], page: 1, total: 2 };
const factor = (over: Record<string, unknown> = {}) => ({ required: true, totp: "active", webauthn: false, confirmed: false, recoveryCodesLeft: 5, locked: false, ...over });

let root: Root | undefined;
let host: HTMLElement;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; root = undefined; vi.unstubAllGlobals(); });

type Answer = Response | undefined;
/** Mounts the panel over the usual server; `extra` answers first. Records what was written. */
async function mount(extra: (path: string, method: string) => Answer = () => undefined) {
  const writes: { path: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const path = new URL(req.url, "http://localhost").pathname;
    const body = await req.text();
    if (req.method === "POST" && path.includes("/admin/people/")) writes.push({ path, body: JSON.parse(body) });
    const own = extra(path, req.method);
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
      for (const point of t.dialog[action].points) expect(dialog().textContent).toContain(point);
      expect(await violations()).toEqual([]);
      await click(t[action], dialog());
      expect(dialog().textContent).toContain(t.picker.required);
      expect(writes).toEqual([]);
      await choose(TEACHER);
      expect(writes).toEqual([]);
      await click(t[action], dialog());
      expect(writes).toEqual([{ path: `/api/v1/institution/admin/people/${TEACHER}/${route}`, body: {} }]);
      expect(text()).toContain(t.done[action].replace("{name}", "Eva Zamišljena"));
    });

  it("does not offer a person who already holds the office", async () => {
    await mount();
    await click(t.appointEngineer);
    expect([...personSelect().options].map((o) => o.value)).toEqual(expect.arrayContaining([TEACHER]));
    expect([...personSelect().options].map((o) => o.value)).not.toContain(ENGINEER);
  });

  it("revokes the engineer only after the confirmation; cancelling sends nothing", async () => {
    const writes = await mount();
    await click(revokeIvo);
    await click(t.cancel, dialog());
    expect(writes).toEqual([]);
    await click(revokeIvo);
    await click(t.revoke, dialog());
    expect(writes).toEqual([{ path: `/api/v1/institution/admin/people/${ENGINEER}/network-engineer-revocation`, body: {} }]);
    expect(text()).toContain(t.done.revokeEngineer.replace("{name}", "Ivo Primjer"));
  });

  it("says so when nothing changed", async () => {
    await mount((path) => (path.endsWith("-revocation") ? Response.json({ revoked: false }) : undefined));
    await click(revokeIvo);
    await click(t.revoke, dialog());
    expect(text()).toContain(t.unchanged.revokeEngineer.replace("{name}", "Ivo Primjer"));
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
    const input = dialog().querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "123456");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await settle();
    await settle();
    expect(writes).toHaveLength(2);
    expect(text()).toContain(t.done.revokeEngineer.replace("{name}", "Ivo Primjer"));
  });

  it("keeps an unknown outcome open and reads the list again instead of repeating the action", async () => {
    let reads = 0;
    const writes = await mount((path) => {
      if (path.endsWith("/admin/appointments")) reads += 1;
      return path.endsWith("-revocation") ? new Response(null, { status: 503 }) : undefined;
    });
    await click(revokeIvo);
    await click(t.revoke, dialog());
    expect(dialog().textContent).toContain(t.failed.unknown);
    await click(t.check, dialog());
    expect(writes).toHaveLength(1);
    expect(reads).toBe(2);
  });

  it("explains a refused read and does not show an empty list", async () => {
    await mount((path) => (path.endsWith("/admin/appointments") ? new Response(null, { status: 403 }) : undefined));
    expect(text()).toContain(t.refused.pass);
    expect(text()).not.toContain(t.empty);
    expect(buttons()).toHaveLength(0);
  });
});
