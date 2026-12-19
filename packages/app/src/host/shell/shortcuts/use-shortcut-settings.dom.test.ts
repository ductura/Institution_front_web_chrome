// @vitest-environment jsdom
// POST-WEB-PRECACI-LOGIKA: a saved change reaches the live shortcut at once (no reload); an unsaved one changes nothing.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { PersonalSetting, PersonalSettingsPort, PersonalValue } from "@/client/personal-settings";
import { createPersonalStore } from "../../settings/personal/store";
import { SHORTCUT_KEYS } from "./shell-shortcuts";
import { useShellShortcut, useShortcutSettings, type ShortcutSettingsView } from "./use-shortcut-settings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (key: string, value: PersonalValue, bound: PersonalSetting["bound"] = null): PersonalSetting => ({ key, value, source: "personal", bound, updatedAt: null });
const BASE: PersonalSetting[] = [row(SHORTCUT_KEYS.enabled, true), row(SHORTCUT_KEYS.singleKey, true), row(SHORTCUT_KEYS.preset, "standardni")];

/** A server stand-in that keeps what is saved, or refuses. */
function server(refuse = false, start: PersonalSetting[] = BASE) {
  let values = start;
  const port: PersonalSettingsPort = {
    read: async () => ({ kind: "ready", values }),
    save: async (changes) => {
      if (refuse) return { kind: "refused" };
      values = values.map((v) => { const c = changes.find((x) => x.key === v.key); return c && c.value !== null ? { ...v, value: c.value } : v; });
      return { kind: "saved", values, changed: changes.map((c) => c.key) };
    },
  };
  return port;
}

let unmount: (() => void) | null = null;
afterEach(() => { unmount?.(); unmount = null; });
const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

function mount(port: PersonalSettingsPort) {
  const store = createPersonalStore(port, null, null);
  const view: { now: ShortcutSettingsView | null } = { now: null };
  const fired = vi.fn();
  function Probe() {
    view.now = useShortcutSettings(store);
    useShellShortcut("palette", fired, store);
    useShellShortcut("shortcutList", () => fired("list"), store);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(h(Probe)));
  unmount = () => act(() => root.unmount());
  return { view, fired };
}
const press = (init: KeyboardEventInit) => act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); });

it("turning shortcuts off in the settings silences the palette at once", async () => {
  const { view, fired } = mount(server());
  await flush();
  press({ key: "k", ctrlKey: true });
  expect(fired).toHaveBeenCalledTimes(1);
  await act(async () => { expect(await view.now!.setEnabled(false)).toBe("saved"); });
  expect(view.now!.settings.enabled).toBe(false);
  press({ key: "k", ctrlKey: true });
  expect(fired).toHaveBeenCalledTimes(1);
  await act(async () => { await view.now!.setEnabled(true); });
  press({ key: "k", metaKey: true });
  expect(fired).toHaveBeenCalledTimes(2);
});

it("single keys off keeps the chords; the other layout moves the keys, both without reload", async () => {
  const { view, fired } = mount(server());
  await flush();
  press({ key: "?" });
  expect(fired).toHaveBeenLastCalledWith("list");
  await act(async () => { await view.now!.setSingleKey(false); });
  fired.mockClear();
  press({ key: "?" });
  expect(fired).not.toHaveBeenCalled();
  press({ key: "/", ctrlKey: true });
  expect(fired).toHaveBeenCalledWith("list");
  await act(async () => { await view.now!.setPreset("zamjenski"); });
  fired.mockClear();
  press({ key: "/", ctrlKey: true });
  press({ key: "k", ctrlKey: true });
  expect(fired).not.toHaveBeenCalled();
  press({ key: "p", code: "KeyP", altKey: true });
  expect(fired).toHaveBeenCalledTimes(1);
});

it("a save the server refuses changes nothing: the shortcut still fires and the problem is shown", async () => {
  const { view, fired } = mount(server(true));
  await flush();
  await act(async () => { expect(await view.now!.setEnabled(false)).toBe("refused"); });
  expect(view.now!.settings.enabled).toBe(true);
  expect(view.now!.problem).toBe("refused");
  press({ key: "k", ctrlKey: true });
  expect(fired).toHaveBeenCalledTimes(1);
});

it("a server value the code does not know is the standard layout, and an institution lock is reported", async () => {
  const { view } = mount(server(false, [row(SHORTCUT_KEYS.enabled, true), row(SHORTCUT_KEYS.singleKey, false, { locked: true }), row(SHORTCUT_KEYS.preset, "buduci")]));
  await flush();
  expect(view.now!.settings).toEqual({ enabled: true, singleKey: false, preset: "standardni" });
  expect(view.now!.locked).toEqual({ enabled: false, singleKey: true, preset: false });
});

it("takes no key while another handler has already used it (defaultPrevented)", async () => {
  const { fired } = mount(server());
  await flush();
  act(() => { document.addEventListener("keydown", (e) => e.preventDefault(), { capture: true, once: true }); });
  press({ key: "k", ctrlKey: true });
  expect(fired).not.toHaveBeenCalled();
});
