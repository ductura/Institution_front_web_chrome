// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { PERSONAL_CACHE_KEY, type PersonalRead, type PersonalSave, type PersonalSetting, type PersonalSettingsPort } from "@/client/personal-settings";
import { createPersonalStore, type PersonalStore } from "./store";
import { usePersonalSetting, type PersonalSettingView } from "./use-personal-setting";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (value: boolean, source: PersonalSetting["source"] = "personal", bound: PersonalSetting["bound"] = null): PersonalSetting => ({
  key: "display.reduced_motion", value, source, bound, updatedAt: null,
});

/** A port whose answers the test releases by hand, so the frame before the answer can be seen. */
function heldPort() {
  const reads: ((read: PersonalRead) => void)[] = [];
  const saves: ((save: PersonalSave) => void)[] = [];
  const sent: unknown[] = [];
  const port: PersonalSettingsPort = {
    read: () => new Promise((resolve) => reads.push(resolve)),
    save: (changes) => { sent.push(changes); return new Promise((resolve) => saves.push(resolve)); },
  };
  return { port, reads, saves, sent };
}

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return { map, store: { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) } };
}

let unmount: (() => void) | null = null;
afterEach(() => { unmount?.(); unmount = null; });

function mount(store: PersonalStore) {
  const seen: { now: PersonalSettingView<boolean> | null } = { now: null };
  function Probe() { seen.now = usePersonalSetting("display.reduced_motion", false, store); return null; }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(h(Probe)));
  unmount = () => act(() => root.unmount());
  return seen;
}

it("prvo iscrtavanje iz kopije preglednika, zatim vrijedi vrijednost s poslužitelja", async () => {
  const held = heldPort();
  const local = memory({ [PERSONAL_CACHE_KEY]: JSON.stringify([row(true)]) });
  const seen = mount(createPersonalStore(held.port, local.store, window));
  expect(seen.now?.value).toBe(true);
  await act(async () => held.reads[0]!({ kind: "ready", values: [row(false, "institution", { locked: true })] }));
  expect(seen.now).toMatchObject({ value: false, locked: true, setting: { source: "institution" } });
  expect(JSON.parse(local.map.get(PERSONAL_CACHE_KEY)!)).toEqual([row(false, "institution", { locked: true })]);
});

it("bez mreže kopija ostaje; odjava ne pokazuje ničije vrijednosti", async () => {
  const offline = heldPort();
  const seen = mount(createPersonalStore(offline.port, memory({ [PERSONAL_CACHE_KEY]: JSON.stringify([row(true)]) }).store, window));
  await act(async () => offline.reads[0]!({ kind: "unavailable" }));
  expect(seen.now?.value).toBe(true);
  unmount?.();
  const out = heldPort();
  const after = mount(createPersonalStore(out.port, memory({ [PERSONAL_CACHE_KEY]: JSON.stringify([row(true)]) }).store, window));
  await act(async () => out.reads[0]!({ kind: "signedOut" }));
  expect(after.now).toMatchObject({ value: false, setting: null });
});

it("spremanje mijenja vrijednost tek kad poslužitelj odgovori (B-6)", async () => {
  const held = heldPort();
  const local = memory();
  const seen = mount(createPersonalStore(held.port, local.store, window));
  await act(async () => held.reads[0]!({ kind: "ready", values: [row(false)] }));
  let done: Promise<unknown> = Promise.resolve();
  act(() => { done = seen.now!.save(true); });
  expect(seen.now).toMatchObject({ value: false, saving: true });
  expect(held.sent).toEqual([[{ key: "display.reduced_motion", value: true }]]);
  await act(async () => { held.saves[0]!({ kind: "saved", values: [row(true)], changed: ["display.reduced_motion"] }); await done; });
  expect(seen.now).toMatchObject({ value: true, saving: false, problem: null });
  expect(JSON.parse(local.map.get(PERSONAL_CACHE_KEY)!)).toEqual([row(true)]);
});

it("neuspjeh vraća staru vrijednost i javlja zašto; sljedeće dobro spremanje briše poruku", async () => {
  const held = heldPort();
  const seen = mount(createPersonalStore(held.port, memory().store, window));
  await act(async () => held.reads[0]!({ kind: "ready", values: [row(false)] }));
  let outcome: unknown;
  await act(async () => { const p = seen.now!.save(true); held.saves[0]!({ kind: "refused" }); outcome = await p; });
  expect(outcome).toBe("refused");
  expect(seen.now).toMatchObject({ value: false, saving: false, problem: "refused" });
  await act(async () => { const p = seen.now!.save(true); held.saves[1]!({ kind: "failed" }); await p; });
  expect(seen.now?.problem).toBe("failed");
  await act(async () => { const p = seen.now!.save(true); held.saves[2]!({ kind: "saved", values: [row(true)], changed: [] }); await p; });
  expect(seen.now).toMatchObject({ value: true, problem: null });
});

it("druga kartica: događaj storage donosi njezine vrijednosti, a brisanje kopije (odjava) ih uklanja", async () => {
  const held = heldPort();
  const seen = mount(createPersonalStore(held.port, memory().store, window));
  await act(async () => held.reads[0]!({ kind: "ready", values: [row(false)] }));
  act(() => window.dispatchEvent(new StorageEvent("storage", { key: PERSONAL_CACHE_KEY, newValue: JSON.stringify([row(true)]) })));
  expect(seen.now?.value).toBe(true);
  act(() => window.dispatchEvent(new StorageEvent("storage", { key: "drugi.kljuc", newValue: "[]" })));
  expect(seen.now?.value).toBe(true);
  act(() => window.dispatchEvent(new StorageEvent("storage", { key: PERSONAL_CACHE_KEY, newValue: null })));
  expect(seen.now).toMatchObject({ value: false, setting: null });
});

it("bez odgovora poslužitelja sljedeća kuka pita ponovno; nakon odgovora više ne", async () => {
  const held = heldPort();
  const store = createPersonalStore(held.port, memory().store, window);
  await act(async () => { const p = store.load(); held.reads[0]!({ kind: "unavailable" }); await p; });
  mount(store);
  expect(held.reads).toHaveLength(2);
  await act(async () => held.reads[1]!({ kind: "ready", values: [row(true)] }));
  await act(async () => { await store.load(); });
  expect(held.reads).toHaveLength(2);
});

it("prvo iscrtavanje na poslužitelju ne nosi ničije vrijednosti", async () => {
  const { renderToString } = await import("react-dom/server");
  const store = createPersonalStore(heldPort().port, memory({ [PERSONAL_CACHE_KEY]: JSON.stringify([row(true)]) }).store, null);
  let value: boolean | null = null;
  function Probe() { value = usePersonalSetting("display.reduced_motion", false, store).value; return null; }
  renderToString(h(Probe));
  expect(value).toBe(false);
});

it("vrijednost druge vrste od zadane ne prikazuje se; sve kuke dijele jedan upit", async () => {
  const held = heldPort();
  const store = createPersonalStore(held.port, memory().store, window);
  const seen = mount(store);
  const second = { now: null as PersonalSettingView<number> | null };
  function Other() { second.now = usePersonalSetting("display.reduced_motion", 7, store); return null; }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(h(Other)));
  expect(held.reads).toHaveLength(1);
  await act(async () => held.reads[0]!({ kind: "ready", values: [row(true)] }));
  expect(seen.now?.value).toBe(true);
  expect(second.now?.value).toBe(7);
  act(() => root.unmount());
});
