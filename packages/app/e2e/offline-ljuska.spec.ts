// NF-S-OFFLINE-WEB-1: the shell service worker (public/sw.js) on `next start`. After the first visit the app opens
// without a network on its own offline screen (axe-clean); no answer of the institution server and no page is ever
// in the worker's cache; a confirmed sign-out deletes the cache. The institution server is faked with page.route.
// NF-S-OFFLINE-WEB-1B: without a network a page of the host opens on the kept app shell (the base page the worker
// fetched without credentials), which holds nothing of the person; the offline screen stays while no shell is kept.
// Invented people and institutions only.
import { readFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";

import { messagesHr } from "../../../locales/hr.ts";
import { hostText } from "../src/text";
import { WCAG_TAGS } from "./a11y/check";
import type { BrowserContext } from "@playwright/test";

import { expect, test, type Page } from "./fixtures/test";
import { openAccountMenu } from "./rail-izbornik";
import { me } from "./fixtures/me";

const INSTITUTION = "Ogledni fakultet za testove";
const assignments = JSON.parse(readFileSync(new URL("../../../src/components/student/fixtures/student.assignments.get.json", import.meta.url), "utf8")) as {
  vectors: { name: string; response: { body: unknown } }[];
};
const ready = assignments.vectors.find((v) => v.name === "ready")!.response.body;
const SHELL = [
  "/aplikacija/offline.html",
  "/aplikacija/offline.css",
  "/aplikacija/manifest.webmanifest",
  "/aplikacija/favicon.svg",
  "/aplikacija/ikona-192.png",
  "/aplikacija/ikona-512.png",
  "/aplikacija/dictionaries/hr/hr.aff",
  "/aplikacija/dictionaries/hr/hr.dic",
];

// The worker is what is tested here (the config blocks it for every other spec).
test.use({ serviceWorkers: "allow" });

/**
 * A signed-in invented student and the routes her home reads; logout answers as the server does. On the page (it
 * wins over the fixture's contract fake) and on the context: once the worker controls the page, page.route no
 * longer sees its requests, context.route still does.
 */
async function fakeStudent(page: Page, context: BrowserContext) {
  const seen = { logout: 0 };
  // Anything else the controlled pages read: an empty answer, never the real (absent) server. Registered first, so
  // the routes below win (Playwright tries the latest route first).
  await context.route("**/api/v1/**", (route) => route.fulfill({ status: 404, json: { code: "not_found" } }));
  for (const target of [page, context]) await fakeOn(target, seen);
  return seen;
}

async function fakeOn(page: Page | BrowserContext, seen: { logout: number }) {
  await page.route("**/api/v1/me", (route) =>
    route.fulfill({ json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: INSTITUTION } }) }));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/muted-kinds", (route) => route.fulfill({ json: { kinds: [] } }));
  await page.route("**/api/v1/notifications", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: ready }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route("**/api/v1/auth/logout", async (route) => {
    seen.logout += 1;
    await route.fulfill({ status: 303, headers: { location: "/" } });
  });
}

/** Waits until the shell worker controls the page and has kept the offline screen and the app shell. */
async function shellReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }));
    }
  });
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match("/aplikacija/offline.html")))).toBe(true);
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match("/aplikacija")))).toBe(true);
}

/** Every URL kept in every cache of the origin, as paths with their query. */
async function kept(page: Page): Promise<{ cache: string; path: string; type: string }[]> {
  return page.evaluate(async () => {
    const out: { cache: string; path: string; type: string }[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const response = await cache.match(request);
        const url = new URL(request.url);
        out.push({ cache: name, path: url.pathname + url.search, type: response?.headers.get("content-type") ?? "" });
      }
    }
    return out;
  });
}

test("after the first visit a page of the app opens without a network on the kept app shell, at its own address", async ({ page, context }) => {
  await fakeStudent(page, context);
  await page.goto("/aplikacija/student/moji-zadaci");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await shellReady(page);
  // Nothing of the institution server answers now: the host runs in the browser and cannot read the session.
  await context.unrouteAll({ behavior: "ignoreErrors" });
  await page.unrouteAll({ behavior: "ignoreErrors" });

  await context.setOffline(true);
  for (const path of ["/aplikacija/student/moji-zadaci", "/aplikacija/student/radni-prostor/izmisljeni-rad-1", "/aplikacija"]) {
    const response = await page.goto(path);
    expect(response?.fromServiceWorker(), path).toBe(true);
    expect(new URL(page.url()).pathname).toBe(path);
    // The host itself (its skip link and its screen for a session it cannot read), not the offline screen.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(hostText.sessionUnavailableTitle);
    await expect(page.getByRole("link", { name: messagesHr.shell.skipToContent })).toBeAttached();
    await expect(page).not.toHaveTitle(messagesHr.offlineScreen.title);
  }
});

test("without a kept app shell a page opens without a network on the offline screen, which passes axe", async ({ page, context }) => {
  await fakeStudent(page, context);
  await page.goto("/aplikacija/student/moji-zadaci");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await shellReady(page);
  await page.evaluate(async () => {
    for (const name of await caches.keys()) await (await caches.open(name)).delete("/aplikacija");
  });

  await context.setOffline(true);
  const text = messagesHr.offlineScreen;
  for (const path of ["/aplikacija/student/moji-zadaci", "/aplikacija/student/radni-prostor/izmisljeni-rad-1", "/aplikacija"]) {
    const response = await page.goto(path);
    expect(response?.fromServiceWorker(), path).toBe(true);
    await expect(page).toHaveTitle(text.title);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.heading);
    await expect(page.getByRole("main")).toContainText(text.kept);
    // The retry link reloads the address asked for, not the offline file.
    await expect(page.getByRole("link", { name: text.retry })).toHaveAttribute("href", "");
    expect(new URL(page.url()).pathname).toBe(path);
  }
  // The screen is styled from the kept stylesheet, not the browser's defaults.
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(36, 36, 34)");
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations).toEqual([]);

  // Back online, the same address is the app again.
  await context.setOffline(false);
  await page.getByRole("link", { name: text.retry }).click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(text.heading);
});

test("no answer of the institution server and no page is ever in the worker's cache", async ({ page, context }) => {
  await fakeStudent(page, context);
  await page.goto("/aplikacija/student/moji-zadaci");
  await shellReady(page);
  // A second visit, now through the worker: the app's pages and its server reads go by it again.
  await page.goto("/aplikacija/student/moji-kolegiji");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  // A read of the server from the controlled page: answered (by the fake), and still not kept.
  expect(await page.evaluate(() => fetch("/api/v1/me", { credentials: "include" }).then((r) => r.status))).toBe(200);

  const entries = await kept(page);
  expect(entries.length).toBeGreaterThan(SHELL.length);
  for (const { cache, path, type } of entries) {
    expect(cache).toMatch(/^ductura-ljuska-/);
    expect(path, path).not.toMatch(/\/api\//);
    expect(SHELL.includes(path) || path === "/aplikacija" || path.startsWith("/aplikacija/_next/static/"), path).toBe(true);
    if (path !== "/aplikacija/offline.html" && path !== "/aplikacija") expect(type, path).not.toMatch(/text\/html|application\/json/);
  }
  // The one kept page is the app shell, and nothing of the student is in it or in any other kept file.
  expect(entries.filter(({ type }) => /text\/html/.test(type)).map(({ path }) => path).sort()).toEqual(["/aplikacija", "/aplikacija/offline.html"]);
  const texts = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const response = await cache.match(request);
        if (response && /text|json|javascript/.test(response.headers.get("content-type") ?? "")) out.push(await response.text());
      }
    }
    return out.join("\n");
  });
  for (const personal of ["Iva Ogledna", INSTITUTION, "izm"]) expect(texts.includes(`"${personal}"`) || texts.includes(`>${personal}<`), personal).toBe(false);
  // The build's scripts, styles and fonts the visited pages used are kept.
  expect(entries.some(({ path }) => /\/_next\/static\/.+\.js$/.test(path))).toBe(true);
  expect(entries.some(({ path }) => /\/_next\/static\/.+\.css$/.test(path))).toBe(true);
});

test("a confirmed sign-out deletes the worker's cache", async ({ page, context }) => {
  const seen = await fakeStudent(page, context);
  await page.goto("/aplikacija/student/moji-zadaci");
  await shellReady(page);
  // A marker no static file could be: if the cache survived the sign-out, it would still be there.
  await page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) => name.startsWith("ductura-ljuska-"));
    const cache = await caches.open(names[0]!);
    await cache.put("/aplikacija/__oznaka-osobe", new Response("Iva Ogledna"));
  });
  expect((await kept(page)).some(({ path }) => path === "/aplikacija/__oznaka-osobe")).toBe(true);

  await openAccountMenu(page);
  await page.getByRole("button", { name: "Odjava", exact: true }).click();
  await page.getByRole("dialog", { name: "Odjava" }).getByRole("button", { name: "Odjavi se" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  expect(seen.logout).toBeGreaterThan(0);

  // The preloader's root is outside the worker's scope; read the origin's caches from there.
  await expect.poll(async () => (await kept(page)).filter(({ cache }) => cache.startsWith("ductura-ljuska-"))).toEqual([]);
});
