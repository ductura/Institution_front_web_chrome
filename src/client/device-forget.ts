/**
 * SIG-ODJAVA-WEB: what this browser keeps for a person leaves with them. After every confirmed
 * sign-out (shell, editor, app, one session or all), every `ductura` key of this browser's
 * localStorage and sessionStorage is removed, except the display settings below, the copies of
 * unsaved text kept at the sign-out itself (they have their own time limit, see
 * packages/app/src/host/editor/save-status/recovery.ts) and the person's own notes, which exist
 * only on this device: those are put aside under the person's opaque journal scope and come back
 * only when the same person signs in again here. The editor's journal (IndexedDB) is not touched
 * here: work the server has not confirmed stays for the person's next sign-in (D-118).
 */

/** The prefix of the editor's exit copies (recovery.ts); a test there holds the two together. */
export const EXIT_COPY_KEY_PREFIX = "ductura:editor-exit:";

/**
 * What a teacher or a student typed and did not send, kept when the session of an open page ends, for seven days and under the
 * person's scope (packages/app/src/host/shared/unsent/unsent-text.ts).
 */
export const TEACHER_COPY_KEY_PREFIX = "ductura:teacher-exit:";

/** Who the open notes of this browser belong to: the person's opaque journal scope (64 hex), never an id. */
export const DEVICE_OWNER_KEY = "ductura.device-owner";

/**
 * The copy of the person's server settings (./personal-settings). Not kept at sign-out, and dropped
 * when another person signs in on a browser closed without signing out (claimDevice).
 */
export const PERSONAL_CACHE_KEY = "ductura.personal-settings.v1";

/** Notes put aside at sign-out: `ductura.kept:<scope>:<original key>`. */
export const KEPT_NOTES_PREFIX = "ductura.kept:";

/**
 * Keys and prefixes (ending in "." or ":") of what a person wrote that exists only on this device:
 * writing help, chapter notes, hole notes, the personal dictionary, the assistant conversations,
 * the left panel (put-aside text and threads), the glossary and abbreviations, the source plan and
 * kept sources and the writing-session log. They are kept for the same person and never shown to
 * another.
 */
export const PERSONAL_NOTES: readonly string[] = [
  "ductura.writing-help.",
  "ductura.draft-notes.",
  // Whether the chapter notes above were already moved from their older place: travels with them.
  "ductura.draft-notes-migrated.",
  "ductura.editor.hole-notes:",
  "ductura.pravopis.v1",
  "ductura.pravopis.rad.v1.",
  "ductura.asistent.razgovori.",
  "ductura.editor.left.",
  "ductura.editor.glossary:",
  "ductura.editor.abbreviations:",
  "ductura.editor.source-plan:",
  "ductura.editor.source-keep:",
  "ductura.editor.source-held:",
  // ED-NOV-14: the links between source notes the student made (packages/app/src/host/editor/source-notebook/links.ts).
  "ductura.editor.note-links:",
  // ED-POB-169: the mentor's comments from an imported Word file (packages/app/src/host/editor/comments/word-comments-store.ts).
  "ductura.word-comments.",
  "ductura.writing-session-log:",
  // FUN-MOJ-PLAN: the student's own steps per task (packages/app/src/host/student/home/plan.ts, PLAN_KEY_PREFIX).
  "ductura.plan.v1:",
  // STE-ZAD-2: the tasks shown and the own order of Moji zadaci (packages/app/src/host/student/home/desk-extras.ts).
  "ductura.tasks.v1:",
  // STE-STA-2: the setups of saved analyses, never their data (packages/app/src/host/student/statistical-analysis/saved-analyses.ts).
  "ductura.analyses.v1:",
  // IDE-F3-WEB-RUBRIKA-SAMOPROVJERA: the student's own rubric self-check marks per work
  // (packages/app/src/host/student/rubric/self-check.ts, selfCheckKey).
  "ductura.rubric-self.v1:",
  // OC-34: the passages the student linked to criteria in the self-check.
  "ductura.rubric-link.v1:",
  // STE-LEK-1: the last choices in Lekta's tools (packages/app/src/host/lekta/tool/remember.ts).
  "ductura.lekta-tools.v1",
  // POST-WEB-OSOBNO-PORT: the copy of the person's server settings (PERSONAL_CACHE_KEY above).
  "ductura.personal-settings.v1",
  // STE-NAS-1: the last place in each work and the counts when the student left (host/student/work/resume/store.ts).
  "ductura.resume.",
  // ED-POB-10: the block and offset of the last edit in each work, no text (packages/app/src/host/editor/writing-view/last-edit.ts).
  "ductura.editor.edit-place.",
  // STE-RAD-1, STE-KOL-2: own tags of works, star and colour of courses (packages/app/src/host/student/courses/study-marks.ts).
  "ductura.study-marks.v1",
];

/**
 * Keys and prefixes (ending in "." or ":") that stay: how the app looks, never what a person wrote.
 * PERSONAL_CACHE_KEY is not here on purpose: it is the person's, and the server sends it again.
 */
export const KEPT_AFTER_SIGN_OUT: readonly string[] = [
  "ductura.theme",
  "ductura.display.v1",
  "ductura.teacher.typography.v1",
  "ductura.appearance.v1",
  "ductura.group.",
  "ductura.table.columns.v1.",
  "ductura.interface-locale",
  "ductura.reading.v1",
  "ductura.reading.rate.v1",
  "ductura.toolbar.prefs.v1",
  "ductura.editor.ring-tools.v1",
  "ductura.toolbar.zoom.v1",
  "ductura.editor.layout",
  "ductura.editor.panel-layouts",
  "ductura.editor.sides.v1",
  // ED-POB-68: how large the page is drawn.
  "ductura.editor.page-zoom",
  "ductura.editor.lastTextColor",
  "ductura.editor.cleanText",
  "ductura.editor.typingTypography",
  // ED-OGL-7: the panel layouts, the read-aloud voice and the typewriter switch (how the editor looks and reads, no text).
  "ductura.editor.panels.v1",
  "ductura.editor.read-voice.v1",
  "ductura.editor.typewriter.v1",
  "ductura.editor.simple-view.v1",
  // EF-219, EF-237: where a first-visit guide was left and how much of it was asked for, each key under the person's
  // opaque scope and read only for them (src/lib/intro-memory.ts). A step title and a switch, nothing written.
  "ductura.intro.v1:",
  // ED-POB-09: when this browser was last asked to keep its storage for good (src/components/editor/durable-storage.ts).
  "ductura.editor.storage-asked.v1",
  // One switch each for all works, never per work (add-ons per work, `ductura:editor:addons:`, go).
  "ductura:editor:gutter",
  "ductura:editor:page-estimate",
  "ductura:editor:paged",
  "ductura:editor-help",
  "ductura.home.v1",
  "ductura-traka",
  // REP-5: the replay window's frame and text size (no work data).
  "ductura.replay.display",
  // The last signed checkpoint of the public evidence log this browser accepted (no personal data).
  "ductura.evidence-log.kept.v1",
  // QA-ODJAVA: a tab mark set after the sign-out, read once by the public home (./signout-incomplete); no personal data.
  "ductura:sign-out-incomplete",
  EXIT_COPY_KEY_PREFIX,
  TEACHER_COPY_KEY_PREFIX,
  // Notes put aside per person (see PERSONAL_NOTES); the owner mark itself goes at sign-out.
  KEPT_NOTES_PREFIX,
];

type ListStore = Pick<Storage, "key" | "length" | "removeItem">;
type NoteStore = ListStore & Pick<Storage, "getItem" | "setItem">;

const SCOPE = /^[0-9a-f]{64}$/;

function matches(list: readonly string[], key: string): boolean {
  return list.some((entry) => key === entry || ((entry.endsWith(".") || entry.endsWith(":")) && key.startsWith(entry)));
}

/** Whether `key` stays at sign-out as it is. */
export function isKept(key: string): boolean {
  return matches(KEPT_AFTER_SIGN_OUT, key);
}

/** Whether `key` holds a person's own device-only note. */
export function isPersonalNote(key: string): boolean {
  return matches(PERSONAL_NOTES, key);
}

function keysOf(store: ListStore, pick: (key: string) => boolean): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key !== null && pick(key)) keys.push(key);
  }
  return keys;
}

/** Removes every `ductura` key of `store` but the kept ones; storage that refuses is left as it is. */
export function forgetStore(store: ListStore | null, keep: (key: string) => boolean = isKept): void {
  if (store === null) return;
  try {
    for (const key of keysOf(store, (k) => k.startsWith("ductura") && !keep(k))) {
      try {
        store.removeItem(key);
      } catch {
        // The next key may still go.
      }
    }
  } catch {
    // Nothing more to do.
  }
}

/**
 * Whose notes this device holds now; null without a mark. A part of a page that writes later than it opened asks again
 * before it writes, and writes only while the answer is the one from its opening.
 */
export function deviceOwner(store: Pick<Storage, "getItem"> | null = localStore()): string | null {
  try {
    return store?.getItem(DEVICE_OWNER_KEY) ?? null;
  } catch {
    return null;
  }
}

/** The owner mark of `store`, or null when there is none or it is not an opaque scope. */
function ownerOf(store: NoteStore): string | null {
  const owner = store.getItem(DEVICE_OWNER_KEY);
  return owner !== null && SCOPE.test(owner) ? owner : null;
}

/**
 * Moves one value from `from` to `to`. The original goes first, so a full storage has room for the
 * copy; if the copy is still refused, the original is written back under its own key at once.
 * True when the value is under `to` (or there was nothing to move).
 */
function move(store: NoteStore, from: string, to: string): boolean {
  let value: string | null;
  try {
    value = store.getItem(from);
    if (value === null) return true;
    store.removeItem(from);
  } catch {
    return false;
  }
  try {
    store.setItem(to, value);
    return true;
  } catch {
    try {
      store.setItem(from, value);
    } catch {
      // The room was freed a moment ago; nothing more can be done here.
    }
    return false;
  }
}

/** Moves the open notes of `store` aside under `owner`; true when none is left open. */
function putNotesAside(store: NoteStore, owner: string): boolean {
  let aside = true;
  for (const key of keysOf(store, isPersonalNote)) {
    if (!move(store, key, `${KEPT_NOTES_PREFIX}${owner}:${key}`)) aside = false;
  }
  return aside;
}

function localStore(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function tabStore(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

/**
 * When the client learns who is signed in (the journal scope of the session route). Open notes of
 * another person (a browser closed without signing out, or a sign-out that could not put them
 * aside) are put aside under that person first; open notes without an owner (kept before owners
 * were marked) are left where they are and belong to this person from now on. Then this person's
 * notes come back and the browser is marked as theirs.
 *
 * False when another person's notes are still open (the storage refused to put them aside): the
 * browser stays marked as theirs and the caller must not open anything that would show them. A
 * scope that is not 64 lower-case hex, or no storage at all, changes nothing and is true.
 */
export function claimDevice(scope: string, local: NoteStore | null = localStore()): boolean {
  if (local === null || !SCOPE.test(scope)) return true;
  let owner: string | null;
  try {
    owner = ownerOf(local);
  } catch {
    // Storage that cannot even be read shows nothing.
    return true;
  }
  if (owner !== scope) {
    // Another person's (or nobody's known) copy of server settings is never anyone's first frame.
    try {
      local.removeItem(PERSONAL_CACHE_KEY);
    } catch {
      // The server's answer replaces it at once anyway.
    }
  }
  try {
    if (owner !== null && owner !== scope && !putNotesAside(local, owner)) return false;
    const prefix = `${KEPT_NOTES_PREFIX}${scope}:`;
    for (const keptKey of keysOf(local, (k) => k.startsWith(prefix))) {
      try {
        const key = keptKey.slice(prefix.length);
        if (!isPersonalNote(key)) continue;
        // A note written since (in this sign-in) is newer than the one put aside: it wins.
        if (local.getItem(key) === null) move(local, keptKey, key);
        else local.removeItem(keptKey);
      } catch {
        // This note stays aside for the next sign-in.
      }
    }
  } catch {
    // A note left aside comes back at a later sign-in.
  }
  try {
    local.setItem(DEVICE_OWNER_KEY, scope);
  } catch {
    // A storage that refuses the mark must not keep another person's: this person's notes would
    // later be put aside under that person. Removing the old mark makes room for the new one.
    try {
      local.removeItem(DEVICE_OWNER_KEY);
      local.setItem(DEVICE_OWNER_KEY, scope);
    } catch {
      // Nothing more to do.
    }
  }
  return true;
}

/**
 * After a confirmed sign-out: this browser's `ductura` keys of the person go (local and tab
 * storage); notes are put aside under the owner. A note that cannot be put aside (no owner, or a
 * storage that refuses) stays where it is, and so does the owner mark, so the next sign-in of
 * another person puts it aside or does not open.
 */
export function forgetPersonOnDevice(
  local: NoteStore | null = localStore(),
  tab: ListStore | null = tabStore(),
): void {
  let open = false;
  if (local !== null) {
    try {
      const owner = ownerOf(local);
      open = owner === null ? keysOf(local, isPersonalNote).length > 0 : !putNotesAside(local, owner);
    } catch {
      open = true;
    }
  }
  forgetStore(local, open ? (k) => isKept(k) || isPersonalNote(k) || k === DEVICE_OWNER_KEY : isKept);
  // The tab's storage holds nothing worth keeping after a sign-out: every key goes.
  forgetStore(tab, () => false);
}
