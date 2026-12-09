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

/** Who the open notes of this browser belong to: the person's opaque journal scope (64 hex), never an id. */
export const DEVICE_OWNER_KEY = "ductura.device-owner";

/** Notes put aside at sign-out: `ductura.kept:<scope>:<original key>`. */
export const KEPT_NOTES_PREFIX = "ductura.kept:";

/**
 * Keys and prefixes (ending in "." or ":") of what a person wrote that exists only on this device:
 * writing help, chapter notes, hole notes, the personal dictionary and the assistant conversations.
 * They are kept for the same person and never shown to another.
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
];

/** Keys and prefixes (ending in "." or ":") that stay: how the app looks, never what a person wrote. */
export const KEPT_AFTER_SIGN_OUT: readonly string[] = [
  "ductura.theme",
  "ductura.interface-locale",
  "ductura.reading.v1",
  "ductura.reading.rate.v1",
  "ductura.toolbar.prefs.v1",
  "ductura.toolbar.zoom.v1",
  "ductura.editor.layout",
  "ductura.editor.panel-layouts",
  "ductura.editor.cleanText",
  "ductura.editor.typingTypography",
  // One switch each for all works, never per work (add-ons per work, `ductura:editor:addons:`, go).
  "ductura:editor:gutter",
  "ductura:editor:page-estimate",
  "ductura:editor:paged",
  "ductura:editor-help",
  "ductura.home.v1",
  "ductura-traka",
  // The last signed checkpoint of the public evidence log this browser accepted (no personal data).
  "ductura.evidence-log.kept.v1",
  EXIT_COPY_KEY_PREFIX,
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

/** The owner mark of `store`, or null when there is none or it is not an opaque scope. */
function ownerOf(store: NoteStore): string | null {
  const owner = store.getItem(DEVICE_OWNER_KEY);
  return owner !== null && SCOPE.test(owner) ? owner : null;
}

/**
 * Moves the open notes of `store` aside under `owner`; with no owner they go, since nobody can be
 * shown them safely. A note the storage refuses to copy stays open and is removed, never shown to
 * the next person.
 */
function putNotesAside(store: NoteStore, owner: string | null): void {
  for (const key of keysOf(store, isPersonalNote)) {
    try {
      const value = store.getItem(key);
      if (owner !== null && value !== null) store.setItem(`${KEPT_NOTES_PREFIX}${owner}:${key}`, value);
    } catch {
      // Full or refused: the note cannot be kept, but it must not stay open either.
    }
    try {
      store.removeItem(key);
    } catch {
      // Nothing more to do for this key.
    }
  }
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
 * When the client learns who is signed in (the journal scope of the session route): open notes of
 * another person (a browser closed without signing out) are put aside under that person; open notes
 * without an owner (kept before owners were marked) are removed; then this person's notes come back
 * and the browser is marked as theirs. A scope that is not 64 lower-case hex changes nothing.
 */
export function claimDevice(scope: string, local: NoteStore | null = localStore()): void {
  if (local === null || !SCOPE.test(scope)) return;
  try {
    const owner = ownerOf(local);
    if (owner !== scope) putNotesAside(local, owner);
    const prefix = `${KEPT_NOTES_PREFIX}${scope}:`;
    for (const keptKey of keysOf(local, (k) => k.startsWith(prefix))) {
      try {
        const key = keptKey.slice(prefix.length);
        const value = local.getItem(keptKey);
        // A note written since (in this sign-in) is newer than the one put aside: it wins.
        if (isPersonalNote(key) && value !== null && local.getItem(key) === null) local.setItem(key, value);
        local.removeItem(keptKey);
      } catch {
        // This note stays aside for the next sign-in.
      }
    }
    local.setItem(DEVICE_OWNER_KEY, scope);
  } catch {
    // Storage refused: nothing more to do.
  }
}

/** After a confirmed sign-out: this browser's `ductura` keys of the person go (local and tab storage); notes are put aside. */
export function forgetPersonOnDevice(
  local: NoteStore | null = localStore(),
  tab: ListStore | null = tabStore(),
): void {
  if (local !== null) {
    try {
      putNotesAside(local, ownerOf(local));
    } catch {
      // forgetStore below still removes the open notes.
    }
  }
  forgetStore(local);
  // The tab's storage holds nothing worth keeping after a sign-out: every key goes.
  forgetStore(tab, () => false);
}
