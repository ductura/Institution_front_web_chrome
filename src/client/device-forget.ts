/**
 * SIG-ODJAVA-WEB: what this browser keeps for a person leaves with them. After every confirmed
 * sign-out (shell, editor, app, one session or all), every `ductura` key of this browser's
 * localStorage and sessionStorage is removed, except the display settings below and the copies of
 * unsaved text kept at the sign-out itself (they have their own time limit, see
 * packages/app/src/host/editor/save-status/recovery.ts). The editor's journal (IndexedDB) is not
 * touched here: work the server has not confirmed stays for the person's next sign-in (D-118).
 */

/** The prefix of the editor's exit copies (recovery.ts); a test there holds the two together. */
export const EXIT_COPY_KEY_PREFIX = "ductura:editor-exit:";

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
];

type ListStore = Pick<Storage, "key" | "length" | "removeItem">;

function isKept(key: string): boolean {
  return KEPT_AFTER_SIGN_OUT.some((kept) => key === kept || ((kept.endsWith(".") || kept.endsWith(":")) && key.startsWith(kept)));
}

/** Removes every `ductura` key of `store` but the kept ones; storage that refuses is left as it is. */
export function forgetStore(store: ListStore | null, keep: (key: string) => boolean = isKept): void {
  if (store === null) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key !== null && key.startsWith("ductura") && !keep(key)) keys.push(key);
    }
    for (const key of keys) {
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

/** After a confirmed sign-out: this browser's `ductura` keys of the person go (local and tab storage). */
export function forgetPersonOnDevice(
  local: ListStore | null = localStore(),
  tab: ListStore | null = tabStore(),
): void {
  forgetStore(local);
  // The tab's storage holds nothing worth keeping after a sign-out: every key goes.
  forgetStore(tab, () => false);
}
