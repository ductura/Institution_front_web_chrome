/**
 * F4-PM2-R15 (D-118): keys of this tab's sessionStorage that hold a person's
 * work not yet on the server. They are removed at every confirmed sign-out,
 * in the one step all sign-outs share (`followLogoutNatively`), so a panel
 * that was closed at that moment leaves nothing for the next person here.
 */
export const DRAFT_PLAN_UNSAVED_KEY = "ductura.draft-plan-unsaved";

export const REVISION_NOTES_KEY = "ductura.revision-plan-notes";
const SIGNED_OUT_KEYS: readonly string[] = [DRAFT_PLAN_UNSAVED_KEY, REVISION_NOTES_KEY];

type TabStore = Pick<Storage, "removeItem">;

function tabStore(): TabStore | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** Removes this person's unsent work from the tab; storage that refuses is left as it is. */
export function forgetTabData(store: TabStore | null = tabStore()): void {
  for (const key of SIGNED_OUT_KEYS) {
    try {
      store?.removeItem(key);
    } catch {
      // Refused: nothing could have been kept there either.
    }
  }
}
