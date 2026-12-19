// @vitest-environment node
// NF-S-OFFLINE-WEB-1: the page's side of the shell service worker: registration on a secure origin only, and the
// sign-out's deletion of the worker's caches, never another cache of the origin. Invented data only.
import { describe, expect, it, vi } from "vitest";

import { forgetOnDevice } from "./logout-request";
import {
  clearShellCache, registerShellWorker, SHELL_CACHE_PREFIX, SHELL_WORKER_SCOPE, SHELL_WORKER_URL, type ShellCacheStore,
} from "./shell-cache";

function store(names: string[], failing: string[] = []): ShellCacheStore & { names: string[] } {
  const kept = { names: [...names] };
  return Object.assign(kept, {
    keys: async () => [...kept.names],
    delete: async (name: string) => {
      if (failing.includes(name)) throw new Error("blocked");
      const had = kept.names.includes(name);
      kept.names = kept.names.filter((n) => n !== name);
      return had;
    },
  });
}

describe("registerShellWorker", () => {
  it("registers the worker script with its scope, always revalidated, on a secure origin", () => {
    const register = vi.fn(async () => undefined);
    expect(registerShellWorker({ register }, true)).toBe(true);
    expect(register).toHaveBeenCalledWith(SHELL_WORKER_URL, { scope: SHELL_WORKER_SCOPE, updateViaCache: "none" });
  });

  it("does nothing without a secure origin or without service workers", () => {
    const register = vi.fn(async () => undefined);
    expect(registerShellWorker({ register }, false)).toBe(false);
    expect(registerShellWorker(undefined, true)).toBe(false);
    expect(register).not.toHaveBeenCalled();
  });

  it("swallows a refused or throwing registration: the app then works online as before", async () => {
    expect(registerShellWorker({ register: () => Promise.reject(new Error("refused")) }, true)).toBe(true);
    expect(registerShellWorker({ register: () => { throw new Error("security"); } }, true)).toBe(false);
    await Promise.resolve();
  });
});

describe("clearShellCache", () => {
  it("deletes every cache of the worker and no other cache of the origin", async () => {
    const caches = store([`${SHELL_CACHE_PREFIX}v1`, `${SHELL_CACHE_PREFIX}v0`, "preloader-kopija", "ductura-drugo"]);
    expect(await clearShellCache(caches)).toBe(2);
    expect(caches.names).toEqual(["preloader-kopija", "ductura-drugo"]);
  });

  it("never throws: no Cache Storage, a failing list or a failing delete still lets the sign-out finish", async () => {
    expect(await clearShellCache(undefined)).toBe(0);
    expect(await clearShellCache({ keys: () => Promise.reject(new Error("x")), delete: async () => true })).toBe(0);
    const caches = store([`${SHELL_CACHE_PREFIX}v1`, `${SHELL_CACHE_PREFIX}v2`], [`${SHELL_CACHE_PREFIX}v1`]);
    expect(await clearShellCache(caches)).toBe(1);
    expect(caches.names).toEqual([`${SHELL_CACHE_PREFIX}v1`]);
  });

  it("runs with every confirmed sign-out (forgetOnDevice), before the rest of what the browser keeps", async () => {
    const caches = store([`${SHELL_CACHE_PREFIX}v1`, "preloader-kopija"]);
    vi.stubGlobal("caches", caches);
    try {
      forgetOnDevice();
      await vi.waitFor(() => expect(caches.names).toEqual(["preloader-kopija"]));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
