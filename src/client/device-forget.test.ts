import { describe, expect, it } from "vitest";

import { EXIT_COPY_KEY_PREFIX, forgetPersonOnDevice, forgetStore, KEPT_AFTER_SIGN_OUT } from "./device-forget";

function memory(keys: string[]) {
  const data = new Map(keys.map((k) => [k, "x"]));
  return {
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => { data.delete(k); },
    get length() { return data.size; },
    data,
  };
}

// Invented work ids and scopes; the keys are the ones the app writes.
const PERSONAL = [
  "ductura.writing-help.rad-1",
  "ductura.draft-notes.rad-1",
  "ductura.editor.work-parts:rad-1",
  "ductura.editor.hole-notes:rad-1",
  "ductura.writing-session:s-1:rad-1",
  "ductura.writing-session-log:s-1:rad-1",
  "ductura.editor.source-keep:rad-1",
  "ductura.editor.glossary:rad-1",
  "ductura.comments.seen.rad-1",
  "ductura.pravopis.v1",
  "ductura.pravopis.rad.v1.rad-1",
  "ductura.asistent.razgovori.rad-1",
  "ductura-unsent:obrazac",
  "ductura.pins.v1.student.abc",
  "ductura.obavijesti.abc",
  "ductura.outline.v1:rad-1",
  "ductura:editor:addons:rad-1",
];
const DISPLAY = [
  "ductura.theme",
  "ductura.interface-locale",
  "ductura.reading.v1",
  "ductura.toolbar.prefs.v1",
  "ductura.editor.layout",
  "ductura.editor.panel-layouts",
  "ductura-traka",
  "ductura.home.v1",
  "ductura.evidence-log.kept.v1",
  "ductura:editor:gutter",
  "ductura:editor:page-estimate",
  "ductura:editor:paged",
  "ductura:editor-help",
];
const OTHER = ["ductus-session-current", "ductus-session-ended", "nesto-drugo"];

describe("forgetPersonOnDevice (SIG-ODJAVA-WEB)", () => {
  it("removes every ductura key of the person and keeps only display settings, exit copies and other apps' keys", () => {
    const exitCopy = `${EXIT_COPY_KEY_PREFIX}s-1:rad-1:journal`;
    const local = memory([...PERSONAL, ...DISPLAY, exitCopy, ...OTHER]);
    const tab = memory(["ductura.predaja.rad-1", "ductura.draft-plan-unsaved", "ductura.theme", "nesto-drugo"]);
    forgetPersonOnDevice(local, tab);
    expect([...local.data.keys()].sort()).toEqual([...DISPLAY, exitCopy, ...OTHER].sort());
    // Nothing of the tab's own storage stays after a sign-out, not even a setting.
    expect([...tab.data.keys()]).toEqual(["nesto-drugo"]);
  });

  it("keeps a listed key exactly, never a longer key that only starts with it", () => {
    const store = memory(["ductura.theme", "ductura.theme.extra", "ductura.home.v1x", "ductura:editor:paged:rad-1", "ductura:editor:addons:rad-1"]);
    forgetStore(store);
    expect([...store.data.keys()]).toEqual(["ductura.theme"]);
  });

  it("lists no key that holds what a person wrote", () => {
    for (const kept of KEPT_AFTER_SIGN_OUT) expect(PERSONAL.some((key) => key === kept || key.startsWith(kept))).toBe(false);
  });

  it("never throws: missing or refusing storage is left as it is and the next key still goes", () => {
    expect(() => forgetPersonOnDevice(null, null)).not.toThrow();
    const refusing = { key: () => { throw new Error("SecurityError"); }, length: 1, removeItem: () => undefined };
    expect(() => forgetStore(refusing)).not.toThrow();
    const store = memory(["ductura.writing-help.a", "ductura.writing-help.b"]);
    let first = true;
    const removeItem = store.removeItem;
    store.removeItem = (k: string) => { if (first) { first = false; throw new Error("busy"); } removeItem(k); };
    forgetStore(store);
    expect([...store.data.keys()]).toEqual(["ductura.writing-help.a"]);
  });
});
