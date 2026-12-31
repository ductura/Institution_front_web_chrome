// NF-S-OFFLINE-WEB-2: work without a network from a cold start, on `next start` with the shell worker. A student
// opens a work online; the browser closes; without a network the app opens on the kept shell with the desk of the
// works this device already opened for her (axe-clean), she writes on, the chip says the text is saved on the
// device and waits for the network, and once the network returns the institution server receives the commit.
// A work never opened here and a submission say they need the network. Invented people, works and server.
import AxeBuilder from "@axe-core/playwright";
import type { BrowserContext, Route } from "@playwright/test";

import { homeText } from "../src/host/student/home/messages.hr";
import { WCAG_TAGS } from "./a11y/check";
import { generatedDefaults } from "./fixtures/contract-api";
import { localCopies } from "./fixtures/local-copies";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";
import { receiptSigner, type CommitRequest } from "./fixtures/signed-commits";

const t = homeText.offline;
const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5e";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d2f";
const TITLE = "Ogledni seminar o mjesnim knjižnicama";
const SCOPE = "c".repeat(64);
const TAG = "f".repeat(64);
const WORK = `/aplikacija/student/radni-prostor/${ID}`;

// The worker is what opens the app without a network (the config blocks it for every other spec).
test.use({ serviceWorkers: "allow" });
// Avoid simultaneous shell installs and editor reloads on one CI runner.
// Each scenario retains its own context, time limit and independent retry.
test.describe.configure({ mode: "default" });

type Phase = "online" | "offline" | "back";

/**
 * The invented institution server, on the context (every page here is opened from it): once the worker controls
 * the page, page.route no longer sees its requests. A context route still answers with the network off, so while
 * offline every request fails as without a network. Every commit is recorded with the phase it arrived in; before
 * the network goes it is refused, so the first change stays on the device, and after it returns it is held, so
 * what arrived is what was sent.
 */
async function server(context: BrowserContext, phase: { now: Phase }) {
  const commits: Phase[] = [];
  const defaults = generatedDefaults();
  const net = (answer: (route: Route) => Promise<void> | undefined) => (route: Route) =>
    phase.now === "offline" ? route.abort("internetdisconnected") : answer(route);
  await context.route("**/api/v1/**", net((route) => {
    const request = route.request();
    const match = defaults.operation(request.method(), new URL(request.url()).pathname);
    if (match?.answer == null) return route.fulfill({ status: 404, json: { code: "not_found" } });
    return route.fulfill({ status: match.answer.status, contentType: match.answer.contentType, body: match.answer.body });
  }));
  await context.route("**/api/v1/me", net((route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  })));
  await context.route("**/api/v1/student/assignments", net((route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [{ id: ID, title: TITLE, dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false }] }] },
  })));
  await context.route("**/api/v1/student/assignment-work", net((route) => route.fulfill({ json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] } })));
  await context.route("**/api/v1/evidence/commit**", net((route) => {
    if (route.request().method() !== "POST") return route.fallback();
    commits.push(phase.now);
    if (phase.now === "online") return route.fulfill({ status: 503, json: { code: "unavailable" } });
    return undefined; // held: the change was received, the answer never comes
  }));
  return commits;
}

/** Waits until the shell worker controls the page and keeps the app shell. */
async function shellReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }));
    }
  });
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match("/aplikacija")))).toBe(true);
}

const editor = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();
const chip = (page: Page) => page.locator('footer[aria-label="Stanje rada"]').locator("[data-tone]").first();

/** The student opens the work online and writes once; the browser is then closed. */
async function firstVisit(context: BrowserContext, commits: Phase[]) {
  // A page of the context: the fixture's page carries the contract fake on the page, which would win over these routes.
  const page = await context.newPage();
  await page.goto(WORK);
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await shellReady(page);
  // The editor has its own per-student tour, separate from the home guide.
  // Start the controlled reload as a returning writer, including on the offline visit.
  await page.evaluate(scope => localStorage.setItem("ductura:editor-onboarding:v1:" + scope, "1"), SCOPE);
  // Again under the worker, so the editor's files are kept too.
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("dialog")).toBeHidden();
  await editor(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Ogledna prva rečenica.");
  // The fake returns 503, so "local" is only a transient frame before "err".
  // Wait for that send to finish and check the stored text before closing.
  await expect.poll(() => commits.includes("online"), { timeout: 15_000 }).toBe(true);
  await expect(chip(page)).toHaveAttribute("data-tone", "err", { timeout: 15_000 });
  await expect.poll(() => page.evaluate(localCopies, "Ogledna prva rečenica.")).toBe(1);
  await page.close();
}

test("closed, offline, opened: the desk lists the work opened here, she writes on, and the server receives it when the network returns", async ({ context }) => {
  const phase = { now: "online" as Phase };
  const commits = await server(context, phase);
  await firstVisit(context, commits);

  phase.now = "offline";
  await context.setOffline(true);
  const cold = await context.newPage();
  const response = await cold.goto("/aplikacija/student/moji-zadaci");
  expect(response?.fromServiceWorker()).toBe(true);
  await expect(cold.getByRole("heading", { level: 1 })).toHaveText(t.heading);
  await expect(cold.getByText(t.lede)).toBeVisible();
  const list = cold.getByRole("list", { name: t.listLabel });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText(TITLE);
  await expect(list).toContainText("Ogledni kolegij");
  // Nothing of the institution server answered, and the person's name is not on the desk.
  await expect(cold.getByText("Iva Ogledna")).toHaveCount(0);
  const results = await new AxeBuilder({ page: cold }).withTags(WCAG_TAGS).analyze();
  expect(results.violations).toEqual([]);

  await list.getByRole("link", { name: t.openName.replace("{title}", TITLE) }).click();
  await expect(editor(cold)).toBeVisible({ timeout: 20_000 });
  await expect(editor(cold)).toContainText("Ogledna prva rečenica.");
  await expect(cold.getByRole("dialog")).toBeHidden();
  await editor(cold).click();
  await cold.keyboard.press("End");
  await cold.keyboard.type(" Ogledna rečenica bez mreže.");
  await expect(chip(cold)).toContainText(/Izvan mreže, spremljeno na uređaju, čeka vezu: \d+ izmjen/, { timeout: 15_000 });
  // The first queued row can already make the chip say "waiting". Make sure
  // the new text is also durable before simulating the network's return.
  await expect.poll(() => cold.evaluate(localCopies, "Ogledna rečenica bez mreže."), { timeout: 15_000 }).toBe(1);
  expect(commits.filter((p) => p !== "online")).toEqual([]);

  phase.now = "back";
  await context.setOffline(false);
  await expect.poll(() => commits.filter((p) => p === "back").length, { timeout: 30_000 }).toBeGreaterThan(0);
});

// IDE-B8: once a known owner has opened the saved work offline, the first receipt on
// reconnect must not block local writing or acknowledge text that was not in that request.
test("writing during reconnect stays local until the previous receipt and then reaches the server", async ({ context }) => {
  const phase = { now: "online" as Phase };
  const commits = await server(context, phase);
  const signer = receiptSigner();
  const opening = generatedDefaults().operation("POST", "/api/v1/evidence/open")!.answer!;
  const opened = signer.open(JSON.parse(opening.body!) as Parameters<typeof signer.open>[0]);
  await context.route("**/api/v1/evidence/open", (route) =>
    phase.now === "offline" ? route.fallback() : route.fulfill({ json: opened }));
  await firstVisit(context, commits);

  phase.now = "offline";
  await context.setOffline(true);
  const cold = await context.newPage();
  await cold.goto(WORK);
  const sheet = editor(cold);
  const earlier = "Ogledna prva rečenica.";
  const later = "Nastavak dok se čeka potvrda.";
  await expect(sheet).toContainText(earlier, { timeout: 20_000 });
  await expect.poll(() => cold.evaluate(localCopies, earlier)).toBe(1);

  const sent: CommitRequest[] = [];
  let release!: () => void;
  const receipt = new Promise<void>((resolve) => { release = resolve; });
  await context.route("**/api/v1/evidence/commit**", async (route) => {
    if (phase.now !== "back" || route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON() as CommitRequest;
    sent.push(body);
    if (sent.length === 1) await receipt;
    return route.fulfill({ json: signer.commit(body) });
  });
  const documentOf = (body: CommitRequest) => Buffer.from(body.document!, "base64").toString("utf8");
  try {
    phase.now = "back";
    await context.setOffline(false);
    await expect.poll(() => sent.length, { timeout: 30_000 }).toBe(1);
    await sheet.click();
    await cold.keyboard.press("Control+End");
    await cold.keyboard.insertText(" " + later);
    await expect(sheet).toContainText(later);
    await expect.poll(() => cold.evaluate(localCopies, later), { timeout: 15_000 }).toBe(1);
    expect(sent).toHaveLength(1);
    expect(documentOf(sent[0]!)).not.toContain(later);
    await expect(chip(cold)).not.toContainText("Spremljeno na poslužitelju");
  } finally {
    release();
  }
  await expect.poll(() => documentOf(sent.at(-1)!).includes(later), { timeout: 30_000 }).toBe(true);
  await expect(chip(cold)).toContainText("Spremljeno na poslužitelju", { timeout: 30_000 });
  const last = sent.at(-1)!;
  expect(last.baseRevision).toBeGreaterThan(sent[0]!.baseRevision);
  for (const text of [earlier, later]) {
    expect(documentOf(last).split(text)).toHaveLength(2);
    expect(await cold.evaluate(localCopies, text)).toBe(1);
  }
});

test("without a network a work never opened here is not available, and a submission needs the network", async ({ context }) => {
  const phase = { now: "online" as Phase };
  const commits = await server(context, phase);
  await firstVisit(context, commits);

  phase.now = "offline";
  await context.setOffline(true);
  const cold = await context.newPage();
  await cold.goto("/aplikacija/student/radni-prostor/nikad-otvoren-rad");
  await expect(cold.getByRole("heading", { level: 1 })).toHaveText(t.unavailableTitle);
  await expect(cold.getByRole("link", { name: t.backToDesk })).toBeVisible();

  await cold.goto(`${WORK}/predaja`);
  await expect(cold.getByRole("heading", { level: 1 })).toHaveText(t.submitTitle);
  await expect(cold.getByText(t.submit)).toBeVisible();
  await expect(cold.getByRole("link", { name: t.backToWork })).toHaveAttribute("href", WORK);
  const results = await new AxeBuilder({ page: cold }).withTags(WCAG_TAGS).analyze();
  expect(results.violations).toEqual([]);
});

test("after a sign-out nobody writes here offline: the host's own screen stays", async ({ context }) => {
  const phase = { now: "online" as Phase };
  const commits = await server(context, phase);
  await firstVisit(context, commits);
  // The session this browser recorded ends, as a confirmed sign-out ends it (session-marks.ts).
  const ended = await context.newPage();
  await ended.goto("/aplikacija/student/moji-zadaci");
  await ended.evaluate(() => {
    const current = JSON.parse(localStorage.getItem("ductus-session-current") ?? "null") as { tag: string } | null;
    if (current) localStorage.setItem("ductus-session-ended", JSON.stringify([current.tag]));
  });
  await ended.close();

  phase.now = "offline";
  await context.setOffline(true);
  const cold = await context.newPage();
  await cold.goto("/aplikacija/student/moji-zadaci");
  await expect(cold.getByRole("heading", { level: 1 })).not.toHaveText(t.heading);
  await expect(cold.getByText(TITLE)).toHaveCount(0);
});

// IDE-B8: the outline of the editor stands before the session and the work are read, and the time to text that
// can be written into is measured.
test("the editor's outline stands before the data, and the time to editable text is measured", async ({ context }) => {
  const phase = { now: "online" as Phase };
  await server(context, phase);
  const gate = () => {
    let open!: () => void;
    const wait = new Promise<void>((resolve) => { open = resolve; });
    return { open, wait };
  };
  const session = gate();
  const work = gate();
  await context.route("**/api/v1/me", async (route) => { await session.wait; await route.fallback(); });
  await context.route("**/api/v1/student/assignment-work", async (route) => { await work.wait; await route.fallback(); });

  const page = await context.newPage();
  try {
    await page.goto(WORK);
    const outline = page.locator("main#sadrzaj");
    await expect(outline.getByRole("status")).toBeVisible({ timeout: 20_000 });
    await expect(outline.locator(":scope > div")).toHaveCount(2); // the bar and the sheet of the editor
    await expect(editor(page)).toHaveCount(0);

    session.open();
    await expect(page.locator('footer[aria-label="Stanje rada"]')).toBeVisible({ timeout: 20_000 });
    await expect(editor(page)).toHaveCount(0);
  } finally {
    session.open();
    work.open();
  }
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });

  // A second open, nothing held: from the start of the navigation to text that takes writing.
  await page.reload();
  await expect(editor(page)).toBeEditable({ timeout: 20_000 });
  const editableMs = Math.round(await page.evaluate(() => performance.now()));
  test.info().annotations.push({ type: "time-to-editable-ms", description: String(editableMs) });
  console.log(`IDE-B8 time to editable text: ${editableMs} ms`);
  expect(editableMs).toBeLessThan(15_000);
});
