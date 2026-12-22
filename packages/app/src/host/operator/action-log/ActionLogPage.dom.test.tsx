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
let answer: () => Promise<Response> = async () => Response.json({});
vi.mock("./read", async (original) => {
  const real = await original<typeof import("./read")>();
  return { ...real, readActionLog: () => real.readActionLog({ baseUrl: "https://ductura.example.invalid", fetchImpl: () => answer() }) };
});

import ActionLogPage from "./ActionLogPage";

let root: Root | null = null;
let host: HTMLElement | null = null;
const entry = (n: number, over: Record<string, unknown> = {}) => ({
  at: `2026-11-${String(10 + (n % 15)).padStart(2, "0")}T${String(8 + Math.floor(n / 15)).padStart(2, "0")}:00:00.000Z`,
  actorRole: "institution_admin", action: "rule_published", subjectRole: null, outcome: "completed", actorName: `Osoba ${n}`, ...over,
});

async function show(next: () => Promise<Response>) {
  answer = next;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => { root!.render(h(ActionLogPage)); });
  await act(async () => {});
}
const text = () => host!.textContent ?? "";
const rowsCount = () => host!.querySelectorAll("ul li").length;
const timeline = () => host!.querySelector(`[role='group'][aria-label="${t.table}"]`);
const click = async (label: string) => { await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); }); };
const set = async (el: HTMLInputElement | HTMLSelectElement, value: string) => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })); });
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
    await show(async () => Response.json({ entries: [], truncated: false }));
    expect(text()).toContain(t.emptyTitle);
    expect(host!.querySelector("[role='search']")).toBeNull();
  });

  it("greška: poruka i ponovni pokušaj čita opet", async () => {
    let calls = 0;
    await show(async () => (calls++ === 0 ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json({ entries: [entry(1)], truncated: false })));
    expect(text()).toContain(t.unavailable);
    expect(timeline()).toBeNull();
    await click(t.retry);
    await act(async () => {});
    expect(rowsCount()).toBe(1);
  });

  it.each([401, 403])("odbijeno %s: kaže da nema ovlasti, bez tablice i bez ponovnog pokušaja", async (status) => {
    await show(async () => Response.json({ error: "forbidden" }, { status }));
    expect(text()).toContain(t.denied);
    expect(timeline()).toBeNull();
    expect([...host!.querySelectorAll("button")].some((b) => b.textContent === t.retry)).toBe(false);
  });

  it("ime izvršitelja je u retku, filteri sužavaju, a očisti vraća sve", async () => {
    await show(async () => Response.json({ truncated: false, entries: [entry(1, { actorName: "Ana Primjerić" }), entry(2, { actorName: null, actorRole: "operator", action: "hold_placed" }), entry(3, { actorName: "Željka Ogledna" })] }));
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

  it("stranice: 30 redaka je 25 + 5, filter vraća na prvu stranicu", async () => {
    await show(async () => Response.json({ truncated: false, entries: Array.from({ length: 30 }, (_, n) => entry(n)) }));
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
    await show(async () => Response.json({ truncated: false, entries: [entry(1), entry(2, { action: "course_setting_changed" }), entry(3, { action: "brand_new_kind" })] }));
    expect(rowsCount()).toBe(3);
    expect([...field(t.filterAction).options].map((o) => o.textContent)).toEqual([t.filterAll, t.actions.rule_published, t.actions.course_setting_changed, t.actions.other]);
    expect(host!.innerHTML).not.toContain("brand_new_kind");
    await set(field(t.filterAction), "course_setting_changed");
    expect(rowsCount()).toBe(1);
    expect(timeline()!.textContent).toContain("Postavka kolegija promijenjena");
    await set(field(t.filterAction), "other");
    expect(rowsCount()).toBe(1);
    expect(timeline()!.textContent).toContain(t.actions.other);
  });

  it("ARH-S9d: stariji poslužitelj ne šalje nove vrste, pa ih filtar ne nudi", async () => {
    await show(async () => Response.json({ truncated: false, entries: [entry(1)] }));
    expect([...field(t.filterAction).options].map((o) => o.value)).toEqual(["", "rule_published"]);
  });

  it("ARH-S9d: na engleskom su nazivi vrsta engleski", async () => {
    window.localStorage.setItem(LOCALE_KEY, "en");
    try {
      answer = async () => Response.json({ truncated: false, entries: [entry(1, { action: "mentor_substitution_ended" }), entry(2, { action: "brand_new_kind" })] });
      host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      await act(async () => { root!.render(h(LocaleProvider, null, h(ActionLogPage))); });
      await act(async () => {});
      expect(text()).toContain("Mentor substitution ended");
      expect(text()).toContain("Another recorded action");
    } finally {
      window.localStorage.removeItem(LOCALE_KEY);
    }
  });

  it("ARH-S9d: vrsta koja nije kod (slobodan tekst) i dalje je izvan ugovora", async () => {
    await show(async () => Response.json({ truncated: false, entries: [entry(1, { action: "Ana Ogledna" })] }));
    expect(text()).toContain(t.unavailable);
  });

  it("popis po danima: najnovija radnja je prva, subjekt samo kad ga poslužitelj da", async () => {
    await show(async () => Response.json({ truncated: false, entries: [entry(1), entry(3, { actorName: "Ana Ogledna", action: "role_confirmed", subjectRole: "teacher" })] }));
    const items = [...host!.querySelectorAll("ul li")].map((li) => li.textContent ?? "");
    expect(items[0]).toContain(`${t.subject}: nastavnik`);
    expect(items[1]).not.toContain(t.subject);
    expect(host!.querySelector("figure")?.textContent).toContain(t.perDay);
    expect(text()).not.toContain(t.partNote);
  });

  it("graf prati filtre, a skraćen popis kaže da je najstariji dan možda nepotpun", async () => {
    await show(async () => Response.json({ truncated: true, entries: [entry(1), entry(2, { actorRole: "operator" })] }));
    expect(text()).toContain(t.partNote);
    await set(field(t.filterName), "nitko");
    expect(host!.querySelector("figure")).toBeNull();
  });

  it("odgovor sa studentskim poljem izvan ugovora je 'nedostupno', ne prikaz", async () => {
    await show(async () => Response.json({ truncated: false, entries: [entry(1, { studentName: "x" })] }));
    expect(text()).toContain(t.unavailable);
  });
});
