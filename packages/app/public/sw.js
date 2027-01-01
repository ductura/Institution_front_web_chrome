// NF-S-OFFLINE-WEB-1: the service worker of the institution front under /aplikacija. It keeps only the static
// shell of the app and the editor (the build's hashed JS, CSS and fonts, the dictionaries and the offline screen),
// so that once the app has been opened it opens again without a network. It never keeps a page a person opened, an
// answer of the institution server or anything else of a person: every request it does not name below goes to the
// network as if there were no worker, and a page is passed on from the network and never stored. A confirmed
// sign-out deletes its cache (src/client/shell-cache.ts, from forgetOnDevice); the next page opened online puts the
// static shell back. Everything here is the same for every person.
// NF-S-OFFLINE-WEB-1B (orchestrator 13. 12., Daniel: "ti odluči"): without a network a page of the app opens on the
// kept app shell, the HTML of the app's base fetched by the worker itself without credentials (so the server cannot
// know who asks and the HTML is the same for everyone), with the build files it loads. The host then runs in the
// browser as online and reads the session there, which fails without a network. With a network a page still comes
// from the network first. The offline screen stays for a page while no app shell is kept, and for what is not a page
// of the host (a frame, a file, the Word add-in).
"use strict";

/** The app's base path (packages/app/src/bases.ts): the worker answers only under it. */
const BASE = "/aplikacija";
/** Every cache of this worker starts so; src/client/shell-cache.ts deletes exactly these at sign-out. */
const CACHE_PREFIX = "ductura-ljuska-";
/** Raise the version when the shell list changes: activation deletes every older cache of the prefix. */
const SHELL_CACHE = CACHE_PREFIX + "v3";
/** The static screen shown for a page that cannot be loaded without a network. */
const OFFLINE_PAGE = BASE + "/offline.html";
/** Static files of public/ kept at install: the same bytes for everyone, no query, no page of the app. */
const PRECACHE = Object.freeze([
  OFFLINE_PAGE,
  BASE + "/offline.css",
  BASE + "/manifest.webmanifest",
  BASE + "/favicon.svg",
  BASE + "/ikona-192.png",
  BASE + "/ikona-512.png",
  BASE + "/dictionaries/hr/hr.aff",
  BASE + "/dictionaries/hr/hr.dic",
]);
/**
 * The app shell: the base page as the server renders it for nobody. The host's pages are all rendered in the browser
 * (app/(host)/layout.tsx), so this HTML holds no person's data; kept under its own address, never under a page's.
 */
const APP_SHELL = BASE;
/**
 * Paths under the base with a page that is not the host's: the Word add-in, the isolated student exercise, and the build's files. (The
 * app's route handlers have no page; a navigation there opens the host, which shows that no such page exists.)
 */
const NOT_HOST = Object.freeze([BASE + "/dodatak-word", BASE + "/ogledni-rad", BASE + "/_next"]);
/** Stored with the kept app shell: when it was fetched (ms). */
const KEPT_AT = "ductura-ljuska-spremljena";
/** A page opened online fetches the app shell again once the kept one is older than this, so a deploy reaches it. */
const SHELL_REFRESH_MS = 30 * 60 * 1000;
/** At most this many build files are read from the app shell; a longer list keeps no app shell. */
const MAX_SHELL_FILES = 200;
/** The build's own files: content-hashed names, so a kept copy is never stale. */
const BUILD_FILES = BASE + "/_next/static/";
/** A build file may carry only the deployment id Next adds for skew protection, nothing else. */
const BUILD_QUERY = /^(?:\?dpl=[A-Za-z0-9_-]{1,64})?$/;
/** Old builds' files leave first once more than this many are kept. */
const MAX_BUILD_FILES = 400;

/** Whether a path is the app's: the bare base or below it (not "/aplikacijaX"). */
function inApp(pathname) {
  return pathname === BASE || pathname.startsWith(BASE + "/");
}

/** Whether a path under the base is the address of the given one or below it. */
function under(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

/**
 * Whether a navigation may open on the app shell without a network: a top-level document (not a frame) of a page of
 * the host, i.e. not the Word add-in, not a build file and not a file (a last segment with a dot, e.g. offline.html).
 */
function hostPage(request) {
  if (request.destination !== "document") return false;
  const pathname = new URL(request.url).pathname;
  if (NOT_HOST.some((prefix) => under(pathname, prefix))) return false;
  return !pathname.slice(pathname.lastIndexOf("/") + 1).includes(".");
}

/**
 * What the worker does with a request: "page" (a navigation in the app: network, the app shell or the offline screen
 * when there is none), "shell" (a file of PRECACHE: network, the kept copy when there is none), "build" (a build file: the kept
 * copy, else the network) or "network" (not handled: the browser fetches it as without a worker).
 */
function route(request, origin) {
  if (request.method !== "GET") return "network";
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return "network";
  }
  if (url.origin !== origin || !inApp(url.pathname)) return "network";
  if (request.mode === "navigate") return "page";
  // A part of a file (media, a resumed download) is never kept or answered from a whole one.
  if (request.headers.has("range")) return "network";
  if (url.search === "" && PRECACHE.includes(url.pathname)) return "shell";
  if (url.pathname.startsWith(BUILD_FILES) && BUILD_QUERY.test(url.search)) return "build";
  return "network";
}

/** Only a whole, same-origin, unredirected 200 that the server allows to be stored is kept. */
function storable(response) {
  if (!response || response.status !== 200 || response.type !== "basic" || response.redirected) return false;
  const control = (response.headers.get("cache-control") || "").toLowerCase();
  return !/(?:^|[\s,])(?:no-store|private)(?:$|[\s,=])/.test(control);
}

/**
 * The build files an app shell loads: the same-origin src and href of its tags that are build files of this worker
 * (BUILD_FILES with at most the deployment id), each once, as absolute addresses; null when there are too many.
 */
function shellFiles(html, origin) {
  const files = [];
  for (const match of html.matchAll(/\s(?:src|href)="([^"]+)"/g)) {
    let url;
    try {
      url = new URL(match[1].replace(/&amp;/g, "&"), origin + BASE + "/");
    } catch {
      continue;
    }
    if (url.origin !== origin || !url.pathname.startsWith(BUILD_FILES) || !BUILD_QUERY.test(url.search)) continue;
    const address = url.origin + url.pathname + url.search;
    if (!files.includes(address)) files.push(address);
  }
  return files.length > MAX_SHELL_FILES ? null : files;
}

/** The build files the kept app shell loads (none when there is none): trimming never drops them. */
async function keptShellFiles(cache) {
  const shell = await cache.match(APP_SHELL);
  if (!shell) return [];
  return shellFiles(await shell.text(), self.location.origin) || [];
}

/** Drops the oldest build files past MAX_BUILD_FILES; the shell's own files and the app shell's files stay. */
async function trim(cache) {
  const builds = (await cache.keys()).filter((request) => new URL(request.url).pathname.startsWith(BUILD_FILES));
  let extra = builds.length - MAX_BUILD_FILES;
  if (extra <= 0) return;
  const needed = await keptShellFiles(cache);
  for (let i = 0; i < builds.length && extra > 0; i += 1) {
    if (needed.includes(builds[i].url)) continue;
    await cache.delete(builds[i]);
    extra -= 1;
  }
}

/** Whether the kept app shell is missing or old enough to be fetched again. */
function shellStale(kept) {
  if (!kept) return true;
  const at = Number(kept.headers.get(KEPT_AT));
  return !Number.isFinite(at) || Date.now() - at > SHELL_REFRESH_MS || Date.now() < at;
}

/**
 * Fetches the app shell and keeps it with every build file it loads; nothing is kept unless all of it could be. The
 * request carries no credentials (no cookie, no session): what comes back is what anyone gets. Only a same-origin,
 * unredirected 200 HTML answer is kept. Its cache-control is not asked: the server says no-store because the page is
 * rendered per request, not because it holds a person's data, which a request without credentials cannot get.
 */
async function keepAppShell(cache) {
  if (!shellStale(await cache.match(APP_SHELL))) return;
  const origin = self.location.origin;
  const response = await fetch(new Request(origin + APP_SHELL, {
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    headers: { accept: "text/html" },
  }));
  if (response.status !== 200 || response.type !== "basic" || response.redirected) return;
  if (!(response.headers.get("content-type") || "").toLowerCase().startsWith("text/html")) return;
  const html = await response.text();
  const files = shellFiles(html, origin);
  if (files === null) return;
  for (const file of files) {
    if (await cache.match(file)) continue;
    const answer = await fetch(new Request(file, { credentials: "omit" }));
    if (!storable(answer)) return;
    await cache.put(file, answer);
  }
  const headers = new Headers(response.headers);
  headers.set(KEPT_AT, String(Date.now()));
  await cache.put(APP_SHELL, new Response(html, { status: 200, statusText: response.statusText, headers }));
  await trim(cache);
}

/**
 * Puts the static shell (back) in the cache, e.g. after a sign-out deleted it, and fetches the app shell when it is
 * missing or old. The static files must all be kept; the app shell is best effort (the offline screen stays without).
 */
async function keepShell() {
  const cache = await caches.open(SHELL_CACHE);
  if (!(await cache.match(OFFLINE_PAGE))) await cache.addAll(PRECACHE);
  await keepAppShell(cache).catch(() => undefined);
}

/**
 * A page of the app: always from the network and never stored. Without a network, a page of the host opens on the
 * kept app shell; anything else, or while no app shell is kept, on the offline screen.
 */
async function page(event) {
  try {
    const response = await fetch(event.request);
    event.waitUntil(keepShell().catch(() => undefined));
    return response;
  } catch (error) {
    if (hostPage(event.request)) {
      const shell = await caches.match(APP_SHELL, { cacheName: SHELL_CACHE });
      if (shell) return sameBytes(shell);
    }
    const offline = await caches.match(OFFLINE_PAGE, { cacheName: SHELL_CACHE });
    if (offline) return offline;
    throw error;
  }
}

/** A file of the shell: fresh from the network when there is one (and kept), the kept copy when there is none. */
async function shellFile(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (storable(response)) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const kept = await cache.match(request);
    if (kept) return kept;
    throw error;
  }
}

/**
 * A kept copy as a new answer with the same body, status and headers. A kept response still carries the whole
 * address it was first fetched for, its fragment included, and a worker script takes its own address from the
 * answer: two workers started from one build file with different fragments would both run as the first one.
 */
function sameBytes(kept) {
  return new Response(kept.body, { status: kept.status, statusText: kept.statusText, headers: kept.headers });
}

/** A build file: hashed, so the kept copy is the file; else fetched and kept. */
async function buildFile(request) {
  const cache = await caches.open(SHELL_CACHE);
  const kept = await cache.match(request);
  if (kept) return sameBytes(kept);
  const response = await fetch(request);
  if (storable(response)) {
    await cache.put(request, response.clone());
    await trim(cache);
  }
  return response;
}

/** Deletes the caches of older versions of this worker; other caches of the origin are not its own. */
async function dropOldCaches() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== SHELL_CACHE).map((name) => caches.delete(name)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(keepShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(dropOldCaches().then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const kind = route(event.request, self.location.origin);
  if (kind === "page") event.respondWith(page(event));
  else if (kind === "shell") event.respondWith(shellFile(event.request));
  else if (kind === "build") event.respondWith(buildFile(event.request));
});

// A controlled page can close before the next offline navigation. Keep one
// non-exportable key in worker memory only. Termination locks the journal.
// No fetch handler, Cache Storage entry or IndexedDB record carries the key.
let journal = null;
self.addEventListener("message", (event) => {
  const { source, data } = event;
  if (source?.type !== "window" || event.origin !== self.location.origin ||
      !source.url.startsWith(self.location.origin + BASE + "/") || !data) return;
  if (data.type === "journal:forget") {
    if (!data.tag || journal?.tag === data.tag) journal = null;
  } else if (data.type === "journal:hold") {
    const { ticket, key, tag, scope } = data;
    if (typeof ticket === "string" && ticket.length === 36 && typeof tag === "string" && tag &&
        /^[a-f0-9]{64}$/.test(scope) && key instanceof CryptoKey && !key.extractable && key.algorithm.name === "AES-GCM") {
      journal = { ticket, key, tag, scope };
    }
  } else if (data.type === "journal:resume") {
    const allowed = journal && data.ticket === journal.ticket && data.scope === journal.scope && data.tag === journal.tag;
    event.ports[0]?.postMessage(allowed ? journal.key : null);
  }
});
