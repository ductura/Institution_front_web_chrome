// NF-S-OFFLINE-WEB-1: the shell service worker (public/sw.js) run as it ships, in a context of its own with an
// in-memory Cache Storage and a fake network. What it keeps is a closed list of static files and the build's hashed
// files; a page or an answer of the institution server is never kept. Invented data only.
// NF-S-OFFLINE-WEB-1B: the app shell (the base page fetched without credentials, with its build files) is kept and
// opens a page of the host without a network; nothing a person opened is kept, and a sign-out deletes it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

import { describe, expect, it } from "vitest";

import { messagesHr } from "../../../locales/hr.ts";
import { clearShellCache, SHELL_CACHE_PREFIX, SHELL_WORKER_SCOPE, SHELL_WORKER_URL } from "../../../src/client/shell-cache.ts";
import { BASE_PATH } from "./bases.ts";

const PUBLIC = join(import.meta.dirname, "../public");
const SOURCE = readFileSync(join(PUBLIC, "sw.js"), "utf8");
const ORIGIN = "https://ductura.example";
const at = (path: string) => `${ORIGIN}${path}`;

type Listener = (event: unknown) => void;
type Exports = {
  route(request: Request, origin: string): string;
  storable(response: Response): boolean;
  PRECACHE: readonly string[];
  SHELL_CACHE: string;
  CACHE_PREFIX: string;
  OFFLINE_PAGE: string;
  MAX_BUILD_FILES: number;
  APP_SHELL: string;
  NOT_HOST: readonly string[];
  SHELL_REFRESH_MS: number;
  MAX_SHELL_FILES: number;
  hostPage(request: Request): boolean;
  shellFiles(html: string, origin: string): string[] | null;
};

/** A response as the network gives it to a worker: same-origin ("basic"). */
function basic(body: string, init: ResponseInit = {}, extra: { redirected?: boolean; type?: ResponseType } = {}): Response {
  const response = new Response(body, { status: 200, ...init });
  Object.defineProperty(response, "type", { value: extra.type ?? "basic" });
  Object.defineProperty(response, "redirected", { value: extra.redirected ?? false });
  return response;
}

class MemoryCache {
  readonly entries = new Map<string, Response>();
  constructor(private readonly network: (request: Request) => Promise<Response>) {}
  private key(request: Request | string) { return typeof request === "string" ? new URL(request, ORIGIN).href : request.url; }
  async match(request: Request | string) { return this.entries.get(this.key(request))?.clone(); }
  async put(request: Request | string, response: Response) { this.entries.set(this.key(request), response); }
  async keys() { return [...this.entries.keys()].map((url) => new Request(url)); }
  async delete(request: Request | string) { return this.entries.delete(this.key(request)); }
  async addAll(urls: string[]) {
    for (const url of urls) {
      const response = await this.network(new Request(new URL(url, ORIGIN).href));
      if (!response.ok) throw new TypeError(`not ok: ${url}`);
      await this.put(url, response);
    }
  }
}

class MemoryStorage {
  readonly caches = new Map<string, MemoryCache>();
  constructor(private readonly network: (request: Request) => Promise<Response>) {}
  async open(name: string) {
    if (!this.caches.has(name)) this.caches.set(name, new MemoryCache(this.network));
    return this.caches.get(name)!;
  }
  async keys() { return [...this.caches.keys()]; }
  async delete(name: string) { return this.caches.delete(name); }
  async match(request: Request | string, options: { cacheName?: string } = {}) {
    const names = options.cacheName ? [options.cacheName] : [...this.caches.keys()];
    for (const name of names) {
      const hit = await this.caches.get(name)?.match(request);
      if (hit) return hit;
    }
    return undefined;
  }
  /** Every URL kept in any cache. */
  urls() { return [...this.caches.values()].flatMap((cache) => [...cache.entries.keys()]); }
}

function load(
  network: (request: Request) => Promise<Response> = async (request) => basic(`static ${request.url}`),
  clock = { now: Date.now() },
) {
  const listeners: Record<string, Listener> = {};
  const requested: string[] = [];
  const requests: Request[] = [];
  const fetchFake = async (request: Request) => {
    requested.push(request.url);
    requests.push(request);
    return network(request);
  };
  const storage = new MemoryStorage(fetchFake);
  const context = vm.createContext({
    self: {
      addEventListener: (type: string, listener: Listener) => { listeners[type] = listener; },
      location: { origin: ORIGIN },
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
    },
    caches: storage,
    fetch: fetchFake,
    URL,
    CryptoKey: globalThis.CryptoKey,
    Request,
    Response,
    Headers,
    Date: { now: () => clock.now },
  });
  const worker = vm.runInContext(
    `${SOURCE}\n;({ route, storable, PRECACHE, SHELL_CACHE, CACHE_PREFIX, OFFLINE_PAGE, MAX_BUILD_FILES, APP_SHELL, NOT_HOST,
      SHELL_REFRESH_MS, MAX_SHELL_FILES, hostPage, shellFiles })`,
    context,
  ) as Exports;
  return { worker, listeners, storage, requested, requests, clock };
}

const PERSON = "Demo Studentica";
const HTML = { "content-type": "text/html; charset=utf-8" };
const OFFLINE_HTML = "<h1>Nema veze s mrežom</h1>";
const SHELL_CSP = "script-src 'self' 'nonce-izmisljeni0000000000000==' 'strict-dynamic'";
const SHELL_FILES = ["/aplikacija/_next/static/chunks/ljuska.css", "/aplikacija/_next/static/chunks/ljuska.js"];

/** The base page as the server renders it for nobody: the host's tags and its build files, no person. */
function shellHtml(files: readonly string[] = SHELL_FILES): string {
  const tags = files.map((file) => (file.endsWith(".css") ? `<link rel="stylesheet" href="${file}"/>` : `<script src="${file}" async=""></script>`));
  return `<!DOCTYPE html><html lang="hr"><head>${tags.join("")}</head><body><a href="#sadrzaj">Preskoči</a></body></html>`;
}

/**
 * The server as the worker sees it, at its worst: a request with credentials gets the person's page or data; the base
 * without credentials is the app shell; static and build files are the same for all. Offline, every fetch fails.
 */
function site(network = { online: true }) {
  return async (request: Request): Promise<Response> => {
    if (!network.online) throw new TypeError("Failed to fetch");
    const { pathname } = new URL(request.url);
    if (pathname === "/aplikacija/offline.html") return basic(OFFLINE_HTML, { headers: HTML });
    if (pathname.startsWith("/aplikacija/_next/static/")) return basic(`build ${pathname}`, { headers: { "cache-control": "public, max-age=31536000, immutable" } });
    if (PRECACHE_PATHS.includes(pathname)) return basic(`static ${pathname}`);
    if (pathname.includes("/api/")) return basic(JSON.stringify({ displayName: PERSON }), { headers: { "content-type": "application/json" } });
    if (pathname === "/aplikacija" && request.credentials === "omit") {
      return basic(shellHtml(), { headers: { ...HTML, "content-security-policy": SHELL_CSP, "cache-control": "private, no-cache, no-store, max-age=0, must-revalidate" } });
    }
    return basic(`<html>${pathname} ${PERSON}</html>`, { headers: HTML });
  };
}
const PRECACHE_PATHS = [
  "/aplikacija/offline.css",
  "/aplikacija/manifest.webmanifest",
  "/aplikacija/favicon.svg",
  "/aplikacija/ikona-192.png",
  "/aplikacija/ikona-512.png",
  "/aplikacija/dictionaries/hr/hr.aff",
  "/aplikacija/dictionaries/hr/hr.dic",
];

/** The kept paths (with their query) of every cache. */
function paths(storage: MemoryStorage): string[] {
  return storage.urls().map((url) => new URL(url).pathname + new URL(url).search);
}

/** Every kept body and header, as one text. */
async function keptText(storage: MemoryStorage): Promise<string> {
  const parts: string[] = [];
  for (const cache of storage.caches.values()) {
    for (const response of cache.entries.values()) {
      const copy = response.clone();
      parts.push([...copy.headers].map(([name, value]) => `${name}: ${value}`).join("\n"), await copy.text());
    }
  }
  return parts.join("\n");
}

async function lifecycle(listeners: Record<string, Listener>, type: "install" | "activate") {
  const waits: Promise<unknown>[] = [];
  listeners[type]!({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
  await Promise.all(waits);
}

/** Dispatches a fetch event; the answer the worker gave (or null: not handled) once all its work has settled. */
async function dispatch(listeners: Record<string, Listener>, request: Request): Promise<Response | null> {
  let answer: Promise<Response> | null = null;
  const waits: Promise<unknown>[] = [];
  listeners.fetch!({ request, respondWith: (p: Promise<Response>) => { answer = p; }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
  const response = answer === null ? null : await (answer as Promise<Response>);
  await Promise.all(waits);
  return response;
}

/**
 * A navigation: the Request constructor refuses mode "navigate" and a destination, so they are set as the browser
 * sets them; a top-level page by default, "iframe" for a frame.
 */
function navigate(path: string, destination: RequestDestination = "document"): Request {
  const request = new Request(at(path));
  Object.defineProperty(request, "mode", { value: "navigate" });
  Object.defineProperty(request, "destination", { value: destination });
  return request;
}

describe("the shell service worker", () => {
  it("keeps a closed list of static files of public/, none a page of the app and none with a query", () => {
    const { worker } = load();
    expect([...worker.PRECACHE]).toEqual([
      "/aplikacija/offline.html",
      "/aplikacija/offline.css",
      "/aplikacija/manifest.webmanifest",
      "/aplikacija/favicon.svg",
      "/aplikacija/ikona-192.png",
      "/aplikacija/ikona-512.png",
      "/aplikacija/dictionaries/hr/hr.aff",
      "/aplikacija/dictionaries/hr/hr.dic",
    ]);
    for (const path of worker.PRECACHE) {
      expect(path.startsWith(`${BASE_PATH}/`), path).toBe(true);
      expect(path).not.toMatch(/[?#]|\/api\//);
      expect(existsSync(join(PUBLIC, path.slice(BASE_PATH.length))), path).toBe(true);
    }
    expect(worker.PRECACHE.filter((path) => path.endsWith(".html"))).toEqual([worker.OFFLINE_PAGE]);
  });

  it("shares its cache prefix, script and scope with the page side (src/client/shell-cache.ts)", () => {
    const { worker } = load();
    expect(worker.CACHE_PREFIX).toBe(SHELL_CACHE_PREFIX);
    expect(worker.SHELL_CACHE.startsWith(SHELL_CACHE_PREFIX)).toBe(true);
    expect(SHELL_WORKER_URL).toBe(`${BASE_PATH}/sw.js`);
    expect(SHELL_WORKER_SCOPE).toBe(BASE_PATH);
  });

  it("routes only the app's pages, its shell files and its build files; everything else goes to the network", () => {
    const { worker } = load();
    const route = (request: Request) => worker.route(request, ORIGIN);
    expect(route(navigate("/aplikacija"))).toBe("page");
    expect(route(navigate("/aplikacija/student/radni-prostor/izmisljeni-1"))).toBe("page");
    expect(route(new Request(at("/aplikacija/dictionaries/hr/hr.dic")))).toBe("shell");
    expect(route(new Request(at("/aplikacija/_next/static/chunks/a1b2.js")))).toBe("build");
    expect(route(new Request(at("/aplikacija/_next/static/media/font.woff2?dpl=dpl_abc123")))).toBe("build");
    for (const request of [
      new Request(at("/api/v1/me")),
      new Request(at("/aplikacija/api/v1/me")),
      new Request(at("/api/v1/live/document")),
      navigate("/api/v1/auth/login"),
      navigate("/"),
      navigate("/aplikacijaX"),
      new Request(at("/aplikacija/student/radni-prostor/izmisljeni-1")),
      new Request(at("/aplikacija/offline.html?ime=demo")),
      new Request(at("/aplikacija/_next/static/chunks/a1b2.js?token=izmisljeni")),
      new Request(at("/aplikacija/_next/image?url=%2Fx.png&w=64")),
      new Request(at("/aplikacija/_next/static/chunks/a1b2.js"), { method: "POST", body: "x" }),
      new Request(at("/aplikacija/_next/static/chunks/a1b2.js"), { headers: { range: "bytes=0-9" } }),
      new Request("https://drugi.example/aplikacija/_next/static/chunks/a1b2.js"),
    ]) {
      expect(route(request), `${request.method} ${request.url}`).toBe("network");
    }
  });

  it("never answers or keeps an answer of the institution server", async () => {
    const { listeners, storage } = load(async () => basic(JSON.stringify({ name: "Demo Studentica" }), { headers: { "content-type": "application/json" } }));
    await lifecycle(listeners, "install");
    const before = storage.urls().sort();
    for (const path of ["/api/v1/me", "/aplikacija/api/v1/me", "/api/v1/student/works", "/api/v1/live/document?work=izmisljeni-1"]) {
      expect(await dispatch(listeners, new Request(at(path))), path).toBeNull();
    }
    expect(await dispatch(listeners, new Request(at("/api/v1/auth/logout"), { method: "POST" }))).toBeNull();
    expect(storage.urls().sort()).toEqual(before);
    expect(storage.urls().some((url) => new URL(url).pathname.includes("/api/"))).toBe(false);
  });

  it("passes a page on from the network and never keeps it", async () => {
    const { listeners, storage, worker } = load(site());
    await lifecycle(listeners, "install");
    const response = await dispatch(listeners, navigate("/aplikacija/student/radni-prostor/izmisljeni-1"));
    expect(await response!.text()).toContain(PERSON);
    expect(paths(storage).sort()).toEqual([...worker.PRECACHE, worker.APP_SHELL, ...SHELL_FILES].sort());
    expect(await keptText(storage)).not.toContain(PERSON);
  });

  it("shows the offline screen for a page once there is no network", async () => {
    let online = true;
    const { listeners } = load(async (request) => {
      if (!online) throw new TypeError("Failed to fetch");
      return basic(request.url.endsWith("/offline.html") ? "<h1>Nema veze s mrežom</h1>" : "static");
    });
    await lifecycle(listeners, "install");
    online = false;
    const response = await dispatch(listeners, navigate("/aplikacija/student/moji-zadaci"));
    expect(await response!.text()).toBe("<h1>Nema veze s mrežom</h1>");
    const dictionary = await dispatch(listeners, new Request(at("/aplikacija/dictionaries/hr/hr.dic")));
    expect(await dictionary!.text()).toBe("static");
  });

  it("puts the static shell back on the next page opened online after a sign-out deleted it", async () => {
    const { listeners, storage, worker } = load();
    await lifecycle(listeners, "install");
    await storage.delete(worker.SHELL_CACHE);
    await dispatch(listeners, navigate("/aplikacija"));
    expect(storage.urls().map((url) => new URL(url).pathname).sort()).toEqual([...worker.PRECACHE].sort());
  });

  it("answers a build file from its kept copy and keeps no more than its limit, oldest out first", async () => {
    const { listeners, storage, worker, requested } = load();
    await lifecycle(listeners, "install");
    const file = (i: number) => new Request(at(`/aplikacija/_next/static/chunks/c${i}.js`));
    await dispatch(listeners, file(0));
    const fetches = requested.length;
    expect(await (await dispatch(listeners, file(0)))!.text()).toContain("c0.js");
    expect(requested.length).toBe(fetches);
    for (let i = 1; i <= worker.MAX_BUILD_FILES; i += 1) await dispatch(listeners, file(i));
    const kept = storage.urls().map((url) => new URL(url).pathname);
    expect(kept.filter((path) => path.includes("/_next/static/"))).toHaveLength(worker.MAX_BUILD_FILES);
    expect(kept).not.toContain("/aplikacija/_next/static/chunks/c0.js");
    for (const path of worker.PRECACHE) expect(kept).toContain(path);
  });

  // ZEL-WEB-SISTEM-SPREMANJE: the build starts two workers from one script address with different fragments, and a
  // worker takes its own address from the answer. A kept answer still carries the address it was first fetched for.
  it("answers a kept build file as a new answer with the same bytes, not under the address it was first fetched for", async () => {
    /** A network answer that carries the address it was fetched for, also in its copies, as a browser's does. */
    const addressed = (response: Response, url: string): Response => {
      const clone = response.clone.bind(response);
      Object.defineProperty(response, "url", { value: url });
      Object.defineProperty(response, "clone", { value: () => addressed(clone(), url) });
      return response;
    };
    const headers = { "content-type": "text/javascript", "content-security-policy": "default-src 'none'", "cache-control": "public, immutable" };
    const { listeners, requested } = load(async (request) => addressed(basic("radnik", { headers, statusText: "OK" }), request.url));
    await lifecycle(listeners, "install");
    const address = at("/aplikacija/_next/static/chunks/radnik.js#prvi");
    expect((await dispatch(listeners, new Request(address)))!.url).toBe(address);
    const fetches = requested.length;
    const kept = await dispatch(listeners, new Request(address));
    expect(requested.length).toBe(fetches);
    expect(kept!.url).toBe("");
    expect(kept!.status).toBe(200);
    expect(kept!.statusText).toBe("OK");
    for (const [name, value] of Object.entries(headers)) expect(kept!.headers.get(name), name).toBe(value);
    expect(await kept!.text()).toBe("radnik");
  });

  it("keeps only a whole same-origin 200 that may be stored", () => {
    const { worker } = load();
    expect(worker.storable(basic("x", { headers: { "cache-control": "public, max-age=31536000, immutable" } }))).toBe(true);
    expect(worker.storable(basic("x", { status: 206 }))).toBe(false);
    expect(worker.storable(basic("x", { status: 404 }))).toBe(false);
    expect(worker.storable(basic("x", {}, { type: "opaque" }))).toBe(false);
    expect(worker.storable(basic("x", {}, { type: "cors" }))).toBe(false);
    expect(worker.storable(basic("x", {}, { redirected: true }))).toBe(false);
    expect(worker.storable(basic("x", { headers: { "cache-control": "no-store" } }))).toBe(false);
    expect(worker.storable(basic("x", { headers: { "cache-control": "max-age=0, private" } }))).toBe(false);
  });

  it("keeps the app shell at install, fetched without credentials, with every build file it loads", async () => {
    const { listeners, storage, worker, requests } = load(site());
    await lifecycle(listeners, "install");
    const asked = requests.filter((request) => new URL(request.url).pathname === worker.APP_SHELL);
    expect(asked).toHaveLength(1);
    expect(asked[0]!.credentials).toBe("omit");
    expect(asked[0]!.redirect).toBe("error");
    for (const file of SHELL_FILES) expect(requests.find((request) => request.url === at(file))!.credentials, file).toBe("omit");
    expect(paths(storage).sort()).toEqual([...worker.PRECACHE, worker.APP_SHELL, ...SHELL_FILES].sort());
  });

  it("opens a page of the host on the kept app shell without a network, with its headers, and its files from the cache", async () => {
    const network = { online: true };
    const { listeners, requested } = load(site(network));
    await lifecycle(listeners, "install");
    network.online = false;
    for (const path of ["/aplikacija/student/moji-zadaci", "/aplikacija/student/radni-prostor/izmisljeni-rad-1", "/aplikacija", "/aplikacija/nastavnik/zadatak/novi"]) {
      const response = await dispatch(listeners, navigate(path));
      expect(response!.status, path).toBe(200);
      expect(response!.url, path).toBe("");
      expect(response!.headers.get("content-security-policy"), path).toBe(SHELL_CSP);
      expect(await response!.text(), path).toBe(shellHtml());
    }
    const before = requested.length;
    for (const file of SHELL_FILES) expect(await (await dispatch(listeners, new Request(at(file))))!.text(), file).toBe(`build ${file}`);
    expect(requested.length).toBe(before);
  });

  it("keeps the offline screen for what is not a page of the host, and for a page while no app shell is kept", async () => {
    const network = { online: true };
    const { listeners, storage, worker } = load(site(network));
    await lifecycle(listeners, "install");
    network.online = false;
    for (const request of [
      navigate("/aplikacija/code-run/frame.html", "iframe"),
      navigate("/aplikacija/student/moji-zadaci", "iframe"),
      navigate("/aplikacija/offline.html"),
      navigate("/aplikacija/o-aplikaciji/studentTasks.png"),
      navigate("/aplikacija/dodatak-word"),
      navigate("/aplikacija/dodatak-word/okno"),
      navigate("/aplikacija/_next/static/chunks/a1b2.js"),
    ]) {
      expect(await (await dispatch(listeners, request))!.text(), request.url).toBe(OFFLINE_HTML);
    }
    await (await storage.open(worker.SHELL_CACHE)).delete(worker.APP_SHELL);
    expect(await (await dispatch(listeners, navigate("/aplikacija/student/moji-zadaci")))!.text()).toBe(OFFLINE_HTML);
  });

  it("keeps no app shell that is not a whole same-origin HTML 200 with all its files", async () => {
    const base = (answer: () => Response) => (request: Request) => (new URL(request.url).pathname === "/aplikacija" ? answer() : undefined);
    const cases: [string, (request: Request) => Response | undefined][] = [
      ["404", base(() => basic("<html></html>", { status: 404, headers: HTML }))],
      ["redirected", base(() => basic(shellHtml(), { headers: HTML }, { redirected: true }))],
      ["opaque", base(() => basic(shellHtml(), { headers: HTML }, { type: "opaque" }))],
      ["not HTML", base(() => basic(JSON.stringify({ name: PERSON }), { headers: { "content-type": "application/json" } }))],
      ["a file missing", (request) => (request.url === at(SHELL_FILES[1]!) ? basic("", { status: 404 }) : undefined)],
      ["a file not storable", (request) => (request.url === at(SHELL_FILES[0]!) ? basic("x", { headers: { "cache-control": "no-store" } }) : undefined)],
      ["too many files", (request) => (new URL(request.url).pathname === "/aplikacija"
        ? basic(shellHtml(Array.from({ length: 201 }, (_, i) => `/aplikacija/_next/static/chunks/m${i}.js`)), { headers: HTML })
        : undefined)],
    ];
    for (const [name, answer] of cases) {
      const network = { online: true };
      const server = site(network);
      const { listeners, storage, worker } = load(async (request) => answer(request) ?? server(request));
      await lifecycle(listeners, "install");
      expect(paths(storage), name).not.toContain(worker.APP_SHELL);
      network.online = false;
      expect(await (await dispatch(listeners, navigate("/aplikacija/student/moji-zadaci")))!.text(), name).toBe(OFFLINE_HTML);
    }
    const { worker } = load();
    expect(worker.MAX_SHELL_FILES).toBe(200);
  });

  it("keeps nothing of a person: no page they opened, no answer of the server, only the same shell for everyone", async () => {
    const { listeners, storage, worker } = load(site());
    await lifecycle(listeners, "install");
    for (const path of ["/aplikacija", "/aplikacija/student/moji-zadaci", "/aplikacija/student/radni-prostor/izmisljeni-rad-1"]) {
      await dispatch(listeners, navigate(path));
    }
    for (const path of ["/api/v1/me", "/api/v1/student/assignments", "/aplikacija/api/v1/me"]) await dispatch(listeners, new Request(at(path)));
    expect(paths(storage).sort()).toEqual([...worker.PRECACHE, worker.APP_SHELL, ...SHELL_FILES].sort());
    expect(await keptText(storage)).not.toContain(PERSON);
    // Another person on the same browser (another cookie) gets byte for byte the same kept shell.
    const other = load(async (request) => (request.credentials === "omit" ? site()(request) : basic("Drugi Ogledni", { headers: HTML })));
    await lifecycle(other.listeners, "install");
    const shellOf = async (storage: MemoryStorage) => (await storage.match(at(worker.APP_SHELL)))!.text();
    expect(await shellOf(other.storage)).toBe(await shellOf(storage));
  });

  it("a confirmed sign-out deletes the app shell; offline the page then has no shell, online it is fetched again", async () => {
    const network = { online: true };
    const { listeners, storage, worker } = load(site(network));
    await lifecycle(listeners, "install");
    expect(await clearShellCache(storage)).toBe(1);
    expect(storage.urls()).toEqual([]);
    network.online = false;
    await expect(dispatch(listeners, navigate("/aplikacija/student/moji-zadaci"))).rejects.toThrow("Failed to fetch");
    network.online = true;
    await dispatch(listeners, navigate("/aplikacija/student/moji-zadaci"));
    expect(paths(storage).sort()).toEqual([...worker.PRECACHE, worker.APP_SHELL, ...SHELL_FILES].sort());
  });

  it("fetches the app shell again on a page opened online once the kept one is old, not before", async () => {
    const { listeners, worker, requests, clock } = load(site());
    await lifecycle(listeners, "install");
    const shellFetches = () => requests.filter((request) => request.credentials === "omit" && new URL(request.url).pathname === worker.APP_SHELL).length;
    expect(shellFetches()).toBe(1);
    clock.now += worker.SHELL_REFRESH_MS - 1000;
    await dispatch(listeners, navigate("/aplikacija/student/moji-zadaci"));
    expect(shellFetches()).toBe(1);
    clock.now += 2000;
    await dispatch(listeners, navigate("/aplikacija/student/moji-zadaci"));
    expect(shellFetches()).toBe(2);
    // A clock set back (a kept time in the future) is not trusted either.
    clock.now -= 10 * worker.SHELL_REFRESH_MS;
    await dispatch(listeners, navigate("/aplikacija/student/moji-zadaci"));
    expect(shellFetches()).toBe(3);
  });

  it("never trims the build files of the kept app shell", async () => {
    const { listeners, storage, worker } = load(site());
    await lifecycle(listeners, "install");
    for (let i = 0; i <= worker.MAX_BUILD_FILES; i += 1) await dispatch(listeners, new Request(at(`/aplikacija/_next/static/chunks/c${i}.js`)));
    const kept = paths(storage);
    expect(kept.filter((path) => path.includes("/_next/static/"))).toHaveLength(worker.MAX_BUILD_FILES);
    for (const file of SHELL_FILES) expect(kept, file).toContain(file);
    expect(kept).not.toContain("/aplikacija/_next/static/chunks/c0.js");
  });

  it("reads from the app shell only this origin's build files, each once", () => {
    const { worker } = load();
    const html = [
      '<link rel="stylesheet" href="/aplikacija/_next/static/chunks/a.css"/>',
      '<script src="/aplikacija/_next/static/chunks/b.js?dpl=dpl_abc" async=""></script>',
      '<script src="/aplikacija/_next/static/chunks/b.js?dpl=dpl_abc"></script>',
      '<link rel="preload" href="/aplikacija/_next/static/media/f.woff2"/>',
      '<a href="#sadrzaj">x</a><link href="/aplikacija/favicon.svg"/><link href="/aplikacija/manifest.webmanifest"/>',
      '<script src="https://drugi.example/aplikacija/_next/static/chunks/x.js"></script>',
      '<script src="/aplikacija/_next/static/chunks/t.js?token=izmisljeni"></script>',
      '<script src="/aplikacija/_next/static/chunks/u.js?dpl=a&amp;x=1"></script>',
      '<script src="/api/v1/me"></script>',
      '<script>self.__next_f.push([1,"\\"/aplikacija/_next/static/chunks/inline.js\\""])</script>',
    ].join("");
    expect(worker.shellFiles(html, ORIGIN)).toEqual([
      at("/aplikacija/_next/static/chunks/a.css"),
      at("/aplikacija/_next/static/chunks/b.js?dpl=dpl_abc"),
      at("/aplikacija/_next/static/media/f.woff2"),
    ]);
  });

  it("opens on the app shell only top-level pages of the host; every route of app/ outside the host is excluded", () => {
    const { worker } = load();
    expect(worker.APP_SHELL).toBe(BASE_PATH);
    expect(worker.hostPage(navigate("/aplikacija"))).toBe(true);
    expect(worker.hostPage(navigate("/aplikacija/student/radni-prostor/izmisljeni-1"))).toBe(true);
    expect(worker.hostPage(navigate("/aplikacija/dodatak-wordx"))).toBe(true);
    expect(worker.hostPage(navigate("/aplikacija/student", "iframe"))).toBe(false);
    expect(worker.hostPage(navigate("/aplikacija/student", ""))).toBe(false);
    expect(worker.hostPage(navigate("/aplikacija/dodatak-word"))).toBe(false);
    expect(worker.hostPage(navigate("/aplikacija/_next/static/chunks/a1b2"))).toBe(false);
    expect(worker.hostPage(navigate("/aplikacija/sw.js"))).toBe(false);
    // Each top-level folder of app/ outside a route group that has a page is its own app, not a page of the host;
    // one with only route handlers has no page to open.
    const APP = join(import.meta.dirname, "../app");
    const hasPage = (dir: string): boolean => readdirSync(dir, { withFileTypes: true })
      .some((entry) => (entry.isDirectory() ? hasPage(join(dir, entry.name)) : /^page\.(?:tsx?|jsx?|mdx)$/.test(entry.name)));
    const own = readdirSync(APP, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("(") && hasPage(join(APP, entry.name)))
      .map((entry) => `${BASE_PATH}/${entry.name}`);
    expect(own.length).toBeGreaterThan(0);
    for (const route of own) expect(worker.NOT_HOST, route).toContain(route);
    // The only route group is the host's.
    expect(readdirSync(APP).filter((name) => name.startsWith("("))).toEqual(["(host)"]);
  });

  it("drops the caches of its older versions on activation, and no other cache of the origin", async () => {
    const { listeners, storage, worker } = load();
    await storage.open(`${worker.CACHE_PREFIX}v0`);
    await storage.open("preloader-kopija");
    await lifecycle(listeners, "install");
    await lifecycle(listeners, "activate");
    expect((await storage.keys()).sort()).toEqual(["preloader-kopija", worker.SHELL_CACHE].sort());
  });
});

describe("the offline screen and the manifest", () => {
  const html = readFileSync(join(PUBLIC, "offline.html"), "utf8");
  const text = messagesHr.offlineScreen;

  it("shows exactly the catalogue's texts (locales/hr.ts, read by the forbidden-terms scanner)", () => {
    expect(html).toContain(`<title>${text.title}</title>`);
    expect(html).toContain(`<h1>${text.heading}</h1>`);
    expect(html).toContain(`<p>${text.body}</p>`);
    expect(html).toContain(`<p>${text.kept}</p>`);
    expect(html).toContain(`>${text.retry}</a>`);
    expect(html).toMatch(/<html lang="hr"/);
  });

  it("runs no script and loads only files the worker keeps", () => {
    const { worker } = load();
    expect(html).not.toMatch(/<script|<style|\sstyle=|\son[a-z]+=/i);
    const links = [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => m[1]!).filter((href) => href !== "");
    expect(links.length).toBeGreaterThan(0);
    for (const href of links) expect(worker.PRECACHE, href).toContain(href);
  });

  it("names the app's base as its start and scope, with an icon the worker keeps", () => {
    const { worker } = load();
    const manifest = JSON.parse(readFileSync(join(PUBLIC, "manifest.webmanifest"), "utf8")) as {
      start_url: string; scope: string; id: string; lang: string; icons: { src: string; sizes: string; type: string }[];
    };
    expect([manifest.start_url, manifest.scope, manifest.id]).toEqual([BASE_PATH, BASE_PATH, BASE_PATH]);
    expect(manifest.lang).toBe("hr");
    for (const icon of manifest.icons) expect(worker.PRECACHE).toContain(icon.src);
    // IDE-T5: installable needs PNG icons of 192 and 512, and each file is the size it says.
    for (const size of [192, 512]) {
      const icon = manifest.icons.find((each) => each.sizes === `${size}x${size}`);
      expect(icon?.type).toBe("image/png");
      const png = readFileSync(join(PUBLIC, icon!.src.slice(BASE_PATH.length + 1)));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    }
  });
});

it("hands a volatile key only to the same app session and drops it on sign-out", async () => {
  const { listeners } = load(site());
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const identity = { scope: "a".repeat(64), tag: "one", ticket: crypto.randomUUID() };
  const send = (type: string, extra = {}, origin = ORIGIN) => {
    let reply: unknown;
    listeners.message!({ origin, source: { type: "window", url: ORIGIN + "/aplikacija/student" },
      data: { type: "journal:" + type, ...identity, ...extra },
      ports: [{ postMessage: (result: unknown) => { reply = result; } }] });
    return reply;
  };
  send("hold", { key });
  expect(send("resume", {}, "https://example.invalid")).toBeUndefined();
  expect(send("resume", { scope: "b".repeat(64) })).toBeNull();
  expect(send("resume", { ticket: crypto.randomUUID() })).toBeNull();
  expect(send("resume", { tag: "two" })).toBeNull();
  expect(send("resume")).toBe(key);
  send("forget");
  expect(send("resume")).toBeNull();
});
