// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", () => ({ useDetails: () => ({ kind: "ready", instructions: "Probne upute.", words: null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
import { TasksDesk } from "./TasksDesk";
import type { TaskRow } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
beforeEach(() => window.localStorage.clear());
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

const ID = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const row = (kind: TaskRow["kind"]): TaskRow =>
  ({
    id: ID,
    title: "Probni esej",
    course: "Probni kolegij",
    dueAt: "2099-01-10T19:59:00.000Z",
    kind,
    extended: false,
    practice: false,
  }) as unknown as TaskRow;
vi.mock("./Guide", () => ({ Guide: () => null }));

it("keeps the first task in its group and shows only the heading when folded", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const rows = [
    row("zadatak"),
    { ...row("zadatak"), id: ID.slice(0, -1) + "2", title: "Drugi esej", dueAt: "2099-01-10T21:00:00.000Z" },
  ] as TaskRow[];
  await act(async () => {
    root?.render(
      h(TasksDesk, {
        rows,
        now: Date.parse("2099-01-09T10:00:00Z"),
        base: "/aplikacija" as never,
        order: "rok",
        onOrder: vi.fn(),
      }),
    );
  });
  const group = host.querySelector("details")!;
  expect(group.querySelectorAll("li")).toHaveLength(2);
  expect(host.querySelector("[data-lead]")).toBeNull();
  expect(group.nextElementSibling).toBeNull();
  const click = async (el: HTMLElement) =>
    act(async () => {
      el.click();
      await new Promise((resolve) => setTimeout(resolve, 15));
    });
  await click(group.querySelector("summary")!);
  expect(group.open).toBe(false);
  expect(group.nextElementSibling).toBeNull();
  expect(group.querySelector("summary")?.textContent).not.toContain("esej");
  await click(group.querySelector("summary")!);
  expect(group.open).toBe(true);
  expect(group.querySelectorAll("li")).toHaveLength(2);
});

it("explains an empty week and resets the view without leaving the desk", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(h(TasksDesk, {
    rows: [row("zadatak")], now: Date.parse("2098-12-01T10:00:00Z"),
    base: "/aplikacija", order: "rok", onOrder: vi.fn(),
  })));
  const button = (text: string) => [...host.querySelectorAll("button")].find(b => b.textContent?.startsWith(text))!;
  act(() => button("Idućih 7 dana").click());
  expect(host.querySelector('p[role="status"]')?.textContent).toContain("nema rokova");
  act(() => button("Prikaži sve").click());
  expect(host.querySelector("details")?.textContent).toContain("Probni esej");
});

it("restores the folded group and instructions only for the same visit", async () => {
  const { ReturnContext } = await import("../../shared/return-state");
  const visits = new Map<string, Map<string, unknown>>();
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const render = async (key: string) => act(async () => root?.render(
    h(ReturnContext.Provider, { value: visits }, h(TasksDesk, {
      key, rows: [row("zadatak")], now: Date.parse("2098-12-01T10:00:00Z"),
      base: "/aplikacija", order: "rok", onOrder: vi.fn(),
    })),
  ));
  await render("original");
  const toggle = () => host.querySelector<HTMLButtonElement>('button[aria-controls^="po-upute-"]')!;
  act(() => toggle().click());
  await act(async () => {
    host.querySelector("summary")!.click();
    await new Promise(resolve => setTimeout(resolve, 15));
  });
  await render("restored");
  expect(host.querySelector("details")?.open).toBe(false);
  expect(toggle().getAttribute("aria-expanded")).toBe("true");
  visits.clear();
  await render("new");
  expect(host.querySelector("details")?.open).toBe(true);
  expect(toggle().getAttribute("aria-expanded")).toBe("false");
});

it("keeps a query with matches outside the current view and clears only a truly empty search", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(h(TasksDesk, {
    rows: [row("zadatak"), { ...row("zadatak"), id: "other", title: "Izvještaj", dueAt: "2098-12-03T10:00:00Z" }],
    now: Date.parse("2098-12-01T10:00:00Z"), base: "/aplikacija", order: "rok", onOrder: vi.fn(),
  })));
  const field = host.querySelector<HTMLInputElement>("input[type=search]")!;
  const search = (value: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const button = (text: string) => [...host.querySelectorAll("button")].find(b => b.textContent?.startsWith(text))!;
  act(() => button("Idućih 7 dana").click());
  search("esej");
  expect(host.querySelector('p[role="status"]')?.textContent).toContain("izvan");
  act(() => button("Prikaži rezultate (1)").click());
  expect(field.value).toBe("esej");
  expect(document.activeElement).toBe(button("Sve"));
  expect(host.querySelector("details")?.textContent).toContain("Probni esej");
  expect(host.textContent).not.toContain("Izvještaj");
  act(() => button("Idućih 7 dana").click());
  search("nepostojeći");
  act(() => button("Izbriši upit").click());
  expect(field.value).toBe("");
  expect(document.activeElement).toBe(field);
  expect(button("Idućih 7 dana").getAttribute("aria-pressed")).toBe("true");
  expect(host.querySelector("details")?.textContent).toContain("Izvještaj");
});

it("closes task ordering when focus leaves and keeps Escape local to the open picker", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const onOrder = vi.fn();
  root = createRoot(host);
  await act(async () => root?.render(h(TasksDesk, {
    rows: [row("zadatak")], now: Date.parse("2098-12-01T10:00:00Z"),
    base: "/aplikacija", order: "rok", onOrder,
  })));
  const toggle = host.querySelector<HTMLButtonElement>('[aria-controls="po-poredak"]')!;
  const choice = host.querySelector<HTMLButtonElement>('#po-poredak button[aria-pressed=false]')!;
  const field = host.querySelector<HTMLInputElement>("input[type=search]")!;
  const open = () => {
    act(() => toggle.click());
    act(() => choice.focus());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  };
  open();
  act(() => field.focus());
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(field);
  open();
  const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  act(() => { choice.dispatchEvent(escape); });
  expect(escape.defaultPrevented).toBe(true);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(toggle);
  expect(onOrder).not.toHaveBeenCalled();
  open();
  act(() => choice.click());
  expect(onOrder).toHaveBeenCalledWith("kolegij");
  expect(document.activeElement).toBe(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
});
