// NF-S-OFFLINE-WEB-1: the shell service worker (public/sw.js) run as it ships, in a context of its own with an
// in-memory Cache Storage and a fake network. What it keeps is a closed list of static files and the build's hashed
// files; a page or an answer of the institution server is never kept. Invented data only.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

import { describe, expect, it } from "vitest";

import { messagesHr } from "../../../locales/hr.ts";
import { SHELL_CACHE_PREFIX, SHELL_WORKER_SCOPE, SHELL_WORKER_URL } from "../../../src/client/shell-cache.ts";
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

function load(network: (request: Request) => Promise<Response> = async (request) => basic(`static ${request.url}`)) {
  const listeners: Record<string, Listener> = {};
  const requested: string[] = [];
  const fetchFake = async (request: Request) => {
    requested.push(request.url);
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
    Request,
    Response,
  });
  const worker = vm.runInContext(
    `${SOURCE}\n;({ route, storable, PRECACHE, SHELL_CACHE, CACHE_PREFIX, OFFLINE_PAGE, MAX_BUILD_FILES })`,
    context,
  ) as Exports;
  return { worker, listeners, storage, requested };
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

/** A navigation: the Request constructor refuses mode "navigate", so it is set as the browser sets it. */
function navigate(path: string): Request {
  const request = new Request(at(path));
  Object.defineProperty(request, "mode", { value: "navigate" });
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
    const { listeners, storage, worker } = load(async (request) => basic(`<html>${request.url} Demo Studentica</html>`, { headers: { "content-type": "text/html" } }));
    await lifecycle(listeners, "install");
    const response = await dispatch(listeners, navigate("/aplikacija/student/radni-prostor/izmisljeni-1"));
    expect(await response!.text()).toContain("Demo Studentica");
    expect(storage.urls().map((url) => new URL(url).pathname).sort()).toEqual([...worker.PRECACHE].sort());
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
      start_url: string; scope: string; id: string; lang: string; icons: { src: string }[];
    };
    expect([manifest.start_url, manifest.scope, manifest.id]).toEqual([BASE_PATH, BASE_PATH, BASE_PATH]);
    expect(manifest.lang).toBe("hr");
    for (const icon of manifest.icons) expect(worker.PRECACHE).toContain(icon.src);
  });
});
