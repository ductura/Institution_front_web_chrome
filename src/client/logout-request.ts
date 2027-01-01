import { forgetJournalKey } from "../../packages/editor-core/src/journal/session-key";
/**
 * The sign-out request itself (F-5, D-118), shared by the editor and the
 * shell: one POST to the logout route. The shell ends the session on this
 * device only once the route confirmed it (F-285); without that answer it
 * changes nothing and the person can try again (DAN-99, #1444).
 */

import { cookieTransport, signOut, signOutAll, type ApiOptions } from "./api";
import { forgetPersonOnDevice } from "./device-forget";
import { forgetPins } from "./device-pins";
import { LOGOUT_TIMEOUT_MS } from "./logout-hold";
import { clearShellCache, journalController } from "./shell-cache";
import { forgetSourcePdfs } from "./source-pdf-store";
import {
  browserCookieJar, browserMarkStore, currentSession, endAfterLogout, SESSION_END_CHANNEL,
  type CookieJar, type MarkStore, type SessionMark,
} from "./session-marks";

// The native follow-up POST lives in ./api, the one module allowed to make a request (no-direct-api.test.ts).
export { followLogoutNatively } from "./api";

/**
 * POST to the logout route; true only for its redirect, which comes after
 * the route cleared the cookie (and closed the session, unless the database
 * refused). A lost request, an error
 * status and no answer within the time limit are false, and so is an answer
 * that comes after the limit: by then the page may have said it is
 * unconfirmed (F-285).
 */
export async function postLogout(fetchImpl?: ApiOptions["fetchImpl"], timeoutMs = LOGOUT_TIMEOUT_MS): Promise<boolean> {
  return postWithin(signOut, fetchImpl, timeoutMs);
}

/** The same for "sign out of all sessions" (auth.logout-all.post, OPE-30). */
export async function postLogoutAll(fetchImpl?: ApiOptions["fetchImpl"], timeoutMs = LOGOUT_TIMEOUT_MS): Promise<boolean> {
  return postWithin(signOutAll, fetchImpl, timeoutMs);
}

async function postWithin(
  send: (options: ApiOptions) => Promise<boolean>,
  fetchImpl: ApiOptions["fetchImpl"] | undefined,
  timeoutMs: number,
): Promise<boolean> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Aborting is best effort. A worker or transport that does not settle on
  // abort must still release the dialog at the same deadline.
  const expired = new Promise<false>((resolve) => {
    timer = setTimeout(() => { abort.abort(); resolve(false); }, timeoutMs);
  });
  try {
    const transport = cookieTransport("", fetchImpl);
    const request = send({
      fetchImpl: (url, init) => transport(url, { ...init, signal: abort.signal }),
    });
    const reached = await Promise.race([request, expired]);
    return !abort.signal.aborted && reached;
  } finally {
    clearTimeout(timer);
  }
}

export type SignOutDeps = {
  post: () => Promise<boolean>;
  store: MarkStore | null;
  jar: CookieJar | null;
  /** Tells the other tabs that `tag` ended. */
  announce: (tag: string) => void;
  /** Clears what this browser keeps for the person (the side bar's pins); called only once the route confirmed. */
  forget?: () => void;
};

/** Tells the other pages of this browser that `tag` ended. */
export function announceEnded(tag: string): void {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(SESSION_END_CHANNEL);
  channel.postMessage(tag);
  channel.close();
}

export function browserSignOutDeps(all = false): SignOutDeps {
  return { post: () => (all ? postLogoutAll() : postLogout()), store: browserMarkStore(), jar: browserCookieJar(), announce: announceEnded, forget: forgetOnDevice };
}

/**
 * The pins, then every other `ductura` key of the person this browser keeps (SIG-ODJAVA-WEB), and the shell
 * worker's cache (NF-S-OFFLINE-WEB-1) with the PDFs attached to sources (ED-POB-109), both deleted in the
 * background: they never hold the sign-out.
 */
export function forgetOnDevice(): void {
  // These first: they are async and cannot throw here, and a throw below must not keep the files or the cache.
  void forgetSourcePdfs();
  forgetJournalKey(undefined, journalController());
  void clearShellCache();
  forgetPins();
  forgetPersonOnDevice();
}

/** After a confirmed sign-out: clears what this browser keeps for the person; a failure here never undoes the sign-out. */
export function forgetAfterLogout(forget: () => void = forgetOnDevice): void {
  try {
    forget();
  } catch {
    // The sign-out itself already happened.
  }
}

/**
 * Sign-out from a page rendered under `session` (null: the session the
 * browser records at the click). The tag is taken before the POST, so a
 * session that becomes current meanwhile stays (#1444). Ended here only when
 * the route confirmed it, and then true; without that nothing changes and
 * the result is false (F-285). The shell's sign-outs come through here; the
 * editor's own sign-out calls `forgetAfterLogout` the same way, so the pins
 * and the rest of the person's keys leave with them on each of them.
 */
export async function signOutHere(session: SessionMark | null, deps: SignOutDeps): Promise<boolean> {
  const own = (session ?? currentSession(deps.store))?.tag ?? null;
  const reached = await deps.post().catch(() => false);
  if (!reached) return false;
  if (deps.forget) forgetAfterLogout(deps.forget);
  for (const tag of endAfterLogout(deps.store, own, deps.jar)) {
    try {
      deps.announce(tag);
    } catch {
      // The record above already ends it for every tab that checks.
    }
  }
  return reached;
}
