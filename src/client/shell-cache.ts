/**
 * NF-S-OFFLINE-WEB-1: the page's side of the shell service worker (packages/app/public/sw.js). The worker keeps
 * only the static shell of the app and the editor, the same for every person; registering it here lets the app open
 * without a network once it has been opened. A confirmed sign-out deletes its cache with the rest of what this
 * browser keeps for the person (forgetOnDevice in ./logout-request), so nothing it held outlives the session.
 */

/** The worker's script, served from packages/app/public under the basePath. */
export const SHELL_WORKER_URL = "/aplikacija/sw.js";
/** The bare base included: next.config.ts allows it with Service-Worker-Allowed on the script. */
export const SHELL_WORKER_SCOPE = "/aplikacija";
/** Every cache of the worker starts so (CACHE_PREFIX in sw.js; a unit test holds the two together). */
export const SHELL_CACHE_PREFIX = "ductura-ljuska-";

export type ShellRegistrar = {
  register(url: string, options: { scope: string; updateViaCache: "none" }): Promise<unknown>;
};

export type ShellCacheStore = {
  keys(): Promise<string[]>;
  delete(name: string): Promise<boolean>;
};

function browserRegistrar(): ShellRegistrar | undefined {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return undefined;
  return navigator.serviceWorker;
}

function browserSecure(): boolean {
  return typeof isSecureContext === "boolean" && isSecureContext;
}

function browserCaches(): ShellCacheStore | undefined {
  return typeof caches === "undefined" ? undefined : caches;
}

/**
 * Registers the worker once per page load, on a secure origin only; true when asked. A refused or failed
 * registration changes nothing: the app then works online as before. The worker script is always checked
 * against the server (updateViaCache "none"), so a new shell list reaches the browser with the next deploy.
 */
export function registerShellWorker(registrar = browserRegistrar(), secure = browserSecure()): boolean {
  if (!registrar || !secure) return false;
  try {
    void registrar.register(SHELL_WORKER_URL, { scope: SHELL_WORKER_SCOPE, updateViaCache: "none" }).catch(() => undefined);
  } catch {
    return false;
  }
  return true;
}

/**
 * Deletes every cache of the shell worker (and no other cache of the origin, which the institution server and
 * the preloader share); the number deleted. Never throws: the sign-out itself already happened.
 */
export async function clearShellCache(store = browserCaches()): Promise<number> {
  if (!store) return 0;
  try {
    const names = (await store.keys()).filter((name) => name.startsWith(SHELL_CACHE_PREFIX));
    const deleted = await Promise.all(names.map((name) => store.delete(name).catch(() => false)));
    return deleted.filter(Boolean).length;
  } catch {
    return 0;
  }
}

/** Only the shell registered by this app may receive the offline journal key. */
export function journalController(): ServiceWorker | null {
  try {
    const controller = navigator.serviceWorker?.controller;
    return controller?.scriptURL === new URL(SHELL_WORKER_URL, location.origin).href ? controller : null;
  } catch {
    return null;
  }
}
