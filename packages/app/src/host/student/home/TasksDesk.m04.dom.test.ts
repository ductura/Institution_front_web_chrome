// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { StudentNoticeRead } from "../../../../../../src/client/student-notice.ts";

const reads = vi.hoisted(() => ({ calls: 0, next: [] as ((value: unknown) => void)[] }));
vi.mock("../../../../../../src/client/student-notice.ts", () => ({
  readStudentNotice: () => {
    reads.calls += 1;
    return new Promise((resolve) => reads.next.push(resolve));
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("./Guide", () => ({ Guide: () => null }));
import { forgetDetails } from "./details";
import { TasksDesk } from "./TasksDesk";
import type { TaskRow } from "./model";

/**
 * POKRET-M04 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M04) with the real details read
 * (useDetails, detailsOnce) and a held reader: nothing is read before the first opening, a quick close and reopen
 * share one request, a success is used again, a failure is asked again, a closed card keeps no controls in the page
 * and a late answer does not open a closed card. Invented texts only.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
beforeEach(() => {
  window.localStorage.clear();
  forgetDetails();
  reads.calls = 0;
  reads.next = [];
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

const NOW = Date.parse("2099-03-02T09:00:00.000Z");
const ID = "00000000-0000-4000-8000-000000000001";
const ROW: TaskRow = {
  id: ID, title: "Izmišljeni esej", course: "Izmišljeni kolegij", kind: "zadatak",
  dueAt: new Date(NOW + 20 * 86_400_000).toISOString(), extended: false,
  originalDueAt: new Date(NOW + 20 * 86_400_000).toISOString(), typeLabel: "Zadatak", practice: false,
};
const available = (instructions: string): StudentNoticeRead =>
  ({ kind: "available", view: { instructions, wordMin: null, wordMax: null }, readAt: null }) as unknown as StudentNoticeRead;

async function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(h(TasksDesk, { rows: [ROW], now: NOW, base: "/aplikacija" as never, order: "rok", onOrder: vi.fn() })));
  return host;
}

const toggle = (host: HTMLElement) => host.querySelector<HTMLButtonElement>(`button[aria-controls="po-upute-${ID}"]`)!;
const panel = (host: HTMLElement) => host.querySelector<HTMLElement>(`#po-upute-${ID}`);
const click = (host: HTMLElement) => act(async () => toggle(host).click());
const wait = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });
const answer = (value: StudentNoticeRead) => act(async () => { reads.next.shift()!(value); await Promise.resolve(); });

it("M04: no read before the first opening; a quick close and reopen share one request; a success is used again", async () => {
  const host = await mount();
  expect(reads.calls).toBe(0);
  expect(panel(host)).toBeNull();
  await click(host);
  expect(panel(host)?.textContent).toContain("Učitavanje uputa");
  await wait(100);
  await click(host);
  expect(panel(host)).toBeNull();
  await click(host);
  expect(reads.calls).toBe(1);
  await answer(available("Izmišljene upute."));
  expect(panel(host)?.textContent).toContain("Izmišljene upute.");
  await click(host);
  await click(host);
  expect(reads.calls).toBe(1);
  expect(panel(host)?.textContent).toContain("Izmišljene upute.");
});

it("M04: a failed read is asked again on the next opening and then shows the instructions", async () => {
  const host = await mount();
  await click(host);
  await answer({ kind: "unavailable" });
  expect(panel(host)?.textContent).toContain("Upute trenutačno nisu dostupne.");
  await click(host);
  await click(host);
  expect(reads.calls).toBe(2);
  expect(panel(host)?.textContent).toContain("Učitavanje uputa");
  await answer(available("Izmišljene upute nakon ponovnog pokušaja."));
  expect(panel(host)?.textContent).toContain("Izmišljene upute nakon ponovnog pokušaja.");
});

it("M04: a closed card has no hidden controls, and a late answer does not open it", async () => {
  const host = await mount();
  await click(host);
  await click(host);
  expect(toggle(host).getAttribute("aria-expanded")).toBe("false");
  expect(panel(host)).toBeNull();
  await answer(available("Kasne izmišljene upute."));
  expect(toggle(host).getAttribute("aria-expanded")).toBe("false");
  expect(panel(host)).toBeNull();
  expect(host.textContent).not.toContain("Kasne izmišljene upute.");
});
