// @vitest-environment jsdom
// FUN-MOJ-TJEDAN: deadlines and planned steps on the right days, week navigation and toggling a step.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
import { computed, parseCss } from "../css-test-helpers";
import { ReturnContext } from "../../shared/return-state";
import { revisionWeekRows, WeekDesk } from "./WeekPage";
import { dayFraction, deadlinesAfter, withoutDone } from "./week-items";
import { installFakePlanServer, settlePlans, type FakePlanServer } from "./plan-fake.test-support";
import { setPlanClient } from "./plan-store";
import { flatRows, type TaskRow } from "./model";
import * as notices from "../../../../../../src/client/student-notice.ts";
import { forgetDetails } from "./details";
import * as nextRead from "./next-read";
import * as courseRead from "../courses/read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
let server: FakePlanServer;
beforeEach(() => { window.localStorage.clear(); server = installFakePlanServer(); });
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; setPlanClient(null); });

// Wednesday 16 December 2026; the week runs 14 to 20 December.
const NOW = Date.parse("2026-12-16T10:00:00.000Z");
const A = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const B = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d82";
const row = (id: string, title: string, dueAt: string, extra: Partial<TaskRow> = {}): TaskRow => ({
  id, title, course: "Probni kolegij", dueAt, kind: "zadatak", extended: false, practice: false, ...extra,
} as unknown as TaskRow);
const rows = [
  row(A, "Probni esej", "2026-12-17T22:59:00.000Z"), // Thursday 23:59 in Zagreb... 17th 23:59
  row(B, "Druga zadaća", "2026-12-23T10:00:00.000Z"), // next week
];

async function mount(list: TaskRow[] = rows) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(WeekDesk, { rows: list, now: NOW, base: "/aplikacija" as never })); await settlePlans(); });
  return host;
}
const click = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); await settlePlans(); }); };
const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const day = (host: HTMLElement, name: string) => [...host.querySelectorAll("ol > li")].find((li) => li.querySelector("h2")?.textContent?.startsWith(name)) as HTMLElement;

describe("Prijedlog dana za pisanje", () => {
  const offer = (id: string, words: number, deadlineDay: string) => server.suggest(id, { status: "planned", wordGoal: words, today: "2026-12-16", deadlineDay, steps: [{ day: deadlineDay, words }] });
  const strip = (host: HTMLElement) => host.querySelector('section[aria-label="Prijedlog dana za pisanje"]');

  it("shows the days before anything is saved, and adds them to the plan on one press", async () => {
    offer(B, 900, "2026-12-23");
    const host = await mount([row(B, "Druga zadaća", "2026-12-23T10:00:00.000Z")]);
    expect(strip(host)?.textContent).toContain("Druga zadaća: cilj je 900 riječi, rok 23. 12.");
    expect(day(host, "Nedjelja")?.textContent).toContain("Prijedlogdo 600 riječi");
    expect(server.steps(B)).toEqual([]);
    await click(button(host, "Dodaj u plan"));
    expect(server.steps(B).map((step) => [step.day, step.text])).toEqual([["2026-12-17", "Doći do 300 riječi"], ["2026-12-20", "Doći do 600 riječi"], ["2026-12-22", "Doći do 900 riječi"]]);
    expect(strip(host)).toBeNull();
    expect([...host.querySelectorAll('p[role="status"]')].map((p) => p.textContent).join("")).toContain("Dani su dodani");
  });

  it("goes to the next work on Ne sada and is silent without a goal or without a count of a started work", async () => {
    offer(A, 500, "2026-12-17"); offer(B, 900, "2026-12-23");
    const host = await mount();
    expect(strip(host)?.textContent).toContain("Probni esej");
    await click(button(host, "Ne sada"));
    expect(strip(host)?.textContent).toContain("Druga zadaća");
    await click(button(host, "Ne sada"));
    expect(strip(host)).toBeNull();
    expect([server.steps(A), server.steps(B)]).toEqual([[], []]);
  });

  it("does not guess for a started work whose words are not known", async () => {
    offer(A, 500, "2026-12-17");
    expect(strip(await mount([row(A, "Probni esej", "2026-12-17T22:59:00.000Z", { kind: "rad" })]))).toBeNull();
  });
});

describe("Koraci s prošlih dana", () => {
  const strip = (host: HTMLElement) => host.querySelector('section[aria-label="Koraci s prošlih dana"]');
  const seed = () => server.seed(B, [
    { id: "s1", text: "Pročitati izvore", done: false, day: "2026-12-10" }, { id: "s2", text: "Napisati uvod", done: false, day: "2026-12-14" },
    { id: "s3", text: "Gotov korak", done: true, day: "2026-12-11" }, { id: "s4", text: "Pregledati", done: false, day: "2026-12-17" }]);

  it("names them over the week and moves them to free days before the deadline on one press", async () => {
    seed();
    const host = await mount();
    expect([...strip(host)!.querySelectorAll("li")].map((li) => li.textContent)).toEqual([expect.stringContaining("Pročitati izvore"), expect.stringContaining("Napisati uvod")]);
    await click(button(host, "Prebaci na sljedeće dane"));
    expect(server.steps(B).map((step) => step.day)).toEqual(["2026-12-16", "2026-12-18", "2026-12-11", "2026-12-17"]);
    expect(strip(host)).toBeNull();
    expect([...host.querySelectorAll('p[role="status"]')].map((p) => p.textContent).join("")).toContain("Koraci su prebačeni");
  });

  it("ticks one as done where it stands", async () => {
    seed();
    const host = await mount();
    await click(strip(host)!.querySelector('input[type="checkbox"]'));
    expect(server.steps(B)[0]).toMatchObject({ id: "s1", done: true, day: "2026-12-10" });
    expect(strip(host)?.textContent).not.toContain("Pročitati izvore");
  });
});

describe("Moj tjedan", () => {
  it("previews a hovered date without changing the selection and ignores a passing touch", async () => {
    const host = await mount();
    await click(button(host, "Kalendar"));
    const date = host.querySelector('button[aria-label*="17. prosinca"]')!;
    const pointer = (kind: string, type: string) => act(() => {
      date.dispatchEvent(Object.assign(new Event(kind, { bubbles: true }), { pointerType: type }));
    });
    pointer("pointerover", "touch");
    expect(host.querySelector("ol")?.textContent).not.toContain("Probni esej");
    pointer("pointerover", "mouse");
    expect(host.querySelector("ol")?.textContent).toContain("Probni esej");
    expect(date.getAttribute("aria-pressed")).toBe("false");
    pointer("pointerout", "mouse");
    expect(host.querySelector("ol")?.textContent).not.toContain("Probni esej");
    await click(date);
    pointer("pointerout", "mouse");
    expect(date.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("ol a")?.getAttribute("href")).toContain(A);
  });

  it("previews from the keyboard, marks both kinds of activity and retains a pinned selection", async () => {
    server.seed(B, [
      { id: "s1", text: "Provjeriti izvore", done: false, day: "2026-12-17" },
    ]);
    const host = await mount();
    await click(button(host, "Kalendar"));
    const today = host.querySelector<HTMLButtonElement>('button[aria-current="date"]')!;
    const tomorrow = host.querySelector<HTMLButtonElement>('button[aria-label*="17. prosinca"]')!;
    act(() => today.focus());
    const key = (key: string) => act(() => {
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    });
    key("ArrowRight");
    expect(document.activeElement).toBe(tomorrow);
    expect(tomorrow.getAttribute("aria-label")).toContain("Rokovi: 1. Koraci plana: 1.");
    expect(tomorrow.querySelectorAll("[data-mark=deadline]")).toHaveLength(1);
    expect(tomorrow.querySelectorAll("[data-mark=step]")).toHaveLength(1);
    expect(host.querySelector("ol")?.textContent).toContain("Provjeriti izvore");
    key("Escape");
    expect(host.querySelector("ol")?.textContent).not.toContain("Provjeriti izvore");
    await click(tomorrow);
    act(() => tomorrow.blur());
    expect([...host.querySelectorAll("ol a")].map(a => a.getAttribute("href")?.split("/").pop())).toEqual([A, B]);
    await click(host.querySelector('ol [role="checkbox"]'));
    expect(server.steps(B)[0]?.done).toBe(true);
  });

  it("carries keyboard focus across year boundaries without committing a preview", async () => {
    const host = await mount();
    await click(button(host, "Kalendar"));
    const date = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label*="${label}"]`)!;
    const key = (key: string) => act(() => {
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    });
    const last = date("31. prosinca 2026.");
    await click(last);
    act(() => last.focus());
    key("ArrowRight");
    expect(document.activeElement).toBe(date("1. siječnja 2027."));
    expect(date("1. siječnja 2027.").getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelectorAll('button[aria-controls="month-agenda"][tabindex="0"]')).toHaveLength(1);
    key("ArrowUp");
    expect(document.activeElement).toBe(date("25. prosinca 2026."));
    key("ArrowDown");
    expect(document.activeElement).toBe(date("1. siječnja 2027."));
    key("Escape");
    expect(document.activeElement).toBe(date("31. prosinca 2026."));
    expect(date("31. prosinca 2026.").getAttribute("aria-pressed")).toBe("true");
    key("ArrowRight");
    await click(date("1. siječnja 2027."));
    key("ArrowLeft");
    expect(document.activeElement).toBe(date("31. prosinca 2026."));
    act(() => (document.activeElement as HTMLElement).blur());
    expect(date("1. siječnja 2027.").getAttribute("aria-pressed")).toBe("true");
  });

  it("previews month and week boundaries and keeps selection until confirmation", async () => {
    const host = await mount();
    await click(button(host, "Kalendar"));
    const date = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label*="${label}"]`)!;
    const move = (key: string, label: string) => {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      act(() => { document.activeElement?.dispatchEvent(event); });
      expect(event.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(date(label));
    };
    const last = date("31. prosinca 2026.");
    await click(last);
    act(() => last.focus());
    move("Home", "28. prosinca 2026.");
    move("End", "3. siječnja 2027.");
    move("Escape", "31. prosinca 2026.");
    move("PageDown", "31. siječnja 2027.");
    move("PageDown", "28. veljače 2027.");
    move("PageUp", "28. siječnja 2027.");
    expect(date("28. siječnja 2027.").getAttribute("aria-pressed")).toBe("false");
    move("Escape", "31. prosinca 2026.");
    expect(date("31. prosinca 2026.").getAttribute("aria-pressed")).toBe("true");
  });

  it("restores only a chosen date, not the last preview, on returning to this visit", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const visits = new Map<string, Map<string, unknown>>();
    const show = () => {
      root = createRoot(host);
      act(() => root?.render(h(ReturnContext.Provider, { value: visits },
        h(WeekDesk, { rows, now: NOW, base: "/aplikacija" }))));
    };
    show();
    await click(button(host, "Kalendar"));
    await click(button(host, "Sljedeći mjesec"));
    await click(host.querySelector('button[aria-label*="13. siječnja"]'));
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label*="14. siječnja"]')?.focus());
    act(() => root?.unmount());
    show();
    expect(host.querySelector('button[aria-label*="13. siječnja"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("ol")?.textContent).toContain("13. 1.");
  });

  it("keeps the selected deadline when switching from month to week and crosses the year boundary", async () => {
    const host = await mount();
    await click(button(host, "Kalendar"));
    await click(host.querySelector('button[aria-label*="23. prosinca"]'));
    expect(host.querySelector("ol")?.textContent).toContain("Druga zadaća");
    await click(button(host, "Sljedeći mjesec"));
    expect(host.querySelector('button[aria-label*="1. siječnja 2027."]')).not.toBeNull();
    await click(button(host, "Prethodni mjesec"));
    await click(host.querySelector('button[aria-label*="23. prosinca"]'));
    await click(button(host, "Tjedan"));
    expect(day(host, "Srijeda").textContent).toContain("Druga zadaća");
  });

  it("shows seven days with the deadline on its own day and today marked in words", async () => {
    const host = await mount();
    expect(host.textContent).toContain("Tjedan 14. do 20. prosinca 2026.");
    expect([...host.querySelectorAll("ol > li > h2")].map((el) => el.textContent?.split(" ")[0]?.replace(/\d.*/, ""))).toHaveLength(7);
    expect(day(host, "Četvrtak").textContent).toContain("Probni esej");
    expect(day(host, "Četvrtak").textContent).toContain("do 23:59");
    expect(day(host, "Srijeda").textContent).toContain("Danas");
    expect(day(host, "Srijeda").getAttribute("aria-current")).toBe("date");
    expect(day(host, "Srijeda").textContent).toContain("Nema rokova ni planiranih koraka.");
    expect(host.querySelector("ol")?.textContent).not.toContain("Druga zadaća");
    expect(host.querySelector("a")?.getAttribute("href")).toContain(A);
  });
  it("puts a planned step on its day, toggles it and keeps the day and the other steps", async () => {
    server.seed(A, [
      { id: "s1", text: "Napisati uvod", done: false, day: "2026-12-15" },
      { id: "s2", text: "Lektura", done: false },
    ]);
    const host = await mount();
    expect(day(host, "Utorak").textContent).toContain("Napisati uvod");
    expect(host.textContent).not.toContain("Lektura");
    await click(day(host, "Utorak").querySelector("[role=checkbox]"));
    expect(server.steps(A)).toEqual([
      { id: "s1", text: "Napisati uvod", done: true, day: "2026-12-15" },
      { id: "s2", text: "Lektura", done: false },
    ]);
    expect(day(host, "Utorak").querySelector("[role=checkbox]")?.getAttribute("aria-checked")).toBe("true");
    // A finished step claims nothing of the submission.
    expect(host.textContent).not.toMatch(/predan/i);
  });
  it("moves between weeks and back", async () => {
    const host = await mount();
    expect(button(host, "Ovaj tjedan")?.disabled).toBe(true);
    await click(button(host, "Sljedeći tjedan"));
    expect(host.textContent).toContain("Tjedan 21. do 27. prosinca 2026.");
    expect(day(host, "Srijeda").textContent).toContain("Druga zadaća");
    expect(day(host, "Srijeda").getAttribute("aria-current")).toBeNull();
    await click(button(host, "Prethodni tjedan"));
    await click(button(host, "Prethodni tjedan"));
    expect(host.textContent).toContain("Tjedan 7. do 13. prosinca 2026.");
    await click(button(host, "Ovaj tjedan"));
    expect(host.textContent).toContain("Tjedan 14. do 20. prosinca 2026.");
  });
  it("never calls a work late when its state is not known, and says a passed open one has passed", async () => {
    const old = "2026-12-14T10:00:00.000Z";
    const host = await mount([row(A, "Nepoznato", old, { unknown: true } as never), row(B, "Otvoreno", old)]);
    const monday = day(host, "Ponedjeljak").textContent ?? "";
    expect(monday).toContain("Stanje rada trenutno nije poznato");
    expect(monday.match(/Rok je prošao/g)).toHaveLength(1);
  });

  it("keeps the week arrows on one line beside the title, with their full names", async () => {
    const host = await mount();
    const group = host.querySelector('header [role="group"][aria-label="Odabir tjedna"]')!;
    expect([...group.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Prethodni tjedan", "Ovaj tjedan", "Sljedeći tjedan"]);
    expect(css).toMatch(/\.nav \{ display: flex; flex: none/);
    expect(css).not.toMatch(/\.nav \{[^}]*flex-wrap: wrap/);
  });

  const css = readFileSync(join(process.cwd(), "src/host/student/home/WeekPage.module.css"), "utf8");
  it("keeps week and month controls touch-sized on narrow screens and rotated phones", () => {
    const rules = parseCss(css);
    const touch = "(max-width: 768px), (pointer: coarse)";
    for (const selector of [".under a", ".under button", ".add", ".near button"]) {
      expect(computed(rules, selector, touch)["min-height"]).toBe("44px");
    }
    expect(computed(rules, ".under button", touch)["min-width"]).toBe("44px");
    // The arrows, the tabs and the steps take their 44 px from the shared look.
    const look = parseCss(readFileSync(join(process.cwd(), "src/host/student/look/look.module.css"), "utf8"));
    expect(computed(look, ".btn")["min-height"]).toBe("44px");
    expect(computed(look, ".tabs button")["min-height"]).toBe("44px");
    expect(computed(look, ".step", "(max-width:640.98px)")["min-height"]).toBe("44px");
  });

  it("lays the days out as a list and as seven columns only where they fit, and never breaks a day's words by letters", () => {
    const [list, columns] = css.split("@container (min-width: 860px)") as [string, string];
    expect(columns).toMatch(/\.days \{ display: flex/);
    expect(list).not.toMatch(/\.days \{/);
    expect(css).not.toMatch(/word-break:\s*break-all/);
    // Calm rows: a hairline between the days, no card box, no background and no coloured stripe.
    const day = /\.day \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(day).toMatch(/border-bottom: 1px solid var\(--line\)/);
    expect(day).not.toMatch(/background|border-radius|border:|border-left|border-inline-start/);
  });
});
it("warns when a weekly checkmark was not saved, until the next saved change", async () => {
  server.seed(A, [{ id: "s1", text: "Lektura", done: false, day: "2026-12-15" }]);
  const host = await mount();
  server.fail("put", 503);
  const box = day(host, "Utorak").querySelector("[role=checkbox]")!;
  await click(box);
  expect(box.getAttribute("aria-checked")).toBe("true");
  expect(day(host, "Utorak").querySelector('[role="alert"]')?.textContent).toContain("Promjene plana nisu spremljene na poslužitelju i vrijede samo dok je stranica otvorena");
  await click(box);
  expect(host.querySelector('[role="alert"]')).toBeNull();
});

it("skips empty weeks to the earliest step, then the next Zagreb deadline", async () => {
  server.seed(A, [
    { id: "s1", text: "Lektura", done: false, day: "2026-12-29" },
    { id: "s2", text: "Bilješke", done: true, day: "2026-12-10" },
  ]);
  const host = await mount([
    row(A, "Esej", "2027-01-17T23:30:00Z"),
    row(B, "Drugi rad", "2027-03-11T12:00:00Z"),
  ]);
  const jump = () => [...host.querySelectorAll("button")].find(b => b.textContent?.startsWith("Preskoči na"));
  expect(host.querySelectorAll("ol > li")).toHaveLength(7);
  expect(jump()?.textContent).toContain("29. prosinca 2026.");
  await click(jump());
  expect(day(host, "Utorak").textContent).toContain("Lektura");
  expect(jump()).toBeUndefined();
  await click(button(host, "Sljedeći tjedan"));
  expect(jump()?.textContent).toContain("18. siječnja 2027.");
  await click(jump());
  expect(day(host, "Ponedjeljak").textContent).toContain("Esej");
  await click(button(host, "Kalendar"));
  expect(host.querySelector('button[aria-pressed=true][aria-controls="month-agenda"]')?.getAttribute("aria-label")).toContain("18. siječnja");
  expect(jump()).toBeUndefined();
});

it("does not offer a jump with only past or invalid dates", async () => {
  const host = await mount([row(A, "Esej", "2026-12-03T10:00:00Z"), row(B, "Drugi rad", "invalid")]);
  expect(host.textContent).not.toContain("Preskoči na");
});

describe("withoutDone (DIZ-POPISI-KONTROLE)", () => {
  const done = row(B, "Probni rad", "2026-12-18T10:00:00.000Z", { kind: "predano" });
  const open = row(A, "Probni esej", "2026-12-17T22:59:00.000Z");
  const steps = new Map([[A, [{ id: "s1", text: "Prvi korak", day: "2026-12-16", done: true }, { id: "s2", text: "Drugi korak", day: "2026-12-16", done: false }]]]) as never;

  it("keeps everything while what is done is shown", () => {
    const kept = withoutDone([open, done], steps, true);
    expect(kept.rows).toHaveLength(2);
    expect(kept.plans).toBe(steps);
  });

  it("leaves out submitted works and finished steps when hidden", () => {
    const kept = withoutDone([open, done], steps, false);
    expect(kept.rows.map((r) => r.id)).toEqual([A]);
    expect(kept.plans.get(A)?.map((s) => s.id)).toEqual(["s2"]);
  });
});

describe("revision deadlines", () => {
  const read = {
    kind: "ready" as const, states: new Map([[A, "submitted" as const]]),
    courses: [{ id: B, name: "Kolegij", assignments: [
      { id: A, title: "Probni esej", noticeFirst: false, dueAt: "2026-12-14T11:00:00Z" },
    ] }],
  };
  const initial = flatRows(read.courses, read.states);
  const returned = { createdAt: "2026-12-15T10:00:00Z", dueAt: "2026-12-16T23:15:00Z" };
  afterEach(() => vi.restoreAllMocks());

  it("uses the Zagreb revision day in both views and keeps the previous receipt separately", async () => {
    vi.spyOn(nextRead, "readReturns").mockResolvedValue(new Map([[A, returned]]));
    vi.spyOn(courseRead, "readSubmitted").mockResolvedValue(new Map([
      [A, { submittedAt: "2026-12-14T09:00:00Z", afterDeadline: false }],
    ]));
    const list = await revisionWeekRows(read, initial);
    expect(withoutDone(list, new Map(), false).rows).toHaveLength(1);
    const host = await mount(list);
    expect(day(host, "Ponedjeljak").textContent).not.toContain("Probni esej");
    const check = (scope: Element) => {
      expect(scope.textContent).toContain("do 00:15");
      const links = [...scope.querySelectorAll("a")];
      expect(links[0]?.textContent).toBe("Probni esej");
      expect(scope.textContent).toContain("Na doradi");
      const work = "/aplikacija/student/radni-prostor/" + A;
      expect(links.map(a => a.getAttribute("href"))).toEqual([work, work + "/predaja/potvrda"]);
    };
    check(day(host, "Četvrtak"));
    await click(button(host, "Kalendar"));
    await click(host.querySelector('button[aria-label*="17. prosinca"]'));
    check(host.querySelector("#month-agenda")!);
  });

  it("keeps a resubmitted work closed and does not infer a revision from missing times", async () => {
    vi.spyOn(nextRead, "readReturns").mockResolvedValue(new Map([[A, returned]]));
    const times = vi.spyOn(courseRead, "readSubmitted").mockResolvedValueOnce(new Map([
      [A, { submittedAt: "2026-12-15T11:00:00Z", afterDeadline: true }],
    ])).mockResolvedValue(new Map());
    for (let i = 0; i < 2; i++) {
      const list = await revisionWeekRows(read, initial);
      expect(list[0]?.kind).toBe("predano");
      expect(list[0]?.dueAt).toBe(initial[0]?.dueAt);
    }
    expect(times).toHaveBeenCalledTimes(2);
  });

  it("retains planned dates without inventing a deadline for an undated revision", async () => {
    vi.spyOn(nextRead, "readReturns").mockResolvedValue(new Map([[A, { ...returned, dueAt: null }]]));
    const times = vi.spyOn(courseRead, "readSubmitted");
    const states = new Map([[A, "in_progress" as const]]);
    const list = await revisionWeekRows({ ...read, states }, flatRows(read.courses, states));
    server.seed(A, [{ id: "s1", text: "Provjeriti izvore", done: false, day: "2026-12-17" }]);
    const host = await mount(list);
    expect(times).not.toHaveBeenCalled();
    expect(day(host, "Ponedjeljak").textContent).not.toContain("Probni esej");
    const step = day(host, "Četvrtak");
    expect(step.textContent).toContain("Provjeriti izvore");
    expect(step.textContent).toContain("Na doradi");
    expect(step.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/" + A);
  });

  it("skips submission times if the revision service is unavailable", async () => {
    vi.spyOn(nextRead, "readReturns").mockResolvedValue(null);
    const times = vi.spyOn(courseRead, "readSubmitted");
    expect(await revisionWeekRows(read, initial)).toBe(initial);
    expect(times).not.toHaveBeenCalled();
  });
});

describe("agenda instructions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    forgetDetails();
  });

  it("only requests instructions when asked and separates the course and deadline from the task name", async () => {
    const read = vi.spyOn(notices, "readStudentNotice").mockResolvedValue({
      kind: "available", view: { instructions: "Navedite dva izvora.", wordMin: 150, wordMax: 300 }, readAt: null,
    } as unknown as notices.StudentNoticeRead);
    const visits = new Map<string, Map<string, unknown>>();
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(ReturnContext.Provider, { value: visits }, h(WeekDesk, { rows, now: NOW, base: "/aplikacija" })));
      await settlePlans();
    });
    const thursday = day(host, "Četvrtak");
    const link = thursday.querySelector("a")!;
    expect(link.textContent).toBe("Probni esej");
    const description = link.getAttribute("aria-describedby")!.split(" ").map(id => document.getElementById(id)?.textContent);
    expect(description).toEqual(["Probni kolegij", "do 23:59"]);
    expect(link.closest("[data-return-row]")).not.toBeNull();
    expect(read).not.toHaveBeenCalled();
    const toggle = thursday.querySelector("[aria-expanded]")!;
    expect(toggle.getAttribute("aria-label")).toBe("Upute: Probni esej");
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(panel.hidden).toBe(true);
    await click(toggle);
    expect(read).toHaveBeenCalledWith(A);
    expect(panel.textContent).toContain("Navedite dva izvora.");
    expect(panel.textContent).toContain("150 do 300 riječi");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    await click(button(host, "Kalendar"));
    await click(host.querySelector('button[aria-label*="17. prosinca"]'));
    expect(host.querySelector("#month-agenda")?.textContent).toContain("Navedite dva izvora.");
    await click(host.querySelector("#month-agenda [aria-expanded]"));
    expect(host.querySelector("#month-agenda")?.textContent).not.toContain("Navedite dva izvora.");
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("leaves a required notice on its own route with no inline preview", async () => {
    const host = await mount([row(A, "Pravila zadatka", "2026-12-17T22:59:00Z", { kind: "obavijest" })]);
    const entry = day(host, "Četvrtak");
    expect(entry.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/student/zadatak/" + A);
    expect(entry.querySelector("[aria-expanded]")).toBeNull();
  });

  it("distinguishes a planned day from the actual deadline and preserves the work link if instructions fail", async () => {
    vi.spyOn(notices, "readStudentNotice").mockResolvedValue({ kind: "unavailable" });
    server.seed(A, [{ id: "s1", text: "Provjeriti izvore", done: false, day: "2026-12-15" }]);
    const host = await mount();
    const step = day(host, "Utorak");
    expect(step.querySelector("time")?.textContent).toBe("Rok: 17. 12.");
    expect(step.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-17T22:59:00.000Z");
    await click(step.querySelector("[aria-expanded]"));
    expect(step.textContent).toContain("Upute trenutačno nisu dostupne.");
    expect(step.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/" + A);
    expect(day(host, "Četvrtak").querySelector("[aria-expanded]")?.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("days with obligations", () => {
  it("moves by occupied day, including planned steps across a year boundary, and keeps the selected week", async () => {
    server.seed(A, [{ id: "s1", text: "Provjeriti bilješke", done: false, day: "2027-01-03" }]);
    const host = await mount([
      row(A, "Prvi", "2026-12-16T23:15:00Z"),
      row(B, "Drugi", "2026-12-17T15:00:00Z"),
    ]);
    await click(button(host, "Kalendar"));
    const jump = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`)!;
    const next = jump("Sljedeće obveze");
    expect(next.getAttribute("aria-label")).toContain("17. prosinca 2026.");
    await click(next);
    expect(host.querySelectorAll("#month-agenda a")).toHaveLength(2);
    expect(next.getAttribute("aria-label")).toContain("3. siječnja 2027.");
    await click(next);
    expect(host.querySelector("#month-agenda")?.textContent).toContain("Provjeriti bilješke");
    expect(next.getAttribute("aria-disabled")).toBe("true");
    await click(next);
    expect(host.querySelector("button[aria-pressed=true][aria-controls=month-agenda]")?.getAttribute("aria-label")).toContain("3. siječnja");
    await click(jump("Prethodne obveze"));
    await click(button(host, "Tjedan"));
    expect(day(host, "Četvrtak").textContent).toContain("Drugi");
  });

  it("excludes hidden work, finished steps and bad dates from both destinations", async () => {
    server.seed(A, [{ id: "s1", text: "Gotovo", done: true, day: "2026-12-17" }]);
    const host = await mount([row(A, "Bez roka", ""), row(B, "Predano", "2026-12-15T12:00:00Z", { kind: "predano" })]);
    await click(button(host, "Kalendar"));
    const group = () => host.querySelector('[aria-label="Dani s obvezama"]');
    expect(group()).not.toBeNull();
    await click(host.querySelector('input[type="checkbox"]'));
    expect(group()).toBeNull();
  });
});

describe("phone calendar", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps a phone date and its agenda in sync when a mouse enters just before a tap", async () => {
    vi.stubGlobal("innerWidth", 390);
    const host = await mount();
    await click(button(host, "Kalendar"));
    const date = host.querySelector('button[aria-label*="17. prosinca"]')!;
    const agenda = host.querySelector("#month-agenda")!;
    act(() => {
      date.dispatchEvent(Object.assign(new Event("pointerover", { bubbles: true }), { pointerType: "mouse" }));
    });
    expect(agenda.textContent).not.toContain("Probni esej");
    await click(date);
    expect(date.getAttribute("aria-pressed")).toBe("true");
    expect(agenda.textContent).toContain("Probni esej");
  });

  it("uses a single horizontal touch for month changes without consuming taps, zoom, vertical scroll or edge navigation", async () => {
    vi.stubGlobal("innerWidth", 390);
    const host = await mount();
    await click(button(host, "Kalendar"));
    const selected = () => host.querySelector('button[aria-controls="month-agenda"][aria-pressed=true]')!;
    const pointer = (kind: string, x: number, y: number, type = "touch", id = 1) => act(() => {
      selected().dispatchEvent(Object.assign(new Event(kind, { bubbles: true }), {
        pointerType: type, pointerId: id, isPrimary: id === 1, clientX: x, clientY: y,
      }));
    });
    const first = selected();
    pointer("pointerdown", 250, 40, "mouse");
    pointer("pointerup", 60, 40, "mouse");
    pointer("pointerdown", 250, 40);
    pointer("pointerup", 160, 180);
    pointer("pointerdown", 150, 40);
    pointer("pointerup", 165, 40);
    pointer("pointerdown", 15, 40);
    pointer("pointerup", 165, 40);
    pointer("pointerdown", 250, 40);
    pointer("pointerdown", 220, 40, "touch", 2);
    pointer("pointerup", 60, 40);
    pointer("pointerdown", 250, 40);
    pointer("pointercancel", 150, 40);
    pointer("pointerup", 60, 40);
    expect(selected()).toBe(first);
    pointer("pointerdown", 250, 40);
    pointer("pointerup", 60, 50);
    expect(selected().getAttribute("aria-label")).toContain("1. siječnja 2027.");
    const second = host.querySelector('button[aria-label*="2. siječnja"]')!;
    const tap = () => act(() => {
      second.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    });
    tap();
    expect(selected()).not.toBe(second);
    pointer("pointerdown", 210, 40);
    pointer("pointerup", 210, 40);
    tap();
    expect(selected()).toBe(second);
    pointer("pointerdown", 70, 40);
    pointer("pointerup", 210, 40);
    expect(selected().getAttribute("aria-label")).toContain("1. prosinca 2026.");
  });

  it("reveals the selected heading after a tap or an activity jump only when the agenda falls below the phone screen", async () => {
    vi.stubGlobal("innerWidth", 390);
    vi.stubGlobal("innerHeight", 640);
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const callbacks: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => callbacks.push(fn));
    const host = await mount();
    await click(button(host, "Kalendar"));
    const agenda = host.querySelector<HTMLOListElement>("#month-agenda")!;
    agenda.scrollIntoView = vi.fn();
    const tap = (button: Element, bottom: number) => {
      act(() => { button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
      const row = agenda.querySelector("li li") ?? agenda;
      vi.spyOn(row, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, bottom));
      callbacks.splice(0).forEach(fn => fn(0));
    };
    const date = host.querySelector('button[aria-label*="17. prosinca"]')!;
    await click(date); // keyboard activation
    expect(callbacks).toHaveLength(0);
    tap(date, 490);
    expect(agenda.scrollIntoView).not.toHaveBeenCalled();
    tap(date, 780);
    expect(agenda.scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "instant" });
    tap(host.querySelector('button[aria-label^="Sljedeće obveze"]')!, 800);
    expect(agenda.scrollIntoView).toHaveBeenCalledTimes(2);
    expect(agenda.textContent).toContain("Druga zadaća");
    vi.stubGlobal("innerWidth", 1280);
    tap(date, 900);
    expect(agenda.scrollIntoView).toHaveBeenCalledTimes(2);
    tap(button(host, "Sutra")!, 900);
    expect(agenda.scrollIntoView).toHaveBeenCalledTimes(3);
  });
});

describe("Danas and Sutra", () => {
  it("counts visible deadlines and plan steps, then focuses the requested day from another week", async () => {
    server.seed(B, [{ id: "s1", text: "Lektura", done: true, day: "2026-12-17" }]);
    const host = await mount();
    const tomorrow = button(host, "Sutra")!;
    const count = () => tomorrow.querySelector("[aria-hidden]")?.textContent;
    const description = (b: HTMLElement) => document.getElementById(b.getAttribute("aria-describedby")!)?.textContent;
    expect(count()).toBe("2");
    expect(description(tomorrow)).toContain("Rokovi: 1. Koraci plana: 1.");
    expect(description(button(host, "Danas")!)).toContain("Nema rokova ni planiranih koraka.");
    await click(host.querySelector('input[type="checkbox"]'));
    expect(count()).toBe("1");
    await click(button(host, "Sljedeći tjedan"));
    await click(tomorrow);
    expect(document.activeElement).toBe(day(host, "Četvrtak").querySelector("h2"));
    expect(day(host, "Četvrtak").textContent).toContain("Probni esej");
    await click(button(host, "Danas"));
    expect(document.activeElement).toBe(day(host, "Srijeda").querySelector("h2"));
  });

  it("uses Zagreb days when the next day is in another month and year", async () => {
    const list = [row(A, "Prvi rok", "2026-12-31T23:15:00Z")];
    const host = await mount(list);
    await act(async () => {
      root?.render(h(WeekDesk, { rows: list, now: Date.parse("2026-12-31T22:45:00Z"), base: "/aplikacija" }));
    });
    await click(button(host, "Kalendar"));
    const tomorrow = button(host, "Sutra")!;
    expect(tomorrow.querySelector("[aria-hidden]")?.textContent).toBe("1");
    await click(tomorrow);
    expect(host.querySelector("#month-agenda")?.textContent).toContain("Prvi rok");
    expect(host.querySelector('button[aria-pressed=true][aria-controls="month-agenda"]')?.getAttribute("aria-label")).toContain("1. siječnja 2027.");
    await click(button(host, "Danas"));
    expect(host.querySelector("#month-agenda")?.textContent).toContain("Nema rokova ni planiranih koraka.");
    await click(button(host, "Sutra"));
    await click(button(host, "Tjedan"));
    expect(day(host, "Petak").textContent).toContain("Prvi rok");
  });
});

it("keeps Sunday and Monday shortcuts in order when browsing the next week", async () => {
  const host = await mount();
  act(() => root?.render(h(WeekDesk, { rows, now: Date.parse("2026-12-20T11:00:00Z"), base: "/aplikacija" })));
  await click(button(host, "Sljedeći tjedan"));
  await click(button(host, "Danas"));
  expect(document.activeElement?.id).toBe("mt-2026-12-20");
  await click(button(host, "Sutra"));
  expect(document.activeElement?.id).toBe("mt-2026-12-21");
  expect(host.querySelectorAll("ol > li")).toHaveLength(7);
});

describe("after the shown week", () => {
  it("lists the nearest open deadlines and opens the week of the chosen one", async () => {
    const host = await mount([...rows, row("8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d83", "Predani rad", "2026-12-22T10:00:00.000Z", { kind: "predano" })]);
    const after = host.querySelector('section[aria-label="Nakon ovog tjedna"]')!;
    expect(after.textContent).toContain("Druga zadaća");
    expect(after.textContent).toContain("za 7 dana");
    expect(after.textContent).not.toContain("Predani rad");
    await click(after.querySelector("button"));
    expect(day(host, "Srijeda").textContent).toContain("Druga zadaća");
    expect(document.activeElement?.id).toBe("mt-2026-12-23");
  });

  it("never lists a passed deadline, and stops at the limit", () => {
    const list = [row(A, "Kasniji", "2027-01-05T10:00:00Z"), row(B, "Raniji", "2026-12-21T10:00:00Z"), row("c", "Bez roka", "")];
    expect(deadlinesAfter("2026-12-20", list, 3).map((x) => x.day)).toEqual(["2026-12-21", "2027-01-05"]);
    expect(deadlinesAfter("2026-12-21", list, 3).map((x) => x.row.title)).toEqual(["Kasniji"]);
    expect(deadlinesAfter("2026-12-01", list, 1)).toHaveLength(1);
  });

  it("puts the mark of now by the Zagreb clock", () => {
    expect(dayFraction(Date.parse("2026-12-16T11:00:00Z"))).toBe(0.5);
    expect(dayFraction(Date.parse("2026-12-16T23:00:00Z"))).toBe(0);
  });
});

describe("a writing session (STE-TJE-1)", () => {
  const add = (host: HTMLElement, date: string) => button(host, `Dodaj termin pisanja za ${date} 2026.`);
  it("is offered from today on and is written to the plan of the chosen task", async () => {
    const host = await mount();
    expect(add(host, "15. prosinca")).toBeUndefined();
    await click(add(host, "18. prosinca"));
    const friday = day(host, "Petak");
    const form = friday.querySelector("form")!;
    expect(document.activeElement).toBe(form.querySelector("select"));
    // The essay is due the day before, so only the task due later can take the session.
    expect([...form.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Druga zadaća"]);
    await act(async () => { form.requestSubmit(); await settlePlans(); });
    expect(server.steps(B)).toEqual([{ id: "s1", text: "Termin pisanja", done: false, day: "2026-12-18" }]);
    expect(day(host, "Petak").textContent).toContain("Termin pisanja");
    expect(day(host, "Petak").querySelector("form")).toBeNull();
  });

  it("closes with Escape and says when no task can take it", async () => {
    const host = await mount([rows[0]!]);
    await click(add(host, "18. prosinca"));
    const form = day(host, "Petak").querySelector("form")!;
    expect(form.textContent).toContain("Nema zadatka koji pišete s rokom od ovog dana.");
    act(() => { form.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(day(host, "Petak").querySelector("form")).toBeNull();
    expect(server.steps(A) ?? []).toEqual([]);
  });
});
