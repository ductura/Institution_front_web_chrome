// @vitest-environment jsdom
// Dnevnik radnji (NF-A-DNEVNIK-IMENA-WEB): states loading / empty / error / denied, names, filters and pages. Entries are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LOCALE_KEY } from "../../../i18n";
import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { actionLogMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../../context", () => ({ useHost: () => ({ role: "institution_admin" }) }));
type Answer = (url: URL) => Promise<Response>;
let answer: Answer = async () => Response.json({});
vi.mock("./read", async (original) => {
  const real = await original<typeof import("./read")>();
  return { ...real, readActionLog: (query: Parameters<typeof real.readActionLog>[0]) => real.readActionLog(query, { baseUrl: "https://ductura.example.invalid", fetchImpl: (url) => answer(new URL(String(url))) }) };
});

import ActionLogPage from "./ActionLogPage";

let root: Root | null = null;
let host: HTMLElement | null = null;
type Entry = { at: string; actorRole: string; action: string; subjectRole: string | null; outcome: string; actorName: string | null };
const entry = (n: number, over: Record<string, unknown> = {}): Entry => ({
  at: `2026-11-${String(10 + (n % 15)).padStart(2, "0")}T${String(8 + Math.floor(n / 15)).padStart(2, "0")}:00:00.000Z`,
  actorRole: "institution_admin", action: "rule_published", subjectRole: null, outcome: "completed", actorName: `Osoba ${n}`, ...over,
});

/** Lets the read (and, with a time, the pause after typing) end. */
const settle = (ms = 0) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });
/** Longer than the pause after which a typed name is asked for. */
const TYPED = 400;

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** The server's side of the contract: filters the whole log, newest first, 50 to a page, and 404 past the last page. */
const log = (entries: readonly Entry[]): Answer => async (url) => {
  const { action, actorRole, actorName, page = "1" } = Object.fromEntries(url.searchParams);
  if (actorName !== undefined && actorName.length < 2) return Response.json({ error: "invalid_input" }, { status: 422 });
  const matching = [...entries].sort((a, b) => b.at.localeCompare(a.at)).filter((e) =>
    (action === undefined || e.action === action) && (actorRole === undefined || e.actorRole === actorRole) &&
    (actorName === undefined || (e.actorName !== null && plain(e.actorName).includes(plain(actorName)))));
  const start = (Number(page) - 1) * 50;
  if (start > 0 && start >= matching.length) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ entries: matching.slice(start, start + 50), page: Number(page), pageSize: 50, total: matching.length });
};

async function show(next: Answer) {
  answer = next;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => { root!.render(h(ActionLogPage)); });
  await settle();
}
const text = () => host!.textContent ?? "";
const rowsCount = () => host!.querySelectorAll("ul li").length;
const timeline = () => host!.querySelector(`[role='group'][aria-label="${t.table}"]`);
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label)!;
const click = async (label: string) => { await act(async () => { button(label).click(); }); await settle(); };
const set = async (el: HTMLInputElement | HTMLSelectElement, value: string) => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })); });
  await settle(el instanceof HTMLSelectElement ? 0 : TYPED);
};
const field = (label: string) => host!.querySelector<HTMLInputElement & HTMLSelectElement>(`#${CSS.escape([...host!.querySelectorAll("label")].find((l) => l.textContent === label)!.htmlFor)}`)!;

afterEach(() => { act(() => root?.unmount()); host?.remove(); document.body.innerHTML = ""; root = null; host = null; });

describe("ActionLogPage", () => {
  it("učitavanje: dok odgovor ne stigne kartica je zauzeta, bez tablice", async () => {
    answer = () => new Promise<Response>(() => {});
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root!.render(h(ActionLogPage)); });
    expect(timeline()).toBeNull();
    expect(host.querySelector("[aria-busy='true']")).not.toBeNull();
  });

  it("prazno: kaže da nema radnji i nema filtara", async () => {
    await show(log([]));
    expect(text()).toContain(t.emptyTitle);
    expect(host!.querySelector("[role='search']")).toBeNull();
  });

  it("greška: poruka i ponovni pokušaj čita opet", async () => {
    let calls = 0;
    await show(async (url) => (calls++ === 0 ? Response.json({ error: "unavailable" }, { status: 503 }) : log([entry(1)])(url)));
    expect(text()).toContain(t.unavailable);
    expect(timeline()).toBeNull();
    await click(t.retry);
    expect(rowsCount()).toBe(1);
  });

  it.each([401, 403])("odbijeno %s: kaže da nema ovlasti, bez tablice i bez ponovnog pokušaja", async (status) => {
    await show(async () => Response.json({ error: "forbidden" }, { status }));
    expect(text()).toContain(t.denied);
    expect(timeline()).toBeNull();
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(false);
  });

  it("ime izvršitelja je u retku, filteri sužavaju, a očisti vraća sve", async () => {
    await show(log([entry(1, { actorName: "Ana Primjerić" }), entry(2, { actorName: null, actorRole: "operator", action: "hold_placed" }), entry(3, { actorName: "Željka Ogledna" })]));
    expect(text()).toContain("Ana Primjerić (administrator fakulteta)");
    expect(rowsCount()).toBe(3);
    await click(t.roleChoices.operator);
    expect(rowsCount()).toBe(1);
    await click(t.filterAll);
    await set(field(t.filterName), "primjeric");
    expect(rowsCount()).toBe(1);
    await set(field(t.filterName), "zeljka");
    expect(rowsCount()).toBe(1);
    await set(field(t.filterName), "nitko");
    expect(text()).toContain(t.noMatchTitle);
    expect(timeline()).toBeNull();
    await click(t.filterReset);
    expect(rowsCount()).toBe(3);
  });

  it("ARH-S9d: uz jedan znak imena polje traži još jedan, a popis i stranica ostaju; od drugog znaka pita poslužitelj", async () => {
    const names: (string | null)[] = [];
    const entries = [...Array.from({ length: 30 }, (_, n) => entry(n)), entry(40, { actorName: "Ana Primjerić" })];
    await show((url) => { names.push(url.searchParams.get("actorName")); return log(entries)(url); });
    const hint = () => document.getElementById(field(t.filterName).getAttribute("aria-describedby")!.split(" ")[0]!)!.textContent;
    expect(hint()).toBe(t.filterNameHint);
    await click(t.next);
    await set(field(t.filterName), "a");
    expect(hint()).toBe(t.filterNameShort);
    expect(names).toEqual([null]);
    expect(text()).toContain("Stranica 2 od 2");
    expect(text()).not.toContain(t.unavailable);
    await set(field(t.filterName), "an");
    expect(hint()).toBe(t.filterNameHint);
    expect(names).toEqual([null, "an"]);
    expect(rowsCount()).toBe(1);
    expect(text()).toContain("Ana Primjerić");
    // Back to one character: the whole list again, and the reset still clears the field.
    await set(field(t.filterName), "a");
    expect(names).toEqual([null, "an", null]);
    expect(rowsCount()).toBe(25);
    await click(t.filterReset);
    expect(field(t.filterName).value).toBe("");
    expect(names).toHaveLength(3);
  });

  it("stranice: 30 redaka je 25 + 5, filter vraća na prvu stranicu", async () => {
    await show(log(Array.from({ length: 30 }, (_, n) => entry(n))));
    expect(rowsCount()).toBe(25);
    expect(text()).toContain("Prikazano 1–25 od 30");
    expect([...host!.querySelectorAll("button")].find((b) => b.textContent === t.previous)!.disabled).toBe(true);
    await click(t.next);
    expect(rowsCount()).toBe(5);
    expect(text()).toContain("Stranica 2 od 2");
    await set(field(t.filterAction), "rule_published");
    expect(text()).toContain("Stranica 1 od 2");
  });

  it("ARH-S9d: nova vrsta ima naziv i u filtru je, nepoznata je opisana riječima, a sirovi ključ se ne vidi", async () => {
    await show(log([entry(1), entry(2, { action: "course_setting_changed" }), entry(3, { action: "brand_new_kind" })]));
    expect(rowsCount()).toBe(3);
    expect(host!.innerHTML).not.toContain("brand_new_kind");
    await set(field(t.filterAction), "course_setting_changed");
    expect(rowsCount()).toBe(1);
    expect(timeline()!.textContent).toContain("Postavka kolegija promijenjena");
    await set(field(t.filterAction), "");
    expect(timeline()!.textContent).toContain(t.actions.other);
  });

  it("ARH-S9d: filtar nudi sve imenovane vrste, i one kojih nema na stranici, a ne nudi općenitu", async () => {
    await show(log([entry(1)]));
    const { other: _other, ...named } = t.actions;
    expect([...field(t.filterAction).options].map((o) => o.value)).toEqual(["", ...Object.keys(named)]);
    await set(field(t.filterAction), "course_setting_changed");
    expect(text()).toContain(t.noMatchTitle);
    expect(field(t.filterAction).value).toBe("course_setting_changed");
  });

  it("ARH-S9d: dok se čita novi filtar stari se redci ne vide, a filtri i fokus ostaju", async () => {
    await show(log([entry(1, { actorName: "Ana Primjerić" })]));
    let release = (_: Response) => {};
    let asked: URL | null = null;
    answer = (url) => new Promise<Response>((done) => { asked = url; release = done; });
    const role = button(t.roleChoices.institution_admin);
    role.focus();
    await click(t.roleChoices.institution_admin);
    expect(host!.querySelector("[aria-busy='true']")!.textContent).toBe(t.loading);
    expect(timeline()).toBeNull();
    // The chart above the filters stays, so the filter in use does not move.
    expect(host!.querySelector("figure")).not.toBeNull();
    expect(text()).not.toContain("Ana Primjerić");
    expect(document.activeElement).toBe(role);
    const page = await log([entry(1, { actorName: "Ana Primjerić" })])(asked!);
    await act(async () => { release(page); });
    await settle();
    expect(text()).toContain("Ana Primjerić");
    expect(document.activeElement).toBe(button(t.roleChoices.institution_admin));
  });

  it("ARH-S9d: zakašnjeli odgovor starog filtra ne zamjenjuje novi", async () => {
    const both = [entry(1), entry(2, { action: "hold_placed" })];
    await show(log(both));
    const waiting: ((r: Response) => void)[] = [];
    const urls: URL[] = [];
    answer = (url) => new Promise<Response>((done) => { urls.push(url); waiting.push(done); });
    await set(field(t.filterAction), "rule_published");
    await set(field(t.filterAction), "hold_placed");
    const newer = await log(both)(urls[1]!);
    await act(async () => { waiting[1]!(newer); });
    await settle();
    const older = await log(both)(urls[0]!);
    await act(async () => { waiting[0]!(older); });
    await settle();
    expect(timeline()!.textContent).toContain(t.actions.hold_placed);
    expect(timeline()!.textContent).not.toContain(t.actions.rule_published);
  });

  it("ARH-S9d: greška pri promjeni filtra ostavlja filtre, a ponovni pokušaj čita isti filtar", async () => {
    const good = log([entry(1), entry(2, { actorRole: "operator" })]);
    await show(good);
    answer = async () => Response.json({ error: "unavailable" }, { status: 503 });
    await click(t.roleChoices.operator);
    expect(text()).toContain(t.unavailable);
    expect(host!.querySelector("figure")).toBeNull();
    expect(text()).not.toContain(t.noMatchTitle);
    expect(button(t.roleChoices.operator).getAttribute("aria-pressed")).toBe("true");
    // A second failure must not drop the focus to the page either.
    answer = async () => Response.json({ error: "unavailable" }, { status: 503 });
    await click(t.retry);
    expect(document.activeElement).toBe(host!.querySelector("[role=search]"));
    answer = good;
    await click(t.retry);
    expect(rowsCount()).toBe(1);
    expect(document.activeElement).toBe(host!.querySelector("[role=search]"));
  });

  it("ARH-S9d: prijelaz na drugu stranicu poslužitelja čita opet; unutar iste ne čita", async () => {
    let calls = 0;
    await show((url) => { calls++; return log(Array.from({ length: 60 }, (_, n) => entry(n)))(url); });
    expect(calls).toBe(1);
    await click(t.next);
    expect(calls).toBe(1);
    expect(text()).toContain("Prikazano 26–50 od 60");
    await click(t.next);
    expect(calls).toBe(2);
    expect(rowsCount()).toBe(10);
    expect(text()).toContain("Prikazano 51–60 od 60");
  });

  it("ARH-S9d: kad se dnevnik skrati, stranica koje više nema vraća na prvu", async () => {
    await show(log(Array.from({ length: 60 }, (_, n) => entry(n))));
    await click(t.next);
    answer = log([entry(1)]);
    await click(t.next);
    await settle();
    expect(rowsCount()).toBe(1);
    expect(text()).toContain("Prikazano 1–1 od 1");
  });

  it("ARH-S9d: na engleskom su nazivi vrsta engleski", async () => {
    window.localStorage.setItem(LOCALE_KEY, "en");
    try {
      answer = log([entry(1, { action: "mentor_substitution_ended" }), entry(2, { action: "brand_new_kind" })]);
      host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      await act(async () => { root!.render(h(LocaleProvider, null, h(ActionLogPage))); });
      await settle();
      expect(text()).toContain("Mentor substitution ended");
      expect(text()).toContain("Another recorded action");
    } finally {
      window.localStorage.removeItem(LOCALE_KEY);
    }
  });

  it("ARH-S9d: vrsta koja nije kod (slobodan tekst) i dalje je izvan ugovora", async () => {
    await show(log([entry(1, { action: "Ana Ogledna" })]));
    expect(text()).toContain(t.unavailable);
  });

  it("popis po danima: najnovija radnja je prva, subjekt samo kad ga poslužitelj da", async () => {
    await show(log([entry(1), entry(3, { actorName: "Ana Ogledna", action: "role_confirmed", subjectRole: "teacher" })]));
    const items = [...host!.querySelectorAll("ul li")].map((li) => li.textContent ?? "");
    expect(items[0]).toContain(`${t.subject}: nastavnik`);
    expect(items[1]).not.toContain(t.subject);
    expect(host!.querySelector("figure")?.textContent).toContain(t.perDay);
    expect(text()).not.toContain(t.partNote);
  });

  it("graf prati filtre, a uz više od jedne stranice poslužitelja kaže da su rubni dani možda nepotpuni", async () => {
    // One entry of the 51 has another kind, so that filter leaves exactly 50.
    await show(log(Array.from({ length: 51 }, (_, n) => entry(n, n === 0 ? { action: "hold_placed" } : {}))));
    expect(text()).toContain(t.partNote);
    await set(field(t.filterAction), "rule_published");
    expect(text()).toContain("od 50");
    expect(host!.querySelector("figure")).not.toBeNull();
    expect(text()).not.toContain(t.partNote);
    await set(field(t.filterName), "nitko");
    expect(host!.querySelector("figure")).toBeNull();
  });

  it("odgovor sa studentskim poljem izvan ugovora je 'nedostupno', ne prikaz", async () => {
    await show(log([entry(1, { studentName: "x" })]));
    expect(text()).toContain(t.unavailable);
  });
});
