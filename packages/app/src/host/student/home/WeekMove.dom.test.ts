// @vitest-environment jsdom
// STE-TJE-2: a step moved to another day by "Prebaci", by the arrow keys and by dragging, and the week on paper.
// Titles and courses are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
import type { TaskRow } from "./model";
import { installFakePlanServer, settlePlans, type FakePlanServer } from "./plan-fake.test-support";
import { setPlanClient } from "./plan-store";
import { spread } from "./WeekMove";
import { WeekDesk } from "./WeekPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
let server: FakePlanServer;
beforeEach(() => { window.localStorage.clear(); server = installFakePlanServer(); });
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; setPlanClient(null); vi.restoreAllMocks(); });

// Wednesday 16 December 2026; the deadline is on Saturday the 19th.
const NOW = Date.parse("2026-12-16T10:00:00.000Z");
const ID = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const row = { id: ID, title: "Ogledni esej", course: "Ogledni kolegij", dueAt: "2026-12-19T10:00:00.000Z", kind: "zadatak", extended: false, practice: false } as unknown as TaskRow;
const step = (id: string, day: string, done = false) => ({ id, text: `Korak ${id}`, done, day });

async function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(WeekDesk, { rows: [row], now: NOW, base: "/aplikacija" as never })); await settlePlans(); });
  return host;
}
const button = (host: ParentNode, name: string) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!;
const act_ = async (go: () => void) => { await act(async () => { go(); await settlePlans(); }); };
const days = () => server.steps(ID).map((one) => one.day);

describe("a step on another day (STE-TJE-2)", () => {
  it("goes to tomorrow by one press, and by the arrow keys never past the deadline or before today", async () => {
    server.seed(ID, [step("a", "2026-12-16")]);
    const host = await mount();
    await act_(() => button(host, "Prebaci korak: Korak a").click());
    await act_(() => button(host, "Na sutra").click());
    expect(days()).toEqual(["2026-12-17"]);
    expect(host.textContent).toContain("Korak „Korak a” je prebačen");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Premjesti korak na drugi dan: Korak a");
    const press = (key: string) => act_(() => { button(host, "Premjesti korak na drugi dan: Korak a").dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
    for (const key of ["ArrowRight", "ArrowRight", "ArrowRight"]) await press(key);
    expect(days()).toEqual(["2026-12-19"]);
    for (const key of ["ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft"]) await press(key);
    expect(days()).toEqual(["2026-12-16"]);
  });
  it("goes to the day it is dragged onto", async () => {
    server.seed(ID, [step("a", "2026-12-16")]);
    const host = await mount();
    const target = host.querySelector('[data-day="2026-12-18"]')!;
    document.elementFromPoint = () => target;
    const at = (type: string) => new MouseEvent(type, { bubbles: true, button: 0 });
    await act_(() => { button(host, "Premjesti korak na drugi dan: Korak a").dispatchEvent(at("pointerdown")); });
    await act_(() => { window.dispatchEvent(at("pointermove")); });
    expect(target.hasAttribute("data-over")).toBe(true);
    await act_(() => { window.dispatchEvent(at("pointerup")); });
    expect(days()).toEqual(["2026-12-18"]);
    expect(target.hasAttribute("data-over")).toBe(false);
  });
  it("spreads the unfinished steps up to the day before the deadline", async () => {
    server.seed(ID, [step("a", "2026-12-16"), step("b", "2026-12-16"), step("c", "2026-12-16"), step("d", "2026-12-16", true)]);
    const host = await mount();
    await act_(() => button(host, "Prebaci korak: Korak a").click());
    await act_(() => button(host, "Rasporedi do roka").click());
    expect(days()).toEqual(["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-16"]);
    // A deadline of today leaves only today.
    expect(spread([step("a", "2026-12-20"), step("b", "2026-12-21")], "2026-12-16", "2026-12-16").map((one) => one.day)).toEqual(["2026-12-16", "2026-12-16"]);
  });
  it("offers no move for a finished step, nor any step on an empty week", async () => {
    server.seed(ID, [step("d", "2026-12-16", true)]);
    const host = await mount();
    expect(host.querySelector("[data-move]")).toBeNull();
  });
});

describe("the week on paper", () => {
  it("is put beside the app only while printing, with the deadlines and the steps", async () => {
    server.seed(ID, [step("a", "2026-12-16")]);
    const host = await mount();
    let printed = "";
    window.print = vi.fn(() => { printed = document.querySelector("[data-week-print]")?.textContent ?? ""; });
    expect(document.querySelector("[data-week-print]")).toBeNull();
    await act_(() => button(host, "Ispiši tjedan").click());
    expect(printed).toContain("Korak a");
    expect(printed).toContain("Ogledni esej");
    await act_(() => { window.dispatchEvent(new Event("afterprint")); });
    expect(document.querySelector("[data-week-print]")).toBeNull();
  });
});
