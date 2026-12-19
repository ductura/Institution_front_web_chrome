// @vitest-environment jsdom
// FUN-MOJ-PLAN: the student's own steps on the next-deadline card and in the instructions panel.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", () => ({ useDetails: () => ({ kind: "ready", instructions: "Probne upute.", words: null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
import { Row } from "./TasksDesk";
import { loadSteps, planKey } from "./plan";
import type { TaskRow } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
beforeEach(() => window.localStorage.clear());
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

const ID = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const row = (kind: TaskRow["kind"]): TaskRow => ({
  id: ID, title: "Probni esej", course: "Probni kolegij", dueAt: "2099-01-10T22:59:00.000Z", kind, extended: false, practice: false,
} as unknown as TaskRow);

async function mount(r: TaskRow, lead = true) {
  const host = document.createElement("ul");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(Row, { row: r, now: Date.parse("2026-12-10T10:00:00.000Z"), base: "/aplikacija" as never, lead })); });
  return host;
}
const seed = (steps: { id: string; text: string; done: boolean }[]) =>
  window.localStorage.setItem(planKey(ID), JSON.stringify(steps));
const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").includes(name));
const click = async (el: Element | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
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
    expect(loadSteps(ID).map((s) => s.done)).toEqual([true, false, false]);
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
  it("follows a change made in another tab and keeps it when marking a step", async () => {
    seed([{ id: "s1", text: "Prvi", done: false }]);
    const host = await mount(row("rad"));
    expect(host.textContent).toContain("Jedan korak");
    // Another tab adds a step: this tab shows it and marking here does not drop it.
    seed([{ id: "s1", text: "Prvi", done: false }, { id: "s2", text: "Drugi", done: false }]);
    await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: planKey(ID) })); });
    expect(host.textContent).toContain("0 od 2 koraka");
    await click(button(host, "Označi kao dovršeno: Prvi"));
    expect(loadSteps(ID).map((s) => [s.text, s.done])).toEqual([["Prvi", true], ["Drugi", false]]);
  });
  it("never writes over a step added in another tab without an event", async () => {
    const host = await mount(row("zadatak"), false);
    await click(button(host, "Upute i plan zadatka"));
    seed([{ id: "x1", text: "Iz druge kartice", done: false }]);
    const input = host.querySelector<HTMLInputElement>('input[type="text"]')!;
    await type(input, "Ovdje");
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(loadSteps(ID).map((s) => s.text)).toEqual(["Iz druge kartice", "Ovdje"]);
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
  it("adds, ticks and removes steps and keeps them in the browser", async () => {
    const host = await mount(row("zadatak"), false);
    await click(button(host, "Upute i plan zadatka"));
    expect(host.textContent).toContain("Moj plan");
    const input = host.querySelector<HTMLInputElement>('input[type="text"]')!;
    await type(input, "  Prvi korak  ");
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(loadSteps(ID).map((s) => s.text)).toEqual(["Prvi korak"]);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("");
    await type(input, "   ");
    expect(host.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    await click(host.querySelector('input[type="checkbox"]')!);
    expect(loadSteps(ID)[0]?.done).toBe(true);
    await click(button(host, "Ukloni korak: Prvi korak"));
    expect(loadSteps(ID)).toEqual([]);
    expect(document.activeElement).toBe(input);
  });
  it("has no plan on a submitted work", async () => {
    const host = await mount(row("predano"), false);
    await click(button(host, "Upute i plan zadatka"));
    expect(host.textContent).not.toContain("Moj plan");
  });
});

it("warns about a temporary change on the card and in the plan until the next successful edit", async () => {
  seed([{ id: "s1", text: "Lektura", done: false }]);
  const host = await mount(row("rad"));
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
  await click(button(host, "Označi kao dovršeno: Lektura"));
  write.mockRestore();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("Promjene plana vrijede samo do osvježavanja ili zatvaranja stranice");
  expect(loadSteps(ID)[0]?.done).toBe(true);
  await click(button(host, "Moj plan:"));
  expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
  expect(host.textContent).not.toContain("spremaju se u ovom pregledniku");
  await click(button(host, "Poništi"));
  expect(host.querySelector('[role="alert"]')).toBeNull();
  expect(loadSteps(ID)[0]?.done).toBe(false);
});

it("keeps the previous plan date during partial input and only clears it on a valid empty edit", async () => {
  seed([{ id: "s1", text: "Lektura", done: false }]);
  const host = await mount(row("rad"));
  await click(button(host, "Moj plan:"));
  const field = host.querySelector<HTMLInputElement>('input[type="date"]')!;
  expect(field.getAttribute("aria-label")).toBe("Dan rada za korak: Lektura");
  await type(field, "2028-02-29");
  expect(loadSteps(ID)[0]?.day).toBe("2028-02-29");
  // Native date controls report an empty string while a typed date is incomplete.
  const validity = vi.spyOn(field, "validity", "get").mockReturnValue({ badInput: true, valid: false } as ValidityState);
  await type(field, "");
  validity.mockRestore();
  expect(loadSteps(ID)[0]?.day).toBe("2028-02-29");
  await type(field, "");
  expect(loadSteps(ID)).toEqual([{ id: "s1", text: "Lektura", done: false }]);
});
