// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", async (original) => ({ ...await original<object>(), useDetails: () => ({ kind: "loading" }) }));
vi.mock("../read/paper", () => ({ paperReader: () => ({ text: async () => null, cover: async () => null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("./Guide", () => ({ Guide: () => null }));
import { installFakePlanServer } from "./plan-fake.test-support";
import { setPlanClient } from "./plan-store";
import { button, clean, key, mountDesk, press, task, titles, field, type as typeValue } from "./task-desk.test-support";

beforeEach(() => { window.localStorage.clear(); installFakePlanServer(); });
afterEach(() => { clean(); setPlanClient(null); });


const rows = [
  task(1, "zadatak", 1, "Zora", { course: "Fizika" }),
  task(2, "rad", 6, "Ana", { course: "Fizika" }),
  task(3, "rad", 7, "Bura", { course: "Engleski" }),
];

it("keeps a single live panel, restores the initial session and returns focus", async () => {
  const { host } = await mountDesk(rows);
  const trigger = button(host, "Filtri");
  await press(trigger);
  const panel = host.querySelector<HTMLElement>('aside[aria-label="Postavke popisa"]')!;
  await press(button(panel, "Idućih 7 dana"));
  await press(button(panel, "Započeto"));
  expect(titles(host)).toEqual(["Ana"]);
  expect(panel.querySelector("footer")?.textContent).toContain("1 od 3");
  await press(button(panel, "Otvori Prikaz"));
  expect(panel.querySelectorAll("svg")).toHaveLength(6);
  await press(button(panel, "Kompaktno"));
  await press(button(panel, "Promijeni visinu panela"));
  expect(panel.dataset.size).toBe("2");
  await press(button(panel, "Otvori Filtri"));
  expect(button(panel, "Započeto").getAttribute("aria-pressed")).toBe("true");
  await press(button(panel, "Poništi promjene"));
  expect(panel.isConnected).toBe(false);
  expect(host.querySelector("[data-view]")?.getAttribute("data-view")).toBe("Popis");
  expect(titles(host)).toEqual(["Zora", "Ana", "Bura"]);
  expect(document.activeElement).toBe(trigger);
});

it("applies the second criterion only for ties, independently of primary direction", async () => {
  const { host } = await mountDesk(rows);
  await press(button(host, "Način poretka, Poredaj"));
  await press(button(host, "Po kolegiju"));
  const details = [...host.querySelectorAll("aside details")].find(node => node.textContent?.includes("Kod jednakih vrijednosti"))!;
  await press(button(details, "Naziv ↑"));
  expect(titles(host)).toEqual(["Bura", "Ana", "Zora"]);
  await press(button(host, "Ž → A"));
  expect(titles(host)).toEqual(["Ana", "Zora", "Bura"]);
  await key(details, "Escape");
  expect(host.querySelector("aside[popover]")).toBeNull();
});

it("filters by the civil date and clears the active chip", async () => {
  const { host } = await mountDesk(rows);
  await press(button(host, "Filtri"));
  await press(button(host, "Odaberi datum"));
  const calendar = host.querySelector("aside dialog")!;
  await press(calendar.querySelectorAll("tbody button")[7]!);
  expect(calendar.isConnected).toBe(false);
  expect(titles(host)).toEqual(["Ana"]);
  await press(button(host, "Ukloni Rok"));
  expect(titles(host)).toHaveLength(3);
});

it("navigates the visible grid in order and returns to the cards", async () => {
  const { host } = await mountDesk(rows);
  await press(button(host, "Prikaz"));
  const panel = host.querySelector("aside")!;
  await press(button(panel, "Mreža"));
  await press(button(panel, "Gotovo"));
  await press(host.querySelector('button[id^="mz-"]')!);
  expect(button(host, "Prethodni zadatak").hasAttribute("disabled")).toBe(true);
  await press(button(host, "Sljedeći zadatak"));
  expect(host.querySelector('nav[aria-label="Kretanje po zadacima"] span')?.textContent).toBe("2 / 3");
  await press(button(host, "Natrag u mrežu"));
  expect(host.querySelector('nav[aria-label="Kretanje po zadacima"]')).toBeNull();
});

it("ranks revision work before priority and compares completed step ratios", async () => {
  const {compareTasks,initial}=await import("./task-options");
  const a=rows[0]!, b=rows[1]!;
  const rank=(r:typeof a)=>r.id===a.id?1:0;
  const done=(r:typeof a)=>r.id===a.id?0.25:0.5;
  expect(compareTasks(a,b,{...initial,sort:"Dorade i prioriteti"},rank,done)).toBeLessThan(0);
  expect(compareTasks(a,b,{...initial,sort:"Napredak"},rank,done)).toBeGreaterThan(0);
  expect(compareTasks(a,b,{...initial,sort:"Napredak",reverse:true},rank,done)).toBeLessThan(0);
});

it("keeps a saved layout apart from filters, restores it after a fresh visit, and can undo the write", async () => {
  const { notePagePerson } = await import("../../../../../../src/client/page-person.ts");
  const { readDefaults } = await import("./display-preferences");
  const who = "a".repeat(64);
  notePagePerson(who);
  try {
    let { host } = await mountDesk(rows);
    await press(button(host, "Filtri"));
    await press(button(host, "Započeto"));
    await press(button(host, "Otvori Prikaz"));
    await press(button(host, "Mreža"));
    await press(button(host, "Detaljno"));
    await press(button(host, "Postavi kao zadano"));
    expect(readDefaults(who).screen).toEqual({ mode: "Mreža", tile: "Velika", size: "", strip: "" });
    await press(button(host, "Prikaz"));
    await press(button(host, "Kompaktno"));
    await press(button(host, "Postavi kao zadano"));
    await press(button(host, "Prikaz"));
    await press(button(host, "Poništi posljednju promjenu prikaza"));
    expect(readDefaults(who).screen?.mode).toBe("Mreža");
    clean();
    host = (await mountDesk(rows)).host;
    const desk = host.querySelector<HTMLElement>("[data-task-layout]")!;
    expect(desk.dataset.view).toBe("Mreža");
    expect(desk.dataset.tile).toBe("Velika");
    expect(desk.querySelectorAll("li[data-kind]")).toHaveLength(3);
  } finally { clean(); notePagePerson(null); }
});

it("resolves device before page before shared, rejects stale writes and isolates signed-in people", async () => {
  const { notePagePerson } = await import("../../../../../../src/client/page-person.ts");
  const { readDefaults, resolveLayout, writeDefaults } = await import("./display-preferences");
  const who = "b".repeat(64);
  notePagePerson(who);
  try {
    const initialDefaults = { global: { mode: "Kompaktno" }, screen: { mode: "Mreža" }, mobitel: { mode: "Kalendar" } } as const;
    expect(writeDefaults(who, {}, initialDefaults)).toBe(true);
    const saved = readDefaults(who);
    expect(resolveLayout(saved, "mobitel").mode).toBe("Kalendar");
    expect(resolveLayout(saved, "tablet").mode).toBe("Mreža");
    expect(writeDefaults(who, {}, {})).toBe(false);
    expect(writeDefaults(who, saved, { global: saved.global })).toBe(true);
    expect(resolveLayout(readDefaults(who), "tablet").mode).toBe("Kompaktno");
    notePagePerson("c".repeat(64));
    expect(readDefaults(who)).toEqual({});
    expect(writeDefaults(who, {}, initialDefaults)).toBe(false);
  } finally { clean(); notePagePerson(null); }
});

it("sorts dates independently of manual order and keeps undated work last", async () => {
  const {compareTasks,initial}=await import("./task-options");
  const a=rows[0]!, b=rows[1]!, undated={...a,dueAt:""};
  const rank=()=>0;
  const byDate={...initial,sort:"Po roku"};
  expect(compareTasks(a,b,byDate,rank,rank)).toBeLessThan(0);
  expect(compareTasks(a,b,{...byDate,reverse:true},rank,rank)).toBeGreaterThan(0);
  expect(compareTasks(undated,b,{...byDate,reverse:true},rank,rank)).toBeGreaterThan(0);
});

it("dismisses the date picker independently of the filter panel", async () => {
  const { host } = await mountDesk(rows);
  await press(button(host, "Filtri"));
  await press(button(host, "Odaberi datum"));
  const dialog = host.querySelector("aside dialog")!;
  await press(button(dialog, "Sljedeći mjesec"));
  await key(dialog, "Escape");
  expect(dialog.isConnected).toBe(false);
  expect(host.querySelector("aside[popover]")).not.toBeNull();
  expect(titles(host)).toHaveLength(3);
});

it("keeps the panel open for saved filters and confirms removal", async () => {
  const { notePagePerson } = await import("../../../../../../src/client/page-person.ts");
  const { readFilters } = await import("./saved-filters");
  const who = "e".repeat(64);
  notePagePerson(who);
  try {
    const { host } = await mountDesk(rows);
    await press(button(host, "Filtri"));
    const panel = host.querySelector("aside[popover]")!;
    await press(button(panel, "Fizika"));
    await press(button(panel, "Započeto"));
    panel.querySelector<HTMLInputElement>('input[aria-label="Naziv kombinacije"]')!.value = "Jedan";
    await press(button(panel, "Spremi filtar"));
    expect(readFilters(who)[0]).toMatchObject({ name: "Jedan", course: "Fizika", deadline: "Započeto" });
    await press(button(panel, "Ukloni filtre"));
    expect(titles(host)).toHaveLength(3);
    await press(button(panel, "Jedan"));
    expect(titles(host)).toEqual(["Ana"]);
    expect(panel.isConnected).toBe(true);
    await press(button(panel, "Obriši"));
    expect(readFilters(who)).toHaveLength(1);
    await press(button(panel, "Potvrdi brisanje"));
    expect(readFilters(who)).toHaveLength(0);
  } finally { clean(); notePagePerson(null); }
});

it("reorders the visible table and rolls back the card and column choices together", async () => {
  const { host } = await mountDesk(rows);
  await press(button(host, "Prikaz"));
  const panel = host.querySelector("aside[popover] > div:not([hidden]):not([role])")!;
  await press(button(panel, "Mreža"));
  await press(button(panel, "Detaljno"));
  await press(button(panel, "Broj riječi"));
  expect(button(panel, "Broj riječi").getAttribute("aria-pressed")).toBe("true");
  await press(button(panel, "Tablica"));
  await press(button(panel, "Pomakni dolje · Kolegij"));
  const order = () => [...host.querySelectorAll('[aria-label="Poredaj po stupcu"] button')].map(b => b.textContent);
  expect(order().slice(0, 3)).toEqual(["Zadatak","Rok","Kolegij"]);
  await press(button(panel, "Kolegij"));
  expect(order()).not.toContain("Kolegij");
  await press(button(host, "Poništi promjene"));
  expect(host.querySelector("[data-view]")?.getAttribute("data-view")).toBe("Popis");
  await press(button(host, "Prikaz"));
  await press(button(host, "Tablica"));
  expect(order().slice(0, 3)).toEqual(["Zadatak","Kolegij","Rok"]);
});

it("persists only supported column widths, layout fields and split ratios", async () => {
  const { layoutOf } = await import("./display-preferences");
  const { initial } = await import("./task-options");
  const layout = layoutOf({ ...initial, ratio: 56, layout: {
    tasks: ["course","unexpected","course"], drafts: [],
    phone: { columns: [2,0,1,1,17], widths: [1.3,0,-1,.75] },
  } });
  expect(layout.ratio).toBe(56);
  expect(layout.layout).toEqual({ tasks: ["course"], drafts: [],
    phone: { columns: [2,1], widths: [1.3,1,1,.75] } });
  expect(layoutOf({ ...initial, ratio: 130 }).ratio).toBeUndefined();
});

it("remembers five distinct searches only after opt-in and clears suggestions on opt-out", async () => {
  const { notePagePerson } = await import("../../../../../../src/client/page-person.ts");
  const { historyEnabled } = await import("./TaskSearch");
  const who = "d".repeat(64);
  notePagePerson(who);
  try {
    const { host } = await mountDesk(rows);
    const input = field(host);
    const choose = async (value: string) => {
      await press(button(host, "Prikaz"));
      const select = host.querySelector<HTMLOptionElement>('aside option[value="on"]')!.parentElement as HTMLSelectElement;
      await act(async () => {
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
    };
    expect(input.hasAttribute("list")).toBe(false);
    await choose("on");
    await press(button(host, "Poništi promjene"));
    expect(historyEnabled(who)).toBe(false);
    await choose("on");
    await press(button(host, "Postavi kao zadano"));
    expect(historyEnabled(who)).toBe(true);
    for (const text of ["jedan","dva","tri","četiri","pet","šest","  dva "]) {
      await typeValue(input, text);
      await act(async () => { input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    }
    expect([...host.querySelectorAll("datalist option")].map(el => el.getAttribute("value")))
      .toEqual(["dva","šest","pet","četiri","tri"]);
    await typeValue(input, "");
    await choose("off");
    await press(button(host, "Postavi kao zadano"));
    expect(host.querySelector("datalist")).toBeNull();
    await choose("on");
    await press(button(host, "Postavi kao zadano"));
    expect(host.querySelectorAll("datalist option")).toHaveLength(0);
  } finally { clean(); notePagePerson(null); }
});
