// @vitest-environment jsdom
// POST-WEB-ZADANI-PRIKAZI-IZGLED: the entry waits for the personal settings, and never longer than their read.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { PersonalSettingsPort } from "@/client/personal-settings";
import { createPersonalStore } from "../settings/personal/store";
import { START_WAIT_MS, useStartPage } from "./use-start-page";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const noStorage = { getItem: () => null, setItem: () => undefined };
const quiet = { addEventListener: () => undefined, removeEventListener: () => undefined };

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

let seen: { settled: boolean; value: unknown } | null = null;
function Probe({ active, port }: { active: boolean; port: PersonalSettingsPort }) {
  seen = useStartPage(active, createPersonalStoreOnce(port));
  return null;
}
const stores = new WeakMap<PersonalSettingsPort, ReturnType<typeof createPersonalStore>>();
function createPersonalStoreOnce(port: PersonalSettingsPort) {
  const found = stores.get(port) ?? createPersonalStore(port, noStorage, quiet);
  stores.set(port, found);
  return found;
}

const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
async function mount(port: PersonalSettingsPort, active = true) {
  seen = null;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(h(Probe, { active, port })));
  await flush();
}
const save: PersonalSettingsPort["save"] = async () => ({ kind: "failed" });

it("spremljena početna stiže nakon odgovora poslužitelja", async () => {
  await mount({ read: async () => ({ kind: "ready", values: [{ key: "view.start_page", value: "radovi", source: "personal", bound: null, updatedAt: null }] }), save });
  expect(seen).toEqual({ settled: true, value: "radovi" });
});

it("nedostupan poslužitelj, odjava i pogreška ne zadržavaju ulaz", async () => {
  await mount({ read: async () => ({ kind: "unavailable" }), save } as PersonalSettingsPort);
  expect(seen).toEqual({ settled: true, value: undefined });
  act(() => root?.unmount());
  await mount({ read: async () => ({ kind: "signedOut" }), save } as PersonalSettingsPort);
  expect(seen?.settled).toBe(true);
  act(() => root?.unmount());
  await mount({ read: () => Promise.reject(new Error("mreža")), save });
  expect(seen?.settled).toBe(true);
});

it("dok čeka, ulaz je zadržan; izvan ulaza se ne čita", async () => {
  let reads = 0;
  await mount({ read: () => { reads += 1; return new Promise(() => undefined); }, save });
  expect(seen?.settled).toBe(false);
  act(() => root?.unmount());
  reads = 0;
  await mount({ read: () => { reads += 1; return new Promise(() => undefined); }, save }, false);
  expect(reads).toBe(0);
  expect(seen?.settled).toBe(false);
});

it("čitanje koje visi zadržava ulaz najviše do granice", async () => {
  vi.useFakeTimers();
  try {
    // No flush here: it waits on a timer, and the timers are fake.
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const port: PersonalSettingsPort = { read: () => new Promise(() => undefined), save };
    act(() => root!.render(h(Probe, { active: true, port })));
    expect(seen?.settled).toBe(false);
    await act(async () => { vi.advanceTimersByTime(START_WAIT_MS); });
    expect(seen?.settled).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
