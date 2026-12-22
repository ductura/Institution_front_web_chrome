// POST-WEB-PRECACI-EDITOR: the editor's keys outside the command listener (focus, structure, side panel, clean text,
// comment, manual copy) do nothing while the person's shortcuts are switched off.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { listenCleanKey } from "../../../../packages/app/src/host/editor/toolbar/clean-key";
import { listenManualCopyKey } from "../../../../packages/app/src/host/editor/work-history/manual-copy";
import { createPersonalStore } from "../../../../packages/app/src/host/settings/personal/store";
import { togglesFocus } from "../layout-prefs/focus-mode";
import { togglesPanel } from "../layout-prefs/side-visibility";
import { togglesRail } from "../layout-prefs/structure-rail";
import { currentShortcutSettings } from "./shortcut-settings";

const state = vi.hoisted(() => ({ on: true }));
vi.mock("./shortcut-settings", async (original) => ({
  ...(await original<typeof import("./shortcut-settings")>()),
  editorShortcutsOn: () => state.on,
}));

const press = (key: string, extra: Partial<KeyboardEvent> = {}) => ({
  key, code: "", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false,
  defaultPrevented: false, isComposing: false, repeat: false, ...extra,
}) as KeyboardEvent;

/** A page that only hands the key to whoever listens. */
function page() {
  let listener: (event: KeyboardEvent) => void = () => undefined;
  return {
    target: {
      addEventListener: (_: string, on: (event: KeyboardEvent) => void) => { listener = on; },
      removeEventListener: () => undefined,
      querySelector: () => null,
    } as unknown as Document,
    key: (event: Partial<KeyboardEvent>) => {
      const preventDefault = vi.fn();
      listener({ ...press("h"), ...event, preventDefault } as KeyboardEvent);
      return preventDefault;
    },
  };
}

beforeEach(() => { state.on = true; });

describe("keys outside the command listener", () => {
  it("answer while shortcuts are on and not while they are off", () => {
    for (const on of [true, false]) {
      state.on = on;
      expect(togglesFocus(press("."), false, false)).toBe(on);
      expect(togglesRail(press("\\"), false)).toBe(on);
      expect(togglesPanel(press("\\", { shiftKey: true }), false)).toBe(on);
      const toggle = vi.fn();
      const clean = page();
      listenCleanKey(toggle, clean.target);
      clean.key({ key: "h", altKey: true });
      expect(toggle).toHaveBeenCalledTimes(on ? 1 : 0);
    }
  });
  it("leaves focus mode by Esc also with shortcuts off", () => {
    state.on = false;
    expect(togglesFocus(press("Escape", { ctrlKey: false }), true, false)).toBe(true);
  });
  it("off, Ctrl+S makes no copy and still keeps the browser's Save page away", () => {
    state.on = false;
    const may = vi.fn(() => false);
    const copy = page();
    listenManualCopyKey({ may, say: vi.fn() } as never, copy.target);
    expect(copy.key({ key: "s" })).toHaveBeenCalled();
    expect(may).not.toHaveBeenCalled();
  });
});

describe("the current settings (the store's values, read on every key)", () => {
  const store = (values: unknown[]) => createPersonalStore(
    { read: async () => ({ kind: "ready", values }), save: async () => ({ kind: "failed" }) } as never, null, null);
  const row = (key: string, value: unknown) => ({ key, value, source: "user", bound: null, updatedAt: null });

  it("are the defaults until the server answers, then the server's values", async () => {
    const personal = store([row("shortcuts.enabled", false), row("shortcuts.preset", "zamjenski")]);
    expect(currentShortcutSettings(personal)).toEqual({ enabled: true, singleKey: true, preset: "standardni" });
    await personal.load();
    expect(currentShortcutSettings(personal)).toEqual({ enabled: false, singleKey: true, preset: "zamjenski" });
  });
  it("read a value of the wrong kind or an unknown layout as the default", async () => {
    const personal = store([row("shortcuts.enabled", "false"), row("shortcuts.preset", "treci")]);
    await personal.load();
    expect(currentShortcutSettings(personal)).toEqual({ enabled: true, singleKey: true, preset: "standardni" });
  });
});
