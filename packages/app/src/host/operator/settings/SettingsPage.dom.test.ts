// @vitest-environment jsdom
// MI-POSTAVKE as it runs in the browser: react-dom/client over a stubbed fetch with the contract's invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { barFor, NO_ACCESS, OPERATOR_SETTINGS, PAGES, resolve, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { answerOf, APP_ADMIN, CATALOGUE, catalogueWithInstitution, INSTITUTION, json, NETWORK, OWN, SAVED } from "./fixtures";
import { operatorSettingsMessages as t } from "./messages.hr";
import SettingsPage from "./SettingsPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

type Seen = { method: string; path: string; body: unknown };
/** Answers by method, path and level; `put` answers the saves in turn. Records every request. */
function stub(over: Partial<Record<"catalogue" | "personal" | "institution" | "network_security" | "appAdmin", () => Response>> = {}, ...put: (() => Response)[]) {
  const seen: Seen[] = [];
  let saves = 0;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    const method = init?.method ?? "GET";
    seen.push({ method, path: `${url.pathname}${url.search}`, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    if (method === "PUT") return (put[Math.min(saves++, put.length - 1)] ?? (() => json(SAVED())))();
    if (url.pathname.endsWith("/catalogue")) return (over.catalogue ?? (() => json(CATALOGUE())))();
    if (url.pathname === "/api/v1/app-admin") return (over.appAdmin ?? (() => json(APP_ADMIN())))();
    const level = url.searchParams.get("level");
    if (level === "personal") return (over.personal ?? (() => json(OWN())))();
    if (level === "institution") return (over.institution ?? (() => json(INSTITUTION())))();
    return (over.network_security ?? (() => json(NETWORK())))();
  });
  return seen;
}

async function mount(role: "admin" | null = null) {
  const page = PAGES.find((p) => p.path === OPERATOR_SETTINGS) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role, institution: null } }, createElement(SettingsPage)));
  });
  await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
});

const NOT_APP_ADMIN = () => answerOf("app-admin.me.get", "forbidden");
const text = () => host!.textContent ?? "";
const field = (key: string) => host!.querySelector(`[data-setting="${key}"]`)!;
const input = (key: string) => field(key).querySelector("input")!;
const button = (key: string, label: string) => [...field(key).querySelectorAll("button")].find((b) => b.textContent?.includes(label))!;
const type = async (element: HTMLInputElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Postavke mrežnog inženjera", () => {
  it("is mounted for the network engineer and the faculty's administrator (DOPUNA 10. 12.), for no one else", () => {
    expect(resolve(OPERATOR_SETTINGS, null, ["network_engineer"])).toMatchObject({ kind: "page", page: { path: OPERATOR_SETTINGS } });
    expect(resolve(OPERATOR_SETTINGS, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { path: OPERATOR_SETTINGS } });
    for (const [role, accounts] of [["teacher", ["teacher"]], ["student", ["student"]], [null, []]] as const) {
      expect(resolve(OPERATOR_SETTINGS, role, accounts)).toEqual({ kind: "redirect", to: NO_ACCESS });
    }
    expect(barFor(OPERATOR_SETTINGS, null, ["network_engineer"])).toBe("operator");
    expect(barFor(OPERATOR_SETTINGS, "admin", ["institution_admin"])).toBe("admin");
  });

  it("shows the own and the network level, the key and the IP rules; no person's name, no e-mail switch", async () => {
    const seen = stub();
    await mount();
    expect(seen.every((s) => s.method === "GET")).toBe(true);
    for (const title of [t.ownTitle, t.networkTitle, t.keyTitle, t.ipTitle]) expect(text()).toContain(title);
    expect(text()).toContain("Istek neaktivne sesije (minute)");
    expect(input("network.session_idle_minutes").value).toBe("60");
    expect(field("notifications.email")).toBeNull();
    expect(text()).toContain(t.ipBody);
    expect(host!.querySelector('a[href$="/operater/sigurnosni-kljuc"]')).not.toBeNull();
    await audit();
  });

  it("refuses a wrong number before the server is asked, then saves a right one and reads the level again", async () => {
    const seen = stub({}, () => json(SAVED()));
    await mount();
    const key = "network.session_idle_minutes";
    await type(input(key), "500");
    await act(async () => { button(key, t.save).click(); });
    expect(text()).toContain("Vrijednost mora biti od 30 do 90.");
    await type(input(key), "pet");
    await act(async () => { button(key, t.save).click(); });
    expect(text()).toContain(t.notInteger);
    expect(seen.filter((s) => s.method === "PUT")).toHaveLength(0);
    const reads = seen.length;
    await type(input(key), "45");
    await act(async () => { button(key, t.save).click(); });
    await settle();
    expect(seen.filter((s) => s.method === "PUT").map((s) => s.body)).toEqual([
      { level: "network_security", course: null, key, value: 45, locked: false, min: 30, max: 90 },
    ]);
    expect(text()).toContain(t.saved);
    expect(seen.length).toBeGreaterThan(reads + 1);
    await audit();
  });

  it("offers Spremi only while the value differs, and puts a full stop between the source and the limits", async () => {
    stub();
    await mount();
    const key = "network.session_idle_minutes";
    expect(host!.querySelectorAll("button")).toHaveLength([...host!.querySelectorAll("button")].filter((b) => b.textContent?.includes(t.reset)).length);
    expect(field(key).textContent).toMatch(/Izvor: [^.]+\. Dopušteno od 30 do 90\./);
    await type(input(key), "45");
    expect(button(key, t.save)).toBeDefined();
    await type(input(key), "60");
    expect(button(key, t.save)).toBeUndefined();
  });

  it("shows no raw key and no raw choice, only Croatian names", async () => {
    stub();
    await mount();
    expect(text()).not.toMatch(/\b[a-z]+(_[a-z]+)+\b|\b(display|network|notifications|sound|locale)\./);
    expect([...host!.querySelectorAll("label, option, summary")].map((e) => e.textContent)).not.toContain("Vrijednost bez naziva");
    expect(text()).not.toContain("Postavka bez naziva");
  });

  it("says a refused save was not saved", async () => {
    stub({}, () => answerOf("settings.values.put", "bound-crossed"), () => answerOf("settings.values.put", "not-callers-level"));
    await mount();
    const key = "network.session_idle_minutes";
    await type(input(key), "40");
    await act(async () => { button(key, t.save).click(); });
    await settle();
    expect(text()).toContain(t.saveBound);
    expect(text()).not.toContain(t.saved);
    await act(async () => { button(key, t.save).click(); });
    await settle();
    expect(text()).toContain(t.saveDenied);
  });

  it("removes the own row with Vrati zadano", async () => {
    const seen = stub();
    await mount();
    const key = "network.session_idle_minutes";
    await act(async () => { button(key, t.reset).click(); });
    await settle();
    expect(seen.find((s) => s.method === "PUT")?.body).toEqual({ level: "network_security", course: null, key, value: null, locked: false, min: 30, max: 90 });
  });

  it("switches an own setting off through the server", async () => {
    const seen = stub();
    await mount();
    await act(async () => { input("view.show_completed").click(); });
    await settle();
    expect(seen.find((s) => s.method === "PUT")?.body).toEqual({ level: "personal", course: null, key: "view.show_completed", value: false, locked: false, min: null, max: null });
  });

  it("for the faculty's administrator shows the network level as refused (the server's 404) and their own settings", async () => {
    stub({ catalogue: () => json(catalogueWithInstitution(false)), network_security: () => answerOf("settings.values.get", "other-course"), appAdmin: NOT_APP_ADMIN });
    await mount("admin");
    expect(text()).toContain(t.levelDenied);
    expect(input("view.show_completed")).not.toBeNull();
    expect(field("network.session_idle_minutes")).toBeNull();
    await audit();
  });

  it("shows a refused level as refused, not as empty, and the other still", async () => {
    stub({ network_security: () => answerOf("settings.values.get", "other-course") });
    await mount();
    expect(text()).toContain(t.levelDenied);
    expect(text()).not.toContain(t.levelEmpty);
    expect(field("view.show_completed")).not.toBeNull();
    await audit();
  });

  it("without the catalogue says it cannot load and offers a retry that reads again", async () => {
    const seen = stub({ catalogue: () => answerOf("settings.catalogue.get", "unavailable") });
    await mount();
    expect(text()).toContain(t.unavailable);
    expect(host!.querySelector("[data-setting]")).toBeNull();
    const before = seen.length;
    await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === t.retry)!.click(); });
    await settle();
    expect(seen.length).toBeGreaterThan(before);
    await audit();
  });
});

describe("ARH-S5: who writes the network values", () => {
  const key = "network.session_idle_minutes";
  const fields = () => [...host!.querySelectorAll(`[data-setting="${key}"]`)];

  it("shows the network engineer the network level without anything to change", async () => {
    const seen = stub({ appAdmin: NOT_APP_ADMIN });
    await mount();
    expect(text()).toContain(t.networkReadOnly);
    expect(text()).not.toContain(t.institutionTitle);
    expect(input(key).value).toBe("60");
    expect(input(key).readOnly).toBe(true);
    expect(field(key).querySelector("button")).toBeNull();
    expect(seen.some((s) => s.path.includes("level=institution"))).toBe(false);
    // The own settings stay changeable.
    expect(input("view.show_completed").disabled).toBe(false);
    await audit();
  });

  it("keeps the network level read-only when the server cannot say who the caller is", async () => {
    stub({ appAdmin: () => answerOf("app-admin.me.get", "unavailable") });
    await mount();
    expect(text()).toContain(t.networkUnknown);
    expect(input(key).readOnly).toBe(true);
    expect(field(key).querySelector("button")).toBeNull();
  });

  it("saves the institution's administrator's value at the institution's level, within the network level's bound", async () => {
    const seen = stub({ appAdmin: NOT_APP_ADMIN, catalogue: () => json(catalogueWithInstitution()) });
    await mount("admin");
    const [institution, network] = fields();
    expect(fields()).toHaveLength(2);
    expect(network!.querySelector("button")).toBeNull();
    const own = institution!.querySelector("input")!;
    const save = () => act(async () => { [...institution!.querySelectorAll("button")].find((b) => b.textContent?.includes(t.save))!.click(); });
    await type(own, "100");
    await save();
    expect(text()).toContain("Vrijednost mora biti od 30 do 90.");
    expect(seen.filter((s) => s.method === "PUT")).toHaveLength(0);
    await type(own, "45");
    await save();
    await settle();
    expect(seen.filter((s) => s.method === "PUT").map((s) => s.body)).toEqual([
      { level: "institution", course: null, key, value: 45, locked: false, min: null, max: null },
    ]);
    expect(text()).toContain(t.saved);
    await audit();
  });

  it("says a value refused at the institution's level was not saved", async () => {
    stub({ appAdmin: NOT_APP_ADMIN, catalogue: () => json(catalogueWithInstitution()) }, () => answerOf("settings.values.put", "bound-crossed"));
    await mount("admin");
    await type(input(key), "45");
    await act(async () => { button(key, t.save).click(); });
    await settle();
    expect(text()).toContain(t.saveBound);
    expect(text()).not.toContain(t.saved);
  });

  it("offers nothing at the institution's level while the catalogue allows no network key there", async () => {
    stub({ appAdmin: NOT_APP_ADMIN, catalogue: () => json(catalogueWithInstitution(false)), institution: () => answerOf("settings.values.get", "institution-editor") });
    await mount("admin");
    expect(text()).toContain(t.institutionTitle);
    expect(text()).toContain(t.institutionEmpty);
    expect(fields()).toHaveLength(1);
    // The institution's other keys have no place on this page.
    expect(field("citation.style")).toBeNull();
    await audit();
  });
});

describe("ARH-S5: what stays on the page around a save", () => {
  const key = "network.session_idle_minutes";
  const save = async () => { await act(async () => { button(key, t.save).click(); }); await settle(); };
  const lost = () => { throw new TypeError("offline"); };

  it("clears the old message and the old error as soon as the value changes", async () => {
    stub();
    await mount();
    await type(input(key), "45");
    await save();
    expect(text()).toContain(t.saved);
    await type(input(key), "50");
    expect(text()).not.toContain(t.saved);
    await type(input(key), "pet");
    await save();
    expect(text()).toContain(t.notInteger);
    expect(input(key).getAttribute("aria-invalid")).toBe("true");
    await type(input(key), "55");
    expect(text()).not.toContain(t.notInteger);
    expect(input(key).getAttribute("aria-invalid")).not.toBe("true");
  });

  it("does not claim either way when the answer to a save is lost", async () => {
    stub({}, lost, () => answerOf("settings.values.put", "unavailable"));
    await mount();
    await type(input(key), "45");
    for (let round = 0; round < 2; round++) {
      await save();
      expect(text()).toContain(t.saveUnconfirmed);
      for (const claim of [t.saved, t.saveUnavailable]) expect(text()).not.toContain(claim);
      expect(input(key).value).toBe("45");
    }
    await audit();
  });

  it("offers Vrati naslijeđeno at the institution's level", async () => {
    const own = { ...INSTITUTION(), values: [{ key, value: 45, bound: null, updatedAt: "2026-10-05T08:00:00.000Z" }] };
    stub({ appAdmin: NOT_APP_ADMIN, catalogue: () => json(catalogueWithInstitution()), institution: () => json(own) });
    await mount("admin");
    expect(button(key, t.resetInherited)).toBeDefined();
    expect(button(key, t.reset)).toBeUndefined();
  });

  it("puts the focus on the field after a save", async () => {
    stub();
    await mount();
    await type(input(key), "45");
    button(key, t.save).focus();
    await save();
    expect(document.activeElement).toBe(input(key));
  });

  it("reads the level again after a refusal and keeps the entry and the reason", async () => {
    let bound = { min: 30, max: 90 };
    const network = () => { const body = NETWORK() as { values: { bound: unknown }[] }; body.values[0]!.bound = bound; return json(body); };
    stub({ network_security: network }, () => { bound = { min: 30, max: 50 }; return answerOf("settings.values.put", "bound-crossed"); });
    await mount();
    await type(input(key), "80");
    await save();
    expect(text()).toContain(t.saveBound);
    expect(input(key).value).toBe("80");
    expect(field(key).textContent).toContain("Dopušteno od 30 do 50.");
  });

  it("keeps the confirmation, the saved value and the other field's entry when reading again fails", async () => {
    let down = false;
    const or503 = (body: () => unknown) => () => (down ? answerOf("settings.values.get", "unavailable") : json(body()));
    stub({ catalogue: () => json(catalogueWithInstitution()), institution: or503(INSTITUTION), network_security: or503(NETWORK) }, () => { down = true; return json(SAVED()); });
    await mount("admin");
    const [institution, network] = [...host!.querySelectorAll(`[data-setting="${key}"]`)].map((row) => row.querySelector("input")!);
    await type(network!, "70");
    await type(institution!, "45");
    await save();
    expect(text()).toContain(t.saved);
    expect([institution!.isConnected, network!.isConnected]).toEqual([true, true]);
    expect([institution!.value, network!.value]).toEqual(["45", "70"]);
  });

  it("shows the server's value in a field that turned read-only", async () => {
    let admin = true;
    stub({ appAdmin: () => (admin ? json(APP_ADMIN()) : NOT_APP_ADMIN()) }, () => { admin = false; return answerOf("settings.values.put", "not-callers-level"); });
    await mount();
    await type(input(key), "45");
    await save();
    expect(input(key).readOnly).toBe(true);
    expect(input(key).value).toBe("60");
  });

  it("shows none of the keys nothing reads yet", async () => {
    stub();
    await mount();
    const shown = [...host!.querySelectorAll("[data-setting]")].map((row) => row.getAttribute("data-setting")!);
    expect(shown).toContain(key);
    expect(shown.filter((name) => /^(notifications\.(email|push|quiet)|display|a11y|editor|sound|privacy|teacher|messages\.(notify|read_receipts|enter_sends)|network\.rate_limit_)/.test(name))).toEqual([]);
    // The first group stands open, so the page never starts as closed headings only.
    expect(host!.querySelector("details")!.open).toBe(true);
  });
});
