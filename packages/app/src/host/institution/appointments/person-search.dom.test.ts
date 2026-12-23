// @vitest-environment jsdom
// ARH-D1, the search for a person: react-dom/client over a stubbed fetch with invented people, answered by the test.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { goToSignIn } from "@/client/api";

import { AppointmentsPanel } from "./AppointmentsPanel";
import { appointmentMessages as t } from "./messages.hr";

vi.mock("@/client/api", async (original) => ({ ...(await original<typeof import("@/client/api")>()), goToSignIn: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const p = t.picker;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const HOLDER = id(900);
const found = (n: number, givenName: string, over: Record<string, unknown> = {}) => ({
  personId: id(n), name: { givenName, familyName: "Zamišljena" }, roles: ["teacher"], state: "active", sameName: false, sameNameAndRoles: false, ...over,
});
const people = (users: unknown[], more = false) => Response.json({ users, more });
const CODES: Record<number, string> = { 401: "unauthorized", 403: "forbidden", 429: "too_many_requests", 503: "unavailable" };
const refused = (status: number, retryAfter: string | null = null) =>
  Response.json({ error: { code: CODES[status] } }, { status, headers: retryAfter === null ? {} : { "retry-after": retryAfter } });

let root: Root | undefined;
let host: HTMLElement;
let asked: { query: Record<string, string>; signal: AbortSignal; answer: (reply: Response) => Promise<void> }[];
let writes: string[];
let confirmed: boolean;
/** What the read of the second factor waits for. */
let factorAnswers: Promise<void>;

/** Lets answers through without moving the clock; only the timers are faked. */
const settle = () => act(async () => { for (let i = 0; i < 10; i += 1) await new Promise((done) => setImmediate(done)); });
const pass = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); await settle(); };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  asked = [];
  writes = [];
  confirmed = true;
  factorAnswers = Promise.resolve();
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const { pathname: path, searchParams } = new URL(req.url, "http://localhost");
    if (path.endsWith("/institution/users/search")) {
      return new Promise<Response>((resolve) => {
        asked.push({ query: Object.fromEntries(searchParams), signal: init!.signal!, answer: async (reply) => { resolve(reply); await settle(); } });
      });
    }
    if (path.endsWith("/institution/admin/appointments")) {
      return Response.json({ entries: [{ personId: HOLDER, name: { givenName: "Ana", familyName: "Ogledna" }, role: "network_engineer", grantedAt: "2026-12-01T10:00:00.000Z", grantedBy: null }] });
    }
    if (path.endsWith("/auth/second-factor")) {
      await factorAnswers;
      return Response.json({ required: true, totp: "active", webauthn: false, confirmed, recoveryCodesLeft: 5, locked: false });
    }
    if (path.endsWith("-appointment")) { writes.push(path); return Response.json({ appointed: true }); }
    if (req.method === "POST") { confirmed = true; return new Response(null, { status: 204 }); }
    throw new Error(`unexpected ${path}`);
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(AppointmentsPanel)); });
  await settle();
  await click(t.appointEngineer);
});
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.mocked(goToSignIn).mockClear();
});

const dialog = () => host.querySelector("dialog[open]")!;
const says = () => dialog().textContent ?? "";
const button = (label: string, scope: ParentNode = dialog()) => [...scope.querySelectorAll("button")].find((one) => one.textContent === label);
async function click(label: string, scope: ParentNode = host.querySelector("dialog[open]") ?? host) {
  const one = button(label, scope);
  expect(one, label).toBeDefined();
  await act(async () => { one!.click(); });
  await settle();
}
const field = () => dialog().querySelector<HTMLInputElement>("input")!;
const type = async (value: string, input = field()) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const selects = () => [...dialog().querySelectorAll("select")];
const pick = (select: HTMLSelectElement, value: string) => act(async () => {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
});
const offered = () => [...selects()[1]!.options].filter((one) => one.value !== "").map((one) => one.textContent);
const status = () => [...dialog().querySelectorAll('[role="status"]')].map((one) => one.textContent).join("");
const alerts = () => [...dialog().querySelectorAll('[role="alert"]')].map((one) => one.textContent).join("");
const count = (n: number) => p.found.replace("{count}", String(n));
/** Axe needs the real clock, so this is called only while no timer of the search is waiting. */
const violations = async () => {
  vi.useRealTimers();
  const result = await axe.run(host, { rules: { "color-contrast": { enabled: false } } });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  return result.violations.map((one) => one.id);
};
/** Types a name and waits out the pause; the search it sent. */
const ask = async (name: string) => { await type(name); await pass(300); return asked.at(-1)!; };

describe("the search for a person to appoint", () => {
  it("asks nothing before two letters, and once after the pause in typing", async () => {
    expect(says()).toContain(p.hint);
    await type("e");
    await pass(5_000);
    expect(asked).toHaveLength(0);
    expect(status()).toBe("");
    for (const text of ["ev", "eva", "eva z"]) { await type(text); await pass(299); }
    expect(asked).toHaveLength(0);
    expect(status()).toBe(p.searching);
    await pass(1);
    expect(asked.map((one) => one.query)).toEqual([{ name: "eva z", role: "teacher", state: "active", appointable: "true" }]);
  });

  it("drops the role when everyone is searched", async () => {
    await (await ask("eva")).answer(people([found(1, "Eva")]));
    await pick(selects()[0]!, "all");
    expect(offered()).toEqual([]);
    await pass(300);
    expect(asked.at(-1)!.query).toEqual({ name: "eva", state: "active", appointable: "true" });
  });

  it("cancels the search under way, and its late answer never replaces the newer one", async () => {
    const first = await ask("eva");
    await type("iva");
    expect(first.signal.aborted).toBe(true);
    await first.answer(people([found(1, "Eva")]));
    expect(offered()).toEqual([]);
    expect(status()).toBe(p.searching);
    await pass(300);
    await asked[1]!.answer(people([found(2, "Iva")]));
    expect(offered()).toEqual(["Iva Zamišljena (nastavnik)"]);
  });

  it("a late refusal of a cancelled search does not show either", async () => {
    const first = await ask("eva");
    const second = await ask("iva");
    await second.answer(people([found(2, "Iva")]));
    await first.answer(refused(503));
    expect(alerts()).toBe("");
    expect(offered()).toHaveLength(1);
  });

  it("a refusal still being explained does not cover a search typed meanwhile", async () => {
    const first = await ask("eva");
    confirmed = false;
    let explain = () => {};
    factorAnswers = new Promise((done) => { explain = done; });
    await first.answer(refused(403));
    const second = await ask("iva");
    explain();
    await settle();
    expect(says()).not.toContain(t.refused.code);
    await second.answer(people([found(2, "Iva")]));
    expect(offered()).toHaveLength(1);
  });

  it("cancels the search when the dialog closes", async () => {
    const only = await ask("eva");
    await type("evan");
    await click(t.cancel);
    expect(only.signal.aborted).toBe(true);
    await pass(5_000);
    expect(asked).toHaveLength(1);
  });

  it("appoints the chosen person, and a changed search takes the choice away first", async () => {
    await (await ask("eva")).answer(people([found(1, "Eva")]));
    expect(status()).toBe(count(1));
    await pick(selects()[1]!, id(1));
    await type("eva ");
    await pass(300);
    expect(asked).toHaveLength(1);
    expect(selects()[1]!.value).toBe(id(1));
    await type("ev");
    await click(t.appointEngineer);
    expect(says()).toContain(p.required);
    expect(writes).toEqual([]);
    await pass(300);
    await asked[1]!.answer(people([found(1, "Eva")]));
    await pick(selects()[1]!, id(1));
    await click(t.appointEngineer);
    expect(writes).toEqual([`/api/v1/institution/admin/people/${id(1)}/network-engineer-appointment`]);
    expect(host.textContent).toContain("Eva Zamišljena (nastavnik)");
  });

  it("says that there are more people than shown", async () => {
    await (await ask("eva")).answer(people([found(1, "Eva")], true));
    expect(status()).toBe(count(1) + p.more);
    expect(await violations()).toEqual([]);
  });

  it("marks a shared name, and never offers a person who cannot be told apart", async () => {
    await (await ask("eva")).answer(people([
      found(1, "Eva", { sameName: true }),
      found(2, "Eva", { sameName: true, sameNameAndRoles: true, roles: ["teacher", "student"] }),
      found(3, "Iva", { roles: ["teacher"] }), found(4, "IVA", { roles: ["teacher"] }),
    ]));
    expect(offered()).toEqual([`Eva Zamišljena (nastavnik), ${p.sameName}`]);
    expect(says()).toContain(p.blocked);
    expect([...dialog().querySelectorAll("li")]).toHaveLength(2);
    expect(await violations()).toEqual([]);
  });

  it("tells apart nobody found, only people who already hold the role, and people beyond those sent", async () => {
    await (await ask("eva")).answer(people([]));
    expect(status()).toBe(p.none);
    const holder = found(900, "Ana");
    await (await ask("ana")).answer(people([holder]));
    expect(status()).toBe(p.taken);
    expect(offered()).toEqual([]);
    await (await ask("an")).answer(people([holder], true));
    expect(status()).toBe(p.taken + p.more);
  });

  it("shows a failure as a failure, and the retry keeps the focus in the dialog", async () => {
    await (await ask("eva")).answer(refused(503));
    expect(alerts()).toBe(p.searchFailed);
    expect(says()).not.toContain(p.none);
    expect(await violations()).toEqual([]);
    await click(t.retry);
    expect(document.activeElement).toBe(field());
    await asked[1]!.answer(people([found(1, "Eva")]));
    expect(alerts()).toBe("");
    expect(offered()).toHaveLength(1);
  });

  it("sends nothing before the time a 429 asks for has passed", async () => {
    await (await ask("eva")).answer(refused(429, "7"));
    expect(alerts()).toBe(p.tooMany);
    expect(button(t.retry)).toBeUndefined();
    await pass(2_000);
    await type("evan");
    expect(alerts()).toBe(p.tooMany);
    await pass(4_999);
    expect(asked).toHaveLength(1);
    await pass(1);
    expect(asked.map((one) => one.query.name)).toEqual(["eva", "evan"]);
    await asked[1]!.answer(refused(429, "3"));
    await pass(3_000);
    await click(t.retry);
    expect(asked).toHaveLength(3);
  });

  it("sends a signed-out search to the sign-in", async () => {
    await (await ask("eva")).answer(refused(401));
    expect(goToSignIn).toHaveBeenCalledTimes(1);
  });

  it("asks for the code when the search is refused, then searches again", async () => {
    const first = await ask("eva");
    confirmed = false;
    await first.answer(refused(403));
    expect(alerts()).toContain(t.refused.code);
    await click(t.byCode);
    const input = host.querySelector<HTMLInputElement>("dialog[open] form input")!;
    await type("123456", input);
    await act(async () => { input.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await settle();
    expect(asked).toHaveLength(2);
    await asked[1]!.answer(people([found(1, "Eva")]));
    expect(offered()).toHaveLength(1);
  });
});
