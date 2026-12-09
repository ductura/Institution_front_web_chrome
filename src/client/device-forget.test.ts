import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  claimDevice,
  DEVICE_OWNER_KEY,
  EXIT_COPY_KEY_PREFIX,
  forgetPersonOnDevice,
  forgetStore,
  isKept,
  isPersonalNote,
  KEPT_AFTER_SIGN_OUT,
  KEPT_NOTES_PREFIX,
  PERSONAL_NOTES,
} from "./device-forget";

function memory(keys: string[] | Record<string, string>) {
  const data = new Map(Array.isArray(keys) ? keys.map((k) => [k, "x"]) : Object.entries(keys));
  return {
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
    get length() { return data.size; },
    data,
  };
}

// Invented scopes and work ids; the keys are the ones the app writes.
const ANA = "a".repeat(64);
const BOR = "b".repeat(64);

const NOTES = [
  "ductura.writing-help.rad-1",
  "ductura.draft-notes.rad-1",
  "ductura.draft-notes-migrated.rad-1",
  "ductura.editor.hole-notes:rad-1",
  "ductura.pravopis.v1",
  "ductura.pravopis.rad.v1.rad-1",
  "ductura.asistent.razgovori.rad-1",
];
const PERSONAL = [
  "ductura.editor.work-parts:rad-1",
  "ductura.writing-session:s-1:rad-1",
  "ductura.writing-session-log:s-1:rad-1",
  "ductura.editor.source-keep:rad-1",
  "ductura.editor.glossary:rad-1",
  "ductura.comments.seen.rad-1",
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

const notesOf = (store: ReturnType<typeof memory>) => [...store.data.keys()].filter(isPersonalNote).sort();

describe("forgetPersonOnDevice (SIG-ODJAVA-WEB)", () => {
  it("removes the person's keys, puts the notes aside under the owner and keeps display settings, exit copies and other apps' keys", () => {
    const exitCopy = `${EXIT_COPY_KEY_PREFIX}s-1:rad-1:journal`;
    const local = memory([...NOTES, ...PERSONAL, ...DISPLAY, exitCopy, ...OTHER]);
    local.setItem(DEVICE_OWNER_KEY, ANA);
    const tab = memory(["ductura.predaja.rad-1", "ductura.draft-plan-unsaved", "ductura.theme", "nesto-drugo"]);
    forgetPersonOnDevice(local, tab);
    const aside = NOTES.map((k) => `${KEPT_NOTES_PREFIX}${ANA}:${k}`);
    expect([...local.data.keys()].sort()).toEqual([...DISPLAY, exitCopy, ...OTHER, ...aside].sort());
    // Nothing of the tab's own storage stays after a sign-out, not even a setting.
    expect([...tab.data.keys()]).toEqual(["nesto-drugo"]);
  });

  it("removes open notes that have no owner", () => {
    const local = memory(NOTES);
    forgetPersonOnDevice(local, null);
    expect([...local.data.keys()]).toEqual([]);
  });

  it("keeps a listed key exactly, never a longer key that only starts with it", () => {
    const store = memory(["ductura.theme", "ductura.theme.extra", "ductura.home.v1x", "ductura:editor:paged:rad-1", "ductura:editor:addons:rad-1"]);
    forgetStore(store);
    expect([...store.data.keys()]).toEqual(["ductura.theme"]);
  });

  it("keeps open nothing a person wrote: settings never match a note or a personal key", () => {
    for (const key of [...NOTES, ...PERSONAL]) expect(isKept(key)).toBe(false);
    for (const key of NOTES) expect(isPersonalNote(key)).toBe(true);
    for (const key of [...PERSONAL, ...DISPLAY]) expect(isPersonalNote(key)).toBe(false);
  });

  it("never throws: missing or refusing storage is left as it is and the next key still goes", () => {
    expect(() => forgetPersonOnDevice(null, null)).not.toThrow();
    const refusing = { key: () => { throw new Error("SecurityError"); }, length: 1, removeItem: () => undefined };
    expect(() => forgetStore(refusing)).not.toThrow();
    const store = memory(["ductura.comments.seen.a", "ductura.comments.seen.b"]);
    let first = true;
    const removeItem = store.removeItem;
    store.removeItem = (k: string) => { if (first) { first = false; throw new Error("busy"); } removeItem(k); };
    forgetStore(store);
    expect([...store.data.keys()]).toEqual(["ductura.comments.seen.a"]);
  });

  it("removes a note it cannot put aside rather than leave it open", () => {
    const local = memory({ [DEVICE_OWNER_KEY]: ANA, "ductura.writing-help.rad-1": "moja bilješka" });
    local.setItem = () => { throw new Error("QuotaExceededError"); };
    forgetPersonOnDevice(local, null);
    expect(local.data.has("ductura.writing-help.rad-1")).toBe(false);
  });
});

describe("claimDevice (SIG-ODJAVA-WEB)", () => {
  it("gives the same person their notes back after signing in again", () => {
    const local = memory({});
    claimDevice(ANA, local);
    local.setItem("ductura.writing-help.rad-1", "Anina bilješka");
    local.setItem("ductura.pravopis.v1", '{"enabled":true,"user":["riječ"]}');
    forgetPersonOnDevice(local, null);
    expect(notesOf(local)).toEqual([]);
    claimDevice(ANA, local);
    expect(local.getItem("ductura.writing-help.rad-1")).toBe("Anina bilješka");
    expect(local.getItem("ductura.pravopis.v1")).toBe('{"enabled":true,"user":["riječ"]}');
    expect([...local.data.keys()].some((k) => k.startsWith(KEPT_NOTES_PREFIX))).toBe(false);
  });

  it("never shows another person someone else's notes, and keeps them for their owner", () => {
    const local = memory({});
    claimDevice(ANA, local);
    local.setItem("ductura.draft-notes.rad-1", "Anina poglavlja");
    forgetPersonOnDevice(local, null);
    claimDevice(BOR, local);
    expect(notesOf(local)).toEqual([]);
    expect(local.getItem(DEVICE_OWNER_KEY)).toBe(BOR);
    forgetPersonOnDevice(local, null);
    claimDevice(ANA, local);
    expect(local.getItem("ductura.draft-notes.rad-1")).toBe("Anina poglavlja");
  });

  it("puts the notes of a browser closed without signing out aside before another person sees them", () => {
    const local = memory({});
    claimDevice(ANA, local);
    local.setItem("ductura.editor.hole-notes:rad-1", "Anina rupa");
    local.setItem("ductura.asistent.razgovori.rad-1", "razgovor");
    // No sign-out: the next person signs in on the same browser.
    claimDevice(BOR, local);
    expect(notesOf(local)).toEqual([]);
    claimDevice(ANA, local);
    expect(local.getItem("ductura.editor.hole-notes:rad-1")).toBe("Anina rupa");
    expect(local.getItem("ductura.asistent.razgovori.rad-1")).toBe("razgovor");
  });

  it("removes old open notes without an owner at the first sign-in", () => {
    const local = memory({ "ductura.writing-help.rad-1": "stara", "ductura.pravopis.v1": "{}", "ductura.theme": "tamna" });
    claimDevice(ANA, local);
    expect(notesOf(local)).toEqual([]);
    expect([...local.data.keys()].some((k) => k.startsWith(KEPT_NOTES_PREFIX))).toBe(false);
    expect(local.getItem("ductura.theme")).toBe("tamna");
    expect(local.getItem(DEVICE_OWNER_KEY)).toBe(ANA);
  });

  it("leaves the open notes of the same person alone and lets a newer open note win over the one put aside", () => {
    const local = memory({
      [DEVICE_OWNER_KEY]: ANA,
      "ductura.writing-help.rad-1": "nova",
      [`${KEPT_NOTES_PREFIX}${ANA}:ductura.writing-help.rad-1`]: "stara",
    });
    claimDevice(ANA, local);
    expect(local.getItem("ductura.writing-help.rad-1")).toBe("nova");
    expect(local.data.size).toBe(2);
  });

  it("restores only note keys and ignores a scope that is not opaque", () => {
    const local = memory({ [`${KEPT_NOTES_PREFIX}${ANA}:ductura.pins.v1.x`]: "1", "ductura.writing-help.rad-1": "x" });
    claimDevice("ana@example.org", local);
    expect(local.data.size).toBe(2);
    claimDevice(ANA, local);
    expect(local.getItem("ductura.pins.v1.x")).toBeNull();
    expect(() => claimDevice(ANA, null)).not.toThrow();
  });
});

// Every `ductura.` storage key the source writes is either a note (kept per person), a display
// setting (kept as it is) or listed here as removed at sign-out. A new key fails until it is placed.
const REMOVED_AT_SIGN_OUT = [
  "ductura.device-owner",
  "ductura.editor.work-parts:",
  "ductura.editor.chars",
  "ductura.editor.left.",
  "ductura.editor.hints-ok:",
  "ductura.editor.recent-sources:",
  "ductura.editor.source-keep:",
  "ductura.editor.source-plan:",
  "ductura.editor.source-state:",
  "ductura.editor.sheet-toc:",
  "ductura.editor.abbreviations:",
  "ductura.editor.glossary:",
  "ductura.writing-session:",
  "ductura.writing-session-log:",
  "ductura.comments.seen.",
  "ductura.messages.seen.",
  "ductura.teacher.lit-seen:",
  "ductura.pregled.zanemareno.v1.",
  "ductura.outline.v1:",
  "ductura.pins.v1.",
  "ductura.obavijesti.",
  "ductura.predaja.",
  "ductura.course-copy.pending:",
  "ductura.nastavnik.",
  "ductura.draft-plan.",
  "ductura.draft-plan-unsaved",
];

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.tsx?$/.test(name) && !/\.(test|spec|dom\.test)\.tsx?$/.test(name) && !name.endsWith(".d.ts")) out.push(path);
  }
  return out;
}

describe("every ductura. storage key is placed (SIG-ODJAVA-WEB)", () => {
  it("is a note, a display setting or removed at sign-out", () => {
    const placed = (literal: string) =>
      isPersonalNote(literal) || isKept(literal) ||
      REMOVED_AT_SIGN_OUT.some((entry) => literal === entry || ((entry.endsWith(".") || entry.endsWith(":")) && literal.startsWith(entry)));
    const dirs = [join(ROOT, "src"), ...readdirSync(join(ROOT, "packages")).map((p) => join(ROOT, "packages", p, "src"))];
    const unplaced = new Set<string>();
    let seen = 0;
    for (const dir of dirs) {
      try { statSync(dir); } catch { continue; }
      for (const file of sources(dir)) {
        for (const match of readFileSync(file, "utf8").matchAll(/["'`](ductura\.[A-Za-z0-9._:-]*)/g)) {
          seen++;
          if (!placed(match[1]!)) unplaced.add(match[1]!);
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect([...unplaced].sort()).toEqual([]);
    for (const note of PERSONAL_NOTES) expect(KEPT_AFTER_SIGN_OUT).not.toContain(note);
  });
});
