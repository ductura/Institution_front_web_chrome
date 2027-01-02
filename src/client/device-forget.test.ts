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
  TEACHER_COPY_KEY_PREFIX,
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
  "ductura.editor.left.stash:rad-1",
  "ductura.editor.left.thread:rad-1",
  "ductura.editor.glossary:rad-1",
  "ductura.editor.abbreviations:rad-1",
  "ductura.editor.source-plan:rad-1",
  "ductura.editor.source-keep:rad-1",
  "ductura.editor.source-held:rad-1",
  "ductura.editor.note-links:rad-1",
  "ductura.word-comments.rad-1",
  "ductura.writing-session-log:[\"s-1\",\"rad-1\"]",
  "ductura.rubric-self.v1:abc:rad-1:1",
];
const PERSONAL = [
  "ductura-recenzije-prikaz",
  "ductura.journal-ticket",
  "ductura.editor.mistakes.v1:student-1",
  "ductura:studio:pending:v1:" + "a".repeat(64),
  // Held while a session was over and read outside the editor, so before anyone is known here.
  "ductura-unsent:obrazac",
  "ductura.editor.work-parts:rad-1",
  "ductura.writing-session:s-1:rad-1",
  "ductura.comments.seen.rad-1",
  "ductura.comments.view:rad-1",
  "ductura.pins.v1.student.abc",
  "ductura.settings.layout.student",
  "ductura.student.background.v1.student.abc",
  "ductura.student.background.v1.teacher.abc.light",
  "ductura.obavijesti.abc",
  "ductura.outline.v1:rad-1",
  "ductura:editor:addons:rad-1",
  // NAR-10: which key suggestions were shown or turned off; goes at sign-out with the person.
  "ductura.shortcut-tips",
];
const DISPLAY = [
  "ductura.theme",
  "ductura.editor.simple-view.v1",
  "ductura.display.v1",
  "ductura.teacher.typography.v1",
  "ductura.appearance.v1",
  "ductura.group.teacher-works",
  "ductura.table.columns.v1.coverage",
  "ductura.interface-locale",
  "ductura.reading.v1",
  "ductura.toolbar.prefs.v1",
  "ductura.editor.layout",
  "ductura.editor.panel-layouts",
  "ductura.editor.sides.v1",
  "ductura.editor.page-zoom",
  "ductura.editor.lastTextColor",
  "ductura-traka",
  "ductura.home.v1",
  "ductura.replay.display",
  "ductura.evidence-log.kept.v1",
  "ductura:editor:gutter",
  "ductura:editor:page-estimate",
  "ductura:editor:paged",
  "ductura:editor-help",
];
const OTHER = ["ductus-session-current", "ductus-session-ended", "nesto-drugo"];

// A storage of a fixed size, as a full browser storage: a write past it is refused.
function full(keys: Record<string, string>) {
  const store = memory(keys);
  const size = () => [...store.data].reduce((n, [k, v]) => n + k.length + v.length, 0);
  const limit = size();
  const setItem = store.setItem;
  store.setItem = (k: string, v: string) => {
    const before = store.data.get(k);
    setItem(k, v);
    if (size() > limit + 100) { if (before === undefined) store.data.delete(k); else store.data.set(k, before); throw new Error("QuotaExceededError"); }
  };
  return store;
}

const notesOf = (store: ReturnType<typeof memory>) => [...store.data.keys()].filter(isPersonalNote).sort();

describe("forgetPersonOnDevice (SIG-ODJAVA-WEB)", () => {
  it("removes the person's keys, puts the notes aside under the owner and keeps display settings, exit copies and other apps' keys", () => {
    const exitCopy = `${EXIT_COPY_KEY_PREFIX}s-1:rad-1:journal`;
    const teacherCopy = `${TEACHER_COPY_KEY_PREFIX}s-1:1`;
    const local = memory([...NOTES, ...PERSONAL, ...DISPLAY, exitCopy, teacherCopy, ...OTHER]);
    local.setItem(DEVICE_OWNER_KEY, ANA);
    const tab = memory(["ductura.editor.edit-place.rad-1", "ductura.replay.step.synthetic", "ductura.predaja.rad-1", "ductura.draft-plan-unsaved", "ductura.revision-plan-notes", "ductura.theme", "nesto-drugo"]);
    forgetPersonOnDevice(local, tab);
    const aside = NOTES.map((k) => `${KEPT_NOTES_PREFIX}${ANA}:${k}`);
    expect([...local.data.keys()].sort()).toEqual([...DISPLAY, exitCopy, teacherCopy, ...OTHER, ...aside].sort());
    // Nothing of the tab's own storage stays after a sign-out, not even a setting.
    expect([...tab.data.keys()]).toEqual(["nesto-drugo"]);
  });

  it("keeps no local or tab content under the export format of event disputes", () => {
    const key = "ductura.event-disputes.v1";
    const local = memory({ [key]: "prigovor", [DEVICE_OWNER_KEY]: ANA });
    const tab = memory({ [key]: "dopuna" });
    forgetPersonOnDevice(local, tab);
    expect([...local.data.keys()]).toEqual([]);
    expect([...tab.data.keys()]).toEqual([]);
  });

  it("removes the active space a person chose, from this browser and from the tab (ARH-B3)", () => {
    const space = `ductura.aktivni-prostor.v1:${ANA}`;
    const local = memory([space, "ductura.theme"]);
    const tab = memory([space]);
    forgetPersonOnDevice(local, tab);
    expect([...local.data.keys()]).toEqual(["ductura.theme"]);
    expect([...tab.data.keys()]).toEqual([]);
    expect(isKept(space)).toBe(false);
    expect(isPersonalNote(space)).toBe(false);
  });

  it("keeps open notes without an owner where they are, for the first person who signs in", () => {
    const local = memory(NOTES);
    forgetPersonOnDevice(local, null);
    expect(notesOf(local)).toEqual([...NOTES].sort());
  });

  it("keeps a listed key exactly, never a longer key that only starts with it", () => {
    const store = memory(["ductura.theme", "ductura.theme.extra", "ductura.editor.simple-view.v1.extra", "ductura.home.v1x", "ductura:editor:paged:rad-1", "ductura:editor:addons:rad-1"]);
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

  it("puts a note aside in a full storage: the original goes first and makes room for the copy", () => {
    const local = full({ [DEVICE_OWNER_KEY]: ANA, "ductura.writing-help.rad-1": "moja bilješka" });
    forgetPersonOnDevice(local, null);
    expect(notesOf(local)).toEqual([]);
    expect(local.getItem(`${KEPT_NOTES_PREFIX}${ANA}:ductura.writing-help.rad-1`)).toBe("moja bilješka");
    expect(local.getItem(DEVICE_OWNER_KEY)).toBeNull();
  });

  it("writes a note back under its own key when the copy is refused, and keeps the owner mark", () => {
    const local = memory({ [DEVICE_OWNER_KEY]: ANA, "ductura.writing-help.rad-1": "moja bilješka", "ductura.pins.v1.x": "1" });
    const setItem = local.setItem;
    local.setItem = (k: string, v: string) => { if (k.startsWith(KEPT_NOTES_PREFIX)) throw new Error("QuotaExceededError"); setItem(k, v); };
    forgetPersonOnDevice(local, null);
    expect(local.getItem("ductura.writing-help.rad-1")).toBe("moja bilješka");
    expect(local.getItem(DEVICE_OWNER_KEY)).toBe(ANA);
    expect(local.getItem("ductura.pins.v1.x")).toBeNull();
    // Another person signs in while the storage still refuses: the claim fails and shows nothing.
    expect(claimDevice(BOR, local)).toBe(false);
    expect(local.getItem(DEVICE_OWNER_KEY)).toBe(ANA);
    expect(local.getItem("ductura.writing-help.rad-1")).toBe("moja bilješka");
    // Once the storage takes it, the next claim puts the note aside for its owner.
    local.setItem = setItem;
    expect(claimDevice(BOR, local)).toBe(true);
    expect(notesOf(local)).toEqual([]);
    expect(local.getItem(DEVICE_OWNER_KEY)).toBe(BOR);
    expect(claimDevice(ANA, local)).toBe(true);
    expect(local.getItem("ductura.writing-help.rad-1")).toBe("moja bilješka");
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

  it("gives old open notes without an owner to the first person who signs in, under the same keys", () => {
    const local = memory({ "ductura.writing-help.rad-1": "stara", "ductura.pravopis.v1": "{}", "ductura.theme": "tamna" });
    expect(claimDevice(ANA, local)).toBe(true);
    expect(local.getItem("ductura.writing-help.rad-1")).toBe("stara");
    expect(local.getItem("ductura.pravopis.v1")).toBe("{}");
    expect([...local.data.keys()].some((k) => k.startsWith(KEPT_NOTES_PREFIX))).toBe(false);
    expect(local.getItem(DEVICE_OWNER_KEY)).toBe(ANA);
    forgetPersonOnDevice(local, null);
    claimDevice(BOR, local);
    expect(notesOf(local)).toEqual([]);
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

  it("lets a person in when the storage refuses every write, and never leaves another person's mark", () => {
    for (const start of [{}, { [DEVICE_OWNER_KEY]: BOR }] as Record<string, string>[]) {
      const local = memory(start);
      local.setItem = () => { throw new Error("QuotaExceededError"); };
      expect(claimDevice(ANA, local)).toBe(true);
      expect(local.getItem(DEVICE_OWNER_KEY)).toBeNull();
    }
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
  "ductura-recenzije-prikaz",
  "ductura.journal-ticket",
  // 3-R11: whether the whole summary is open, per work, in the tab only (packages/app/src/host/teacher/n10/brief.ts).
  "ductura:sazetak-cijeli:",
  "ductura:studio:pending:v1:",
  "ductura.replay.step.",
  "ductura.device-owner",
  "ductura.editor.work-parts:",
  "ductura.editor.chars",
  "ductura.editor.mistakes.v1:",
  "ductura.editor.hints-ok:",
  // Claim checks the student set aside (packages/app/src/host/editor/claim-source/evidence.ts); like hints-ok, they go.
  "ductura.editor.claim-evidence:",
  "ductura.editor.recent-sources:",
  "ductura.editor.source-state:",
  "ductura.editor.sheet-toc:",
  "ductura.editor.sheet-toc-depth:",
  "ductura.editor.open:",
  "ductura.editor.frame:",
  "ductura.writing-session:",
  "ductura.comments.seen.",
  "ductura.comments.view:",
  "ductura.messages.seen.",
  "ductura.teacher.lit-seen:",
  "ductura.pregled.zanemareno.v1.",
  "ductura.outline.v1:",
  "ductura.pins.v1.",
  "ductura.settings.layout.",
  "ductura.obavijesti.",
  "ductura.predaja.",
  "ductura.course-copy.pending:",
  // OC-26: a working grade typed and not saved (packages/app/src/host/teacher/work/rubric/grade-draft.ts): about a student, so it goes.
  "ductura.work-grade-draft:",
  // OC-26: what was written for the student and not published, in the tab only (packages/app/src/host/teacher/work/rubric/publication-draft.ts).
  "ductura.publication-draft:",
  "ductura.nastavnik.",
  "ductura.draft-plan.",
  "ductura.draft-plan-unsaved",
  "ductura.revision-plan-notes",
  "ductura:editor:addons:",
  "ductura:editor-onboarding:v1:",
  "ductura-ck-recent",
  "ductura-unsent:",
  "ductura-platform-probe",
  // PROC-DODATAK-WORD: the Word pane's link token per document (packages/dodatak-word/src/pohrana.ts): a credential, so it goes.
  "ductura.dodatak-word.v1",
  // ARH-B3: the active space chosen per person (packages/app/src/host/shell/active-space): tied to the person, so it goes.
  "ductura.aktivni-prostor.v1",
  // User-scoped appearance profiles can contain names typed on a shared device.
  "ductura.student.background.v1.",
  "ductura.elementNotes.v1.",
  "ductura.rail.v1.",
  "ductura.guide.page",
  "ductura.guide.editor",
  // NAR-10 (packages/app/src/host/editor/small-helps/shortcut-tip.ts): per-browser tip counts, not kept, so they go.
  "ductura.shortcut-tips",
];

// `ductura:` and `ductura-` literals of files that use the storage but are not storage keys.
// `ductura.` literals that name no storage: the manifest format of the evidence export ZIP (NF-S-EVID-IZVOZ-WEB),
// as the server writes it (Institution_server server/evidence/evidence-export/format.ts); nothing is stored under it.
// The same for the format tags of the work conclusion and consultation minutes exports, which the refreshed contract
// extract (migration-contract-types.generated.ts) now carries as response types, and for the manifest of the record ZIP
// and the signed file list that the public check reads (R-25, packages/app/src/host/public/verify/record-check.ts).
// The replay author page format is a wire tag in the generated type and the response check, never a storage key.
const NOT_STORAGE_DOTTED = ["ductura.replay-authors.v1", "ductura.evidence-export.v1", "ductura.work-conclusion.v1", "ductura.consultation-minutes.v1", "ductura.portable-record.v1", "ductura.portable-record.v2", "ductura.portable-record-list.v1"];

// SVG filter identifiers and DOM event names, never used as storage keys.
const NOT_STORAGE = [
  "ductura-art-", "ductura:appearance-lock", "ductura:explain", "ductura:guide-hints",
  "ductura:list-shortcuts", "ductura:personal-media", "ductura:smart-actions",
  "ductura:smart-sequence", "ductura:visual-change", "ductura:widgets",
  "ductura:appearance", "ductura:settings-center", "ductura:display", "ductura:editor-addons", "ductura:editor-layout", "ductura:gutter", "ductura:page-estimate", "ductura:paged", "ductura:panels-changed"];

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

describe("every ductura storage key is placed (SIG-ODJAVA-WEB)", () => {
  it("is a note, a display setting or removed at sign-out", () => {
    const placed = (literal: string) =>
      isPersonalNote(literal) || isKept(literal) ||
      REMOVED_AT_SIGN_OUT.some((entry) => literal === entry || ((entry.endsWith(".") || entry.endsWith(":")) && literal.startsWith(entry)));
    const dirs = [join(ROOT, "src"), ...readdirSync(join(ROOT, "packages")).map((p) => join(ROOT, "packages", p, "src"))];
    const unplaced = new Set<string>();
    let seen = 0;
    let seenOther = 0;
    for (const dir of dirs) {
      try { statSync(dir); } catch { continue; }
      for (const file of sources(dir)) {
        const text = readFileSync(file, "utf8");
        for (const match of text.matchAll(/["'`](ductura\.[A-Za-z0-9._:-]*)/g)) {
          seen++;
          // Only the format check of prigovori.json in the evidence ZIP. A storage use must still fail.
          if (match[1] === "ductura.event-disputes.v1" &&
            file === join(ROOT, "packages/app/src/host/student/evidence/export-check.ts") &&
            text.slice(0, match.index).endsWith("value.format !== ")) continue;
          if (match[1] === "ductura.replay-authors.v1") {
            const prefix = text.slice(0, match.index);
            const tag = file === join(ROOT, "src/client/migration-contract-types.generated.ts")
              ? prefix.endsWith('"replayFormat": ')
              : file === join(ROOT, "src/client/replay-authors.ts") && prefix.endsWith('replayFormat !== ');
            if (!tag) unplaced.add(match[1]);
          }
          if (!NOT_STORAGE_DOTTED.includes(match[1]!) && !placed(match[1]!)) unplaced.add(match[1]!);
        }
        // The `ductura:` and `ductura-` forms are also event and class names: only files that read
        // or write the storage are checked, and their event names are listed apart.
        if (!/\.(getItem|setItem|removeItem)\(/.test(text)) continue;
        for (const match of text.matchAll(/["'`](ductura[:-][A-Za-z0-9._:-]*)/g)) {
          seenOther++;
          // Match only the event sites. Storage calls using these names must still fail.
          if (match[1] === "ductura:appearance-close" || match[1] === "ductura:settings-leave") {
            const prefix = text.slice(0, match.index);
            if (/(?:new Event|window\.(?:add|remove)EventListener)\($/.test(prefix)) continue;
            if (match[1] === "ductura:appearance-close" && prefix.endsWith("const CLOSE = ") &&
                file === join(ROOT, "packages/app/src/host/settings/display/Appearance.tsx")) continue;
          }
          if (!NOT_STORAGE.includes(match[1]!) && !placed(match[1]!)) unplaced.add(match[1]!);
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(seenOther).toBeGreaterThan(5);
    expect([...unplaced].sort()).toEqual([]);
    // An exception names no storage key at all.
    for (const literal of NOT_STORAGE_DOTTED) expect(placed(literal)).toBe(false);
    for (const note of PERSONAL_NOTES) expect(KEPT_AFTER_SIGN_OUT).not.toContain(note);
  });
});
