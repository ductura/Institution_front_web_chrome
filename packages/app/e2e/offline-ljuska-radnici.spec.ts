// ZEL-WEB-SISTEM-SPREMANJE: the shell service worker (public/sw.js) and workers started from one build file. The
// build starts the evidence worker and the text checks worker from the same script address; only the fragment
// differs, and each worker reads its own code from it. A kept copy answered as it was stored gave the second worker
// the first one's address, so it ran the first one's code and saving stopped. Here two workers are started one
// after the other from one invented build file, the second answered from the worker's cache, and each must see its
// own fragment. Invented people and institutions only.
import { readFileSync } from "node:fs";

import type { BrowserContext } from "@playwright/test";

import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const assignments = JSON.parse(readFileSync(new URL("../../../src/components/student/fixtures/student.assignments.get.json", import.meta.url), "utf8")) as {
  vectors: { name: string; response: { body: unknown } }[];
};
const ready = assignments.vectors.find((v) => v.name === "ready")!.response.body;
/** An invented build file: a worker script that answers with the fragment of its own address. */
const SCRIPT = "/aplikacija/_next/static/chunks/izmisljeni-radnik.js";

// The worker is what is tested here (the config blocks it for every other spec).
test.use({ serviceWorkers: "allow" });

/** A signed-in invented student and the routes her home reads, on the page and on the context (offline-ljuska.spec.ts). */
async function fakeStudent(page: Page, context: BrowserContext) {
  await context.route("**/api/v1/**", (route) => route.fulfill({ status: 404, json: { code: "not_found" } }));
  for (const target of [page, context]) {
    await target.route("**/api/v1/me", (route) =>
      route.fulfill({ json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }) }));
    await target.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
    await target.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
    await target.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
    await target.route("**/api/v1/notifications/muted-kinds", (route) => route.fulfill({ json: { kinds: [] } }));
    await target.route("**/api/v1/notifications", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
    await target.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
    await target.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: ready }));
    await target.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [] } }));
  }
}

/** Waits until the shell worker controls the page and has kept the offline screen. */
async function shellReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }));
    }
  });
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match("/aplikacija/offline.html")))).toBe(true);
}

/** Starts a module worker from the address, as the app starts its own, and gives the fragment the worker saw. */
function fragmentSeen(page: Page, address: string): Promise<string> {
  return page.evaluate(
    (url) =>
      new Promise<string>((resolve, reject) => {
        const worker = new Worker(url, { type: "module" });
        worker.addEventListener("message", (event) => {
          worker.terminate();
          resolve(String(event.data));
        });
        worker.addEventListener("error", () => {
          worker.terminate();
          reject(new Error("the worker did not start"));
        });
      }),
    address,
  );
}

test("two workers started from one kept build file each see their own fragment", async ({ page, context }) => {
  await fakeStudent(page, context);
  let served = 0;
  await context.route(`**${SCRIPT}`, async (route) => {
    served += 1;
    await route.fulfill({
      status: 200,
      contentType: "text/javascript",
      headers: { "cache-control": "public, max-age=31536000, immutable" },
      body: "postMessage(self.location.hash);",
    });
  });
  await page.goto("/aplikacija/student/moji-zadaci");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await shellReady(page);

  // The first worker: its script comes from the network and the shell worker keeps it.
  expect(await fragmentSeen(page, `${SCRIPT}#prvi`)).toBe("#prvi");
  await expect.poll(() => page.evaluate(async (path) => Boolean(await caches.match(path)), SCRIPT)).toBe(true);
  expect(served).toBe(1);

  // The second worker: the same file with another fragment, answered from the kept copy, not from the network.
  expect(await fragmentSeen(page, `${SCRIPT}#drugi`)).toBe("#drugi");
  expect(served).toBe(1);
});
