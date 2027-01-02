// @vitest-environment jsdom
// ARH-E5: the institution level of the settings, the real page over a stubbed fetch (contract vectors, invented rows).
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CATALOGUE, SAVED, json } from "../../operator/settings/fixtures";
import { settingName } from "../../setting-names";
import DefaultsPage from "./DefaultsPage";
import { defaultsMessages as t } from "./messages.defaults.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no dialog methods.
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };

type Row = { key: string; value: string | boolean; bound: { locked: true } | null };
const at = "2026-12-01T10:00:00.000Z";
const level = (values: Row[] = [], inherited: Row[] = []) => ({
  level: "institution", course: null,
  values: values.map((row) => ({ ...row, updatedAt: at })), inherited: inherited.map((row) => ({ ...row, source: "system" })),
});

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

function olderCatalogue() {
  const catalogue = structuredClone(CATALOGUE()) as { keys: { key: string; values: string[] }[] };
  const style = catalogue.keys.find((entry) => entry.key === "citation.style")!;
  style.values = style.values.filter((value) => !["harvard", "iso690"].includes(value));
  return catalogue;
}

function stub(values: () => Response, put: () => Response = () => json(SAVED()), catalogue: () => unknown = CATALOGUE) {
  const puts: unknown[] = [];
  const reads: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(new URL(input instanceof Request ? input.url : String(input), "http://localhost"), input instanceof Request ? input : init);
    if (request.method === "PUT") { puts.push(await request.json()); return put(); }
    reads.push(request.url);
    return request.url.includes("catalogue") ? json(catalogue()) : values();
  });
  return { puts, reads };
}
async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(DefaultsPage)); });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });

const text = () => document.body.textContent ?? "";
const field = (key: string) => host!.querySelector<HTMLElement>(`[data-setting="${key}"]`)!;
const button = (name: string, within: ParentNode = document.body) =>
  [...within.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const click = async (name: string, within?: ParentNode) => {
  const found = button(name, within);
  expect(found, name).toBeDefined();
  await act(async () => { found!.click(); });
  await settle();
};
const choose = (key: string, value: string) => act(async () => {
  const select = field(key).querySelector("select")!;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
});
const zone = settingName("locale.time_zone");

describe("Zadane postavke fakulteta (ARH-E5)", () => {
  it("čita razinu fakulteta, pokazuje vrijednost i odakle je", async () => {
    const { reads } = stub(() => json(level([{ key: "citation.style", value: "apa", bound: null }])));
    await mount();
    expect(reads.some((url) => url.endsWith("?level=institution"))).toBe(true);
    expect(field("citation.style").querySelector("select")!.value).toBe("apa");
    expect(field("citation.style").textContent).toContain(t.faculty.own);
    expect(field("lekta.profile").textContent).toContain(t.faculty.inherited);
    // Nothing reads these keys yet (or they wait for the pilot), so they are not offered.
    expect(host!.querySelectorAll('[data-setting^="notifications.email"], [data-setting^="notifications.push"], [data-setting^="privacy."], [data-setting^="display."], [data-setting^="sound."]')).toHaveLength(0);
    // A lock deletes the users' choices, so only keys with an effect may be locked.
    expect([...host!.querySelectorAll<HTMLElement>("[data-setting]")].map((row) => row.dataset.setting).sort()).toEqual(["citation.style", "lekta.profile", "locale.time_zone", "messages.allow_from"]);
    // Names, never the catalogue's identifiers.
    const shown = [...host!.querySelectorAll<HTMLElement>("[data-setting]")];
    expect(shown.length).toBeGreaterThan(2);
    for (const row of shown) expect(row.textContent).not.toMatch(/[a-z]+[._][a-z]+|fpzg-/);
  });

  it("sprema stil citiranja na razini fakulteta i ne pokazuje uspjeh prije odgovora", async () => {
    const { puts } = stub(() => json(level()));
    await mount();
    // Nothing to save yet, so there is no button; it comes with the change and goes when the change is undone.
    expect(button(t.faculty.save)).toBeUndefined();
    await choose("citation.style", "ieee");
    expect(button(t.faculty.save, field("citation.style"))!.getAttribute("aria-disabled")).toBeNull();
    await choose("citation.style", "fpzg");
    expect(button(t.faculty.save)).toBeUndefined();
    await choose("citation.style", "ieee");
    expect(text()).not.toContain(t.saved);
    await click(t.faculty.save, field("citation.style"));
    expect(puts).toEqual([{ level: "institution", course: null, key: "citation.style", value: "ieee", locked: false, min: null, max: null }]);
    expect(text()).toContain(t.saved);
  });

  it("„Vrati naslijeđeno” uklanja redak fakulteta", async () => {
    const { puts } = stub(() => json(level([{ key: "citation.style", value: "apa", bound: null }])));
    await mount();
    await click(t.faculty.reset, field("citation.style"));
    expect(puts).toEqual([expect.objectContaining({ key: "citation.style", value: null, locked: false })]);
  });

  it("vrijednost zaključana na višoj razini ne može se mijenjati", async () => {
    stub(() => json(level([], [{ key: "citation.style", value: "chicago", bound: { locked: true } }])));
    await mount();
    expect(field("citation.style").querySelector("select")!.disabled).toBe(true);
    expect(field("citation.style").textContent).toContain(t.faculty.lockedAbove);
    expect(button(t.faculty.save, field("citation.style"))).toBeUndefined();
  });

  it("zaključavanje se šalje tek nakon potvrde koja kaže da se odabiri brišu", async () => {
    const { puts } = stub(() => json(level()));
    await mount();
    await click(t.users.lockOf(zone));
    expect(puts).toEqual([]);
    expect(text()).toContain("brišu se");
    await click(t.users.confirmLock);
    expect(field("locale.time_zone").querySelector("[role=status]")!.textContent).toBe(t.saved);
    const builtIn = (CATALOGUE() as { keys: { key: string; default: unknown }[] }).keys.find((k) => k.key === "locale.time_zone")!.default;
    expect(puts).toEqual([{ level: "institution", course: null, key: "locale.time_zone", value: builtIn, locked: true, min: null, max: null }]);
  });

  it("odustajanje ne šalje ništa, a otključavanje uklanja redak", async () => {
    const { puts } = stub(() => json(level([{ key: "locale.time_zone", value: "Europe/Zagreb", bound: { locked: true } }])));
    await mount();
    await click(t.users.unlockOf(zone));
    await click(t.users.cancel);
    expect(puts).toEqual([]);
    await click(t.users.unlockOf(zone));
    await click(t.users.confirmUnlock);
    expect(puts).toEqual([expect.objectContaining({ key: "locale.time_zone", value: null, locked: false })]);
  });

  it.each([[404, t.problems.denied], [409, t.problems.bound], [422, t.problems.invalid], [403, t.problems.unavailable], [500, t.problems.unconfirmed]])("odbijeno spremanje (%i) nije uspjeh", async (status, message) => {
    stub(() => json(level()), () => json({ error: "refused" }, status));
    await mount();
    await choose("citation.style", "ieee");
    await click(t.faculty.save, field("citation.style"));
    expect(field("citation.style").querySelector("[role=alert]")!.textContent).toBe(message);
    expect(text()).not.toContain(t.saved);
  });

  it.each([["harvard", "Harvard"], ["iso690", "ISO 690"]])("sprema i ponovno čita %s iz novoga kataloga", async (value, label) => {
    let stored = "apa";
    const { puts, reads } = stub(() => json(level([{ key: "citation.style", value: stored, bound: null }])), () => {
      stored = value;
      return json({ key: "citation.style", value, bound: null, changed: true });
    });
    await mount();
    await choose("citation.style", value);
    expect(puts).toEqual([]);
    await click(t.faculty.save, field("citation.style"));
    expect(puts).toEqual([{ level: "institution", course: null, key: "citation.style", value, locked: false, min: null, max: null }]);
    expect(reads.filter((url) => url.endsWith("?level=institution"))).toHaveLength(2);
    const select = field("citation.style").querySelector("select")!;
    expect(select.value).toBe(value);
    expect(select.selectedOptions[0]).toMatchObject({ disabled: false, textContent: label });
    expect(field("citation.style").textContent).not.toContain(t.faculty.readOnlyStyle);
  });

  it.each([["harvard", "Harvard"], ["iso690", "ISO 690"]])("prikazuje samo zatečeni %s uz dostupne izbore", async (value, label) => {
    const { puts } = stub(() => json(level([], [{ key: "citation.style", value, bound: null }])), undefined, olderCatalogue);
    await mount();
    const select = field("citation.style").querySelector("select")!;
    expect(field("citation.style").textContent).toContain(t.faculty.readOnlyStyle);
    expect(select.value).toBe(value);
    expect(select.selectedOptions[0]).toMatchObject({ disabled: true, textContent: label });
    await choose("citation.style", "apa");
    expect([...select.options].map((o) => o.value)).toEqual(["fpzg", "apa", "chicago", "ieee", "vancouver", "fusnote"]);
    expect(puts).toEqual([]);
  });

  it("pad ponovnog čitanja ne briše potvrdu, spremljenu vrijednost ni nespremljen odabir drugog polja", async () => {
    let fail = false;
    stub(() => (fail ? json({ error: "refused" }, 503) : json(level())));
    await mount();
    const other = [...field("lekta.profile").querySelectorAll("option")].at(-1)!.value;
    expect(other).not.toBe(field("lekta.profile").querySelector("select")!.value);
    await choose("lekta.profile", other);
    await choose("citation.style", "ieee");
    fail = true;
    await click(t.faculty.save, field("citation.style"));
    expect(field("citation.style").querySelector("select")!.value).toBe("ieee");
    expect(field("citation.style").querySelector("[role=status]")!.textContent).toBe(t.saved);
    expect(field("citation.style").textContent).toContain(t.faculty.own);
    expect(field("lekta.profile").querySelector("select")!.value).toBe(other);
    // Back to the inherited value, also without a new read.
    await click(t.faculty.reset, field("citation.style"));
    expect(field("citation.style").querySelector("select")!.value).toBe("fpzg");
    expect(field("citation.style").textContent).toContain(t.faculty.inherited);
  });

  it("nakon 409 ponovno čita razinu, a polje zaključano u međuvremenu pokazuje vrijednost s poslužitelja", async () => {
    let locked = false;
    const { reads } = stub(() => json(locked ? level([], [{ key: "citation.style", value: "chicago", bound: { locked: true } }]) : level()), () => json({ error: "refused" }, 409));
    await mount();
    await choose("citation.style", "ieee");
    locked = true;
    const before = reads.length;
    await click(t.faculty.save, field("citation.style"));
    expect(reads.length).toBeGreaterThan(before);
    const select = field("citation.style").querySelector("select")!;
    expect([select.value, select.disabled]).toEqual(["chicago", true]);
    expect(field("citation.style").querySelector("[role=alert]")!.textContent).toBe(t.problems.bound);
  });

  it("nova promjena briše staru poruku o spremanju", async () => {
    stub(() => json(level()));
    await mount();
    await choose("citation.style", "ieee");
    await click(t.faculty.save, field("citation.style"));
    expect(text()).toContain(t.saved);
    await choose("citation.style", "apa");
    expect(text()).not.toContain(t.saved);
  });

  it("vrijednost usred rečenice počinje malim slovom, a ime grada velikim", async () => {
    stub(() => json(level()));
    await mount();
    expect(field("messages.allow_from").textContent).toContain("Zadano: kolegiji i mentori.");
    expect(field("locale.time_zone").textContent).toMatch(/Zadano: \p{Lu}/u);
  });

  it.each([[404, t.denied], [500, t.unavailable]])("odbijeno čitanje (%i) nije prazan popis", async (status, message) => {
    stub(() => json({ error: "refused" }, status));
    await mount();
    expect(text()).toContain(message);
    expect(host!.querySelector("select")).toBeNull();
  });
});
