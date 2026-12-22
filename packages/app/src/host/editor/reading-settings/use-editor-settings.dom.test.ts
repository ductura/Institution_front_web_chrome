// @vitest-environment jsdom
// POST-WEB-EDITOR-POSTAVKE: the editor's personal keys and the browser copy. Invented values, a stand-in port.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { PersonalRead, PersonalSetting, PersonalSettingsPort, PersonalValue } from "@/client/personal-settings";
import { createPersonalStore } from "../../settings/personal/store";
import { createReadingStore } from "../../shared/reading-prefs";
import { isReadingSynced, loadReadAloudRate, readAloudRate, resetReadAloudRateNow, setReadAloudRate } from "./rate-store";
import { connectEditorSettings, EDITOR_KEYS, useEditorSettings, type EditorSettings } from "./use-editor-settings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (key: string, value: PersonalValue, source: PersonalSetting["source"] = "personal"): PersonalSetting => ({ key, value, source, bound: null, updatedAt: null });
const defaults = () => [
  row(EDITOR_KEYS.spellcheck, true, "default"), row(EDITOR_KEYS.lineWidth, "uobicajeno", "default"),
  row(EDITOR_KEYS.focusDefault, false, "default"), row(EDITOR_KEYS.wordCount, true, "default"), row(EDITOR_KEYS.readingRate, "1", "default"),
];
const account = (changed: Record<string, PersonalValue>) => defaults().map((r) => (r.key in changed ? row(r.key, changed[r.key]!) : r));

/** A server stand-in that keeps what it is sent. */
function server(first: PersonalSetting[] | PersonalRead["kind"] = defaults()) {
  let values = Array.isArray(first) ? first : [];
  const sent: [string, PersonalValue | null][] = [];
  const state = { fail: false };
  const port: PersonalSettingsPort = {
    read: async () => (typeof first === "string" ? { kind: first as "signedOut" } : { kind: "ready", values }),
    save: async (changes) => {
      for (const c of changes) sent.push([c.key, c.value]);
      if (state.fail) return { kind: "failed" };
      values = values.map((r) => { const c = changes.find((x) => x.key === r.key); return c ? row(r.key, c.value!) : r; });
      return { kind: "saved", values, changed: changes.map((c) => c.key) };
    },
  };
  return { port, sent, state };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const stops: (() => void)[] = [];
afterEach(() => { for (const stop of stops.splice(0)) stop(); });

async function open(s: ReturnType<typeof server>) {
  const reading = createReadingStore();
  const personal = createPersonalStore(s.port, localStorage, null);
  const stop = connectEditorSettings(reading, personal);
  stops.push(stop);
  await personal.load();
  await settle();
  return { reading, personal, stop };
}

beforeEach(() => {
  resetReadAloudRateNow();
  localStorage.clear();
});

describe("editor settings and the account", () => {
  it("moves a choice made in this browser to an account that never chose, after sign-in", async () => {
    createReadingStore().set("width", "wide");
    setReadAloudRate(1.5);
    const s = server();
    const { reading } = await open(s);
    expect(s.sent).toEqual([[EDITOR_KEYS.lineWidth, "siroko"], [EDITOR_KEYS.readingRate, "1.5"]]);
    expect(reading.get().width).toBe("wide");
    expect(readAloudRate()).toBe(1.5);
    expect(isReadingSynced()).toBe(true);
  });

  it("puts the account's values on the screen and keeps them as the local copy", async () => {
    createReadingStore().set("width", "wide");
    const s = server(account({ [EDITOR_KEYS.lineWidth]: "usko", [EDITOR_KEYS.readingRate]: "0.75" }));
    const { reading } = await open(s);
    expect(s.sent).toEqual([]);
    expect(reading.get().width).toBe("narrow");
    expect(document.documentElement.getAttribute("data-reading-width")).toBe("narrow");
    expect(loadReadAloudRate()).toBe(0.75);
  });

  it("never moves one account's copy to the next account on the same browser", async () => {
    const a = await open(server(account({ [EDITOR_KEYS.lineWidth]: "usko", [EDITOR_KEYS.readingRate]: "1.25" })));
    a.stop();
    const next = server();
    const b = await open(next);
    expect(next.sent).toEqual([]);
    expect(b.reading.get().width).toBe("standard");
    expect(readAloudRate()).toBe(1);
  });

  it("sends a new choice, the last one winning", async () => {
    const s = server();
    const { reading, personal } = await open(s);
    reading.set("width", "narrow");
    reading.set("width", "wide");
    setReadAloudRate(1.25);
    await settle();
    expect(s.sent).toEqual(expect.arrayContaining([[EDITOR_KEYS.readingRate, "1.25"]]));
    expect(personal.snapshot().values.get(EDITOR_KEYS.lineWidth)?.value).toBe("siroko");
    expect(reading.get().width).toBe("wide");
  });

  it("keeps a choice the server did not take on screen, also after another setting is saved", async () => {
    const s = server();
    const { reading, personal } = await open(s);
    s.state.fail = true;
    reading.set("width", "wide");
    await settle();
    expect(personal.snapshot().problems.get(EDITOR_KEYS.lineWidth)).toBe("failed");
    s.state.fail = false;
    await personal.save(EDITOR_KEYS.spellcheck, false);
    expect(reading.get().width).toBe("wide");
  });

  it.each(["signedOut", "unavailable"] as const)("leaves the local copy alone when the answer is %s", async (kind) => {
    createReadingStore().set("width", "wide");
    setReadAloudRate(1.5);
    const s = server(kind);
    const { reading } = await open(s);
    expect(reading.get().width).toBe("wide");
    expect(readAloudRate()).toBe(1.5);
    expect(s.sent).toEqual([]);
    expect(isReadingSynced()).toBe(false);
  });

  it("falls back to the default for a value the interface does not know", async () => {
    createReadingStore().set("width", "wide");
    const { reading } = await open(server(account({ [EDITOR_KEYS.lineWidth]: "ogromno", [EDITOR_KEYS.readingRate]: "3" })));
    expect(reading.get().width).toBe("standard");
    expect(readAloudRate()).toBe(1);
  });

  it("gives the dialog and the settings section all five keys", async () => {
    const s = server(account({ [EDITOR_KEYS.spellcheck]: false }));
    const personal = createPersonalStore(s.port, localStorage, null);
    const reading = createReadingStore();
    let seen: EditorSettings | undefined;
    const Probe = () => { seen = useEditorSettings(reading, personal); return null; };
    const root = createRoot(document.createElement("div"));
    await act(async () => { root.render(createElement(Probe)); await settle(); });
    expect([seen?.spellcheck.value, seen?.focusDefault.value, seen?.wordCount.value, seen?.lineWidth.value, seen?.readingRate.value])
      .toEqual([false, false, true, "uobicajeno", "1"]);
    await act(async () => { await seen!.wordCount.save(false); });
    expect(seen?.wordCount.value).toBe(false);
    act(() => root.unmount());
  });
});
