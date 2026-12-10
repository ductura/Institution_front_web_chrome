// NF-S-OFFLINE-WEB-1: the service worker of the institution front under /aplikacija. It keeps only the static
// shell of the app and the editor (the build's hashed JS, CSS and fonts, the dictionaries and the offline screen),
// so that once the app has been opened it opens again without a network: on the offline screen, which says that
// text written on this device stays on it (the editor's journal, D-118). It never keeps a page, an answer of the
// institution server or anything else of a person: every request it does not name below goes to the network as
// if there were no worker, and a page is passed on from the network and never stored. A confirmed sign-out deletes
// its cache (src/client/shell-cache.ts, from forgetOnDevice); the next page opened online puts the static shell
// back. Everything here is the same for every person.
"use strict";

/** The app's base path (packages/app/src/bases.ts): the worker answers only under it. */
const BASE = "/aplikacija";
/** Every cache of this worker starts so; src/client/shell-cache.ts deletes exactly these at sign-out. */
const CACHE_PREFIX = "ductura-ljuska-";
/** Raise the version when the shell list changes: activation deletes every older cache of the prefix. */
const SHELL_CACHE = CACHE_PREFIX + "v1";
/** The static screen shown for a page that cannot be loaded without a network. */
const OFFLINE_PAGE = BASE + "/offline.html";
/** Static files of public/ kept at install: the same bytes for everyone, no query, no page of the app. */
const PRECACHE = Object.freeze([
  OFFLINE_PAGE,
  BASE + "/offline.css",
  BASE + "/manifest.webmanifest",
  BASE + "/favicon.svg",
  BASE + "/dictionaries/hr/hr.aff",
  BASE + "/dictionaries/hr/hr.dic",
]);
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

/**
 * What the worker does with a request: "page" (a navigation in the app: network, the offline screen when there is
 * none), "shell" (a file of PRECACHE: network, the kept copy when there is none), "build" (a build file: the kept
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

/** Drops the oldest build files past MAX_BUILD_FILES; the shell's own files stay. */
async function trim(cache) {
  const builds = (await cache.keys()).filter((request) => new URL(request.url).pathname.startsWith(BUILD_FILES));
  const extra = builds.length - MAX_BUILD_FILES;
  for (let i = 0; i < extra; i += 1) await cache.delete(builds[i]);
}

/** Puts the static shell (back) in the cache, e.g. after a sign-out deleted it. */
async function keepShell() {
  const cache = await caches.open(SHELL_CACHE);
  if (await cache.match(OFFLINE_PAGE)) return;
  await cache.addAll(PRECACHE);
}

/** A page of the app: always from the network and never stored; without a network, the offline screen. */
async function page(event) {
  try {
    const response = await fetch(event.request);
    event.waitUntil(keepShell().catch(() => undefined));
    return response;
  } catch (error) {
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
