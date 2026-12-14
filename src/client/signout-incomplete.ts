/**
 * QA-ODJAVA: a mark the sign-out fallback leaves for the public home. The fallback runs only when the browser
 * refused or could not finish leaving for the sign-in provider's logout, so the session here has ended but the provider's may
 * not have. The public home reads the mark once, shows why, and removes it. Tab-scoped (sessionStorage), no
 * personal data. Without storage (no browser, or storage refused) nothing is marked and nothing is shown.
 */
export const SIGN_OUT_INCOMPLETE_KEY = "ductura:sign-out-incomplete";

type MarkStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function storageOf(storage: MarkStorage | undefined): MarkStorage | undefined {
  if (storage !== undefined) return storage;
  try {
    return globalThis.sessionStorage;
  } catch {
    return undefined;
  }
}

export function markSignOutIncomplete(storage?: MarkStorage): void {
  try {
    storageOf(storage)?.setItem(SIGN_OUT_INCOMPLETE_KEY, "1");
  } catch {
    // Storage refused: the page still leaves, only without the notice.
  }
}

/** True once after markSignOutIncomplete in this tab; the mark is removed as it is read. */
export function takeSignOutIncomplete(storage?: MarkStorage): boolean {
  try {
    const s = storageOf(storage);
    if (s?.getItem(SIGN_OUT_INCOMPLETE_KEY) !== "1") return false;
    s.removeItem(SIGN_OUT_INCOMPLETE_KEY);
    return true;
  } catch {
    return false;
  }
}
