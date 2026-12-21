// @vitest-environment jsdom
// FUN-MOJ-PLAN, STU-PLAN-WEB: the student's own steps on the next-deadline card and in the instructions panel, kept
// on the server (an in-memory fake of student.assignment-plan.get/put).
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", () => ({ useDetails: () => ({ kind: "ready", instructions: "Probne upute.", words: null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
import { Row } from "./TasksDesk";
import { installFakePlanServer, settlePlans, type FakePlanServer } from "./plan-fake.test-support";
import { setPlanClient } from "./plan-store";
import type { TaskRow } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
let server: FakePlanServer;
beforeEach(() => { window.localStorage.clear(); server = installFakePlanServer(); });
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; setPlanClient(null); });
const saved = () => server.steps(ID);

const ID = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const row = (kind: TaskRow["kind"]): TaskRow => ({
  id: ID, title: "Probni esej", course: "Probni kolegij", dueAt: "2099-01-10T22:59:00.000Z", kind, extended: false, practice: false,
} as unknown as TaskRow);

async function mount(r: TaskRow, lead = true) {
  const host = document.createElement("ul");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(Row, { row: r, now: Date.parse("2026-12-10T10:00:00.000Z"), base: "/aplikacija" as never, lead })); await settlePlans(); });
  return host;
}
const seed = (steps: { id: string; text: string; done: boolean }[]) => server.seed(ID, steps);
const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").includes(name));
const click = async (el: Element | undefined) => { await act(async () => { (el as HTMLElement).click(); await settlePlans(); }); };
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await settlePlans();
  });
}

describe("Moj plan on the next-deadline card", () => {
  it("shows the next unfinished step, the progress, and marks it with an undo", async () => {
    seed([{ id: "s1", text: "Pročitati upute", done: true }, { id: "s2", text: "Napisati uvod", done: false }, { id: "s3", text: "Lektura", done: false }]);
    const host = await mount(row("rad"));
    expect(host.textContent).toContain("1 od 3 koraka");
    expect(host.textContent).toContain("Napisati uvod");
    await click(button(host, "Označi kao dovršeno: Napisati uvod"));
    expect(host.textContent).toContain("2 od 3 koraka");
    expect(host.textContent).toContain("Lektura");
    expect(host.querySelector('[role="status"]')?.textContent).toContain("Napisati uvod");
    expect(document.activeElement?.textContent).toBe("Poništi");
    await click(button(host, "Poništi"));
    expect(host.textContent).toContain("1 od 3 koraka");
    expect(saved().map((s) => s.done)).toEqual([true, false, false]);
  });
  it("says finished steps are not a submission", async () => {
    seed([{ id: "s1", text: "Jedini korak", done: true }]);
    const host = await mount(row("zadatak"));
    expect(host.textContent).toContain("Koraci su dovršeni. Rad još čeka predaju.");
    expect(button(host, "Označi kao dovršeno")).toBeUndefined();
  });
  it("claims nothing of the submission when the work's state is not known", async () => {
    seed([{ id: "s1", text: "Jedini korak", done: true }]);
    const host = await mount({ ...row("rad"), unknown: true } as TaskRow);
    expect(host.textContent).toContain("Koraci su dovršeni.");
    expect(host.textContent).not.toContain("čeka predaju");
  });
  it("follows a change made in another tab when the window comes back and keeps it when marking a step", async () => {
    seed([{ id: "s1", text: "Prvi", done: false }]);
    const host = await mount(row("rad"));
    expect(host.textContent).toContain("Jedan korak");
    // Another tab adds a step: this tab shows it and marking here does not drop it.
    seed([{ id: "s1", text: "Prvi", done: false }, { id: "s2", text: "Drugi", done: false }]);
    await act(async () => { window.dispatchEvent(new Event("focus")); await settlePlans(); });
    expect(host.textContent).toContain("0 od 2 koraka");
    await click(button(host, "Označi kao dovršeno: Prvi"));
    expect(saved().map((s) => [s.text, s.done])).toEqual([["Prvi", true], ["Drugi", false]]);
  });
  it("never writes over a step added in another tab without a refresh (the server answers 409)", async () => {
    const host = await mount(row("zadatak"), false);
    await click(button(host, "Upute i plan zadatka"));
    seed([{ id: "x1", text: "Iz druge kartice", done: false }]);
    const input = host.querySelector<HTMLInputElement>('input[type="text"]')!;
    await type(input, "Ovdje");
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await settlePlans(); });
    expect(saved().map((s) => s.text)).toEqual(["Iz druge kartice", "Ovdje"]);
  });
  it("says a plan of one step as one step", async () => {
    seed([{ id: "s1", text: "Jedini korak", done: false }]);
    const host = await mount(row("zadatak"));
    expect(host.textContent).toContain("Jedan korak");
    expect(host.textContent).not.toContain("od 1 koraka");
  });
  it("offers only a link to add steps when there are none", async () => {
    const host = await mount(row("zadatak"));
    expect(button(host, "Dodaj korake")).toBeDefined();
    expect(host.textContent).not.toContain("od 0 koraka");
  });
  it("opens the panel with the focus in the new-step field", async () => {
    const host = await mount(row("zadatak"));
    await click(button(host, "Dodaj korake"));
    expect(document.activeElement).toBe(host.querySelector('input[type="text"]'));
  });
  it("reopens instructions from the title without refocusing the plan input", async () => {
    seed([{ id: "s1", text: "Lektura", done: false }]);
    const host = await mount(row("zadatak"), false);
    const toggle = button(host, "Upute i plan zadatka: Probni esej")!;
    const input = () => host.querySelector('input[aria-label="Novi korak"]');
    await click(button(host, "Moj plan:"));
    expect(document.activeElement).toBe(input());
    toggle.focus();
    await click(toggle);
    expect(input()).toBeNull();
    await click(host.querySelector("label")!);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(toggle);
    expect(host.querySelector('[role="region"]')?.getAttribute("aria-labelledby")).toBe(toggle.id);
    await click(button(host, "Moj plan:"));
    expect(document.activeElement).toBe(input());
  });
  it("shows nothing of the plan on a submitted work or a notice", async () => {
    seed([{ id: "s1", text: "Korak", done: false }]);
    for (const kind of ["predano", "obavijest"] as const) {
      const host = await mount(row(kind));
      expect(host.textContent).not.toContain("Korak");
      expect(button(host, "Dodaj korake")).toBeUndefined();
      act(() => root?.unmount());
      root = undefined;
      document.body.innerHTML = "";
    }
  });
});

describe("Moj plan in the instructions panel", () => {
  it("adds, ticks and removes steps and keeps them on the server", async () => {
    const host = await mount(row("zadatak"), false);
    await click(button(host, "Upute i plan zadatka"));
    expect(host.textContent).toContain("Moj plan");
    const input = host.querySelector<HTMLInputElement>('input[type="text"]')!;
    await type(input, "  Prvi korak  ");
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await settlePlans(); });
    expect(saved().map((s) => s.text)).toEqual(["Prvi korak"]);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("");
    await type(input, "   ");
    expect(host.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    await click(host.querySelector('input[type="checkbox"]')!);
    expect(saved()[0]?.done).toBe(true);
    await click(button(host, "Ukloni korak: Prvi korak"));
    expect(saved()).toEqual([]);
    expect(document.activeElement).toBe(input);
  });
  it("has no plan on a submitted work", async () => {
    const host = await mount(row("predano"), false);
    await click(button(host, "Upute i plan zadatka"));
    expect(host.textContent).not.toContain("Moj plan");
  });
});

it("warns about an unsaved change on the card and in the plan until the next successful edit", async () => {
  seed([{ id: "s1", text: "Lektura", done: false }]);
  const host = await mount(row("rad"));
  server.fail("put", 503);
  await click(button(host, "Označi kao dovršeno: Lektura"));
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("Promjene plana nisu spremljene na poslužitelju i vrijede samo dok je stranica otvorena");
  expect(saved()[0]?.done).toBe(false);
  await click(button(host, "Moj plan:"));
  expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
  expect(host.textContent).not.toContain("spremaju se uz Vaš račun");
  await click(button(host, "Poništi"));
  expect(host.querySelector('[role="alert"]')).toBeNull();
  expect(saved()[0]?.done).toBe(false);
  expect(host.textContent).toContain("spremaju se uz Vaš račun");
});

it("adds the automatic plan back from the deadline after the student's own steps", async () => {
  seed([{ id: "s1", text: "Pročitati upute", done: true }]);
  server.suggest(ID, { status: "planned", wordGoal: 1500, today: "2026-12-10", deadlineDay: "2026-12-12", steps: [{ day: "2026-12-11", words: 750 }, { day: "2026-12-12", words: 1500 }] });
  const host = await mount(row("zadatak"));
  await click(button(host, "Moj plan:"));
  await click(button(host, "Predloži korake do roka"));
  expect(saved()).toEqual([
    { id: "s1", text: "Pročitati upute", done: true },
    { id: "s2", text: "Doći do 750 riječi", done: false, day: "2026-12-11" },
    { id: "s3", text: "Doći do 1500 riječi", done: false, day: "2026-12-12" },
  ]);
  expect(host.querySelector('p[role="status"]')?.textContent).toBe("Predloženi koraci dodani su na kraj plana. Plan ne mijenja rok.");
  await click(button(host, "Predloži korake do roka"));
  expect(saved()).toHaveLength(3);
  expect(host.querySelector('p[role="status"]')?.textContent).toBe("Predloženi koraci već su u planu.");
});

it("says why there is no automatic plan", async () => {
  server.suggest(ID, { status: "no_goal", today: "2026-12-10", deadlineDay: "2026-12-12" });
  const host = await mount(row("zadatak"), false);
  await click(button(host, "Upute i plan zadatka"));
  await click(button(host, "Predloži korake do roka"));
  expect(host.querySelector('p[role="status"]')?.textContent).toBe("Zadatak nema zadan broj riječi, pa nema prijedloga koraka.");
  expect(saved()).toEqual([]);
});

it("keeps the previous plan date during partial input and only clears it on a valid empty edit", async () => {
  seed([{ id: "s1", text: "Lektura", done: false }]);
  const host = await mount(row("rad"));
  await click(button(host, "Moj plan:"));
  const field = host.querySelector<HTMLInputElement>('input[type="date"]')!;
  expect(field.getAttribute("aria-label")).toBe("Dan rada za korak: Lektura");
  await type(field, "2028-02-29");
  expect(saved()[0]?.day).toBe("2028-02-29");
  // Native date controls report an empty string while a typed date is incomplete.
  const validity = vi.spyOn(field, "validity", "get").mockReturnValue({ badInput: true, valid: false } as ValidityState);
  await type(field, "");
  validity.mockRestore();
  expect(saved()[0]?.day).toBe("2028-02-29");
  await type(field, "");
  expect(saved()).toEqual([{ id: "s1", text: "Lektura", done: false }]);
});

it("puts the next step on its own mobile line and keeps the action and undo descriptive", async () => {
  seed([{ id: "s1", text: "Provjeriti izvore", done: false }]);
  const host = document.createElement("ul");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(Row, { row: row("rad"), now: Date.parse("2026-12-10T10:00:00Z"), base: "/aplikacija", mobile: true })); });
  await settlePlans();
  const progress = button(host, "Moj plan: 0/1")!;
  expect(progress.parentElement?.parentElement?.tagName).toBe("LI");
  expect(progress.textContent).toBe("Moj plan: 0/1");
  expect(progress.lastElementChild?.getAttribute("aria-hidden")).toBeNull();
  const mark = button(host, "Dovrši korak: Provjeriti izvore")!;
  expect(mark.textContent).toBe("Dovrši");
  await click(mark);
  expect(progress.textContent).toBe("Moj plan: 1/1");
  expect(progress.lastElementChild?.getAttribute("aria-hidden")).toBeNull();
  await click(button(host, "Poništi"));
  expect(saved()[0]?.done).toBe(false);
  expect(document.activeElement).toBe(button(host, "Dovrši korak: Provjeriti izvore"));
});

it("retains an unsubmitted step when instructions fold and clears it only on addition", async () => {
  const host = await mount(row("rad"), false);
  const toggle = button(host, "Upute i plan zadatka");
  const input = () => host.querySelector<HTMLInputElement>('input[type="text"]')!;
  await click(toggle);
  await type(input(), "Provjeriti izvore");
  await click(toggle);
  expect(input()).toBeNull();
  expect(saved()).toHaveLength(0);
  await click(toggle);
  expect(input().value).toBe("Provjeriti izvore");
  expect(input().enterKeyHint || input().getAttribute("enterkeyhint")).toBe("done");
  await click(button(host, "Dodaj korak"));
  expect(saved().map(step => step.text)).toEqual(["Provjeriti izvore"]);
  expect(input().value).toBe("");
});
