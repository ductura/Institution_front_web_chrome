// @vitest-environment jsdom
// NF-S-OFFLINE-WEB-2: the desk without a network lists the works read for this person with a link into each
// workspace, says what happens to the text, offers nothing when the device has none, and reads the session again
// once the network returns. The host shows it only offline (SignedInHost). Invented works only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { OfflineDesk, OfflineStartScreen } from "./OfflineDesk";
import { homeText } from "./messages.hr";
import type { OfflineWork, StartDeps } from "./offline-desk";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const t = homeText.offline;
const PERSON = "d".repeat(64);
const deps = (): StartDeps => ({ store: null, jar: null, online: () => false });
const WORK: OfflineWork = { assignmentId: "zadatak-1", title: "Ogledni seminar", course: "Ogledni kolegij", dueAt: "2099-12-15T22:59:00.000Z" };

const setOnline = (value: boolean) => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => value });
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  setOnline(true);
});

async function render(node: ReturnType<typeof createElement>) {
  const host = document.createElement("div");
  root = createRoot(host);
  await act(async () => { root!.render(node); });
  return host;
}

it("lists the works of this device with a link into each workspace, and says the text waits for the network", async () => {
  setOnline(false);
  const read = vi.fn(async () => [WORK]);
  const host = await render(createElement(OfflineDesk, { person: PERSON, base: "/aplikacija", onRetry: vi.fn(), deps, read }));
  expect(read).toHaveBeenCalledWith(PERSON, expect.anything());
  expect(host.querySelector("h1")?.textContent).toBe(t.heading);
  const list = host.querySelector(`[role="list"][aria-label="${t.listLabel}"]`);
  expect(list?.querySelectorAll("li")).toHaveLength(1);
  expect(list?.textContent).toContain("Ogledni seminar");
  expect(list?.textContent).toContain("Ogledni kolegij");
  const link = list?.querySelector("a");
  expect(link?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/zadatak-1");
  expect(link?.getAttribute("aria-label")).toBe(t.openName.replace("{title}", "Ogledni seminar"));
  expect(host.textContent).toContain(t.saved);
  expect(host.textContent).toContain(t.others);
});

it("a device without any opened work says so and offers to try again", async () => {
  setOnline(false);
  const onRetry = vi.fn();
  const host = await render(createElement(OfflineDesk, { person: PERSON, base: "/aplikacija", onRetry, deps, read: async () => [] }));
  expect(host.textContent).toContain(t.empty);
  expect(host.querySelector('[role="list"]')).toBeNull();
  await act(async () => { Array.from(host.querySelectorAll("button")).find((b) => b.textContent === t.retry)!.click(); });
  expect(onRetry).toHaveBeenCalledTimes(1);
});

it("reads the session again once the network returns", async () => {
  setOnline(false);
  const onRetry = vi.fn();
  await render(createElement(OfflineDesk, { person: PERSON, base: "/aplikacija", onRetry, deps, read: async () => [WORK] }));
  expect(onRetry).not.toHaveBeenCalled();
  setOnline(true);
  await act(async () => { window.dispatchEvent(new Event("online")); });
  expect(onRetry).toHaveBeenCalled();
});

it("a work never opened here and a submission say they need the network, each with its way back", async () => {
  setOnline(false);
  const unavailable = await render(createElement(OfflineStartScreen, { start: { kind: "unavailable", person: PERSON }, base: "/aplikacija", route: "/student/radni-prostor/x", onRetry: vi.fn() }));
  expect(unavailable.querySelector("h1")?.textContent).toBe(t.unavailableTitle);
  expect(unavailable.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/student/moji-zadaci");
  act(() => root?.unmount());
  const submit = await render(createElement(OfflineStartScreen, { start: { kind: "submit", person: PERSON, assignmentId: "zadatak-1", openable: true }, base: "/aplikacija", route: "/student/radni-prostor/zadatak-1/predaja", onRetry: vi.fn() }));
  expect(submit.querySelector("h1")?.textContent).toBe(t.submitTitle);
  expect(submit.textContent).toContain(t.submit);
  const back = submit.querySelector("a");
  expect(back?.textContent).toBe(t.backToWork);
  expect(back?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/zadatak-1");
});
