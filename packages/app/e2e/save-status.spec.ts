// ED-01c (NF2-P2): the save chip is calm and one region speaks only when the
// level changes; offline the chip and the notice say how many changes wait;
// when the network returns, "Veza je vraćena." stays until nothing waits and
// never says the server. Invented assignment, invented server.
import { axe, hiddenFocus, setTheme } from "./a11y/check";
import type { BrowserContext } from "@playwright/test";

import { skipGuide } from "./fixtures/guide";
import { expect, installDefaultRoutes, test, type Page } from "./fixtures/test";

import { messagesHr } from "../../../src/lib/i18n/messages.hr";
import { me } from "./fixtures/me";

const t = messagesHr.workspace;
const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1f";
const SCOPE = "b".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

/** The invented server: the contract's opened work; a commit is never answered, so every change keeps waiting. */
async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o mjesnim knjižnicama", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  // evidence/open: the shared fake answers with the contract's own opened work (fixtures/test).
  await page.route("**/api/v1/evidence/commit", () => { /* never answered: the change waits */ });
}

const bar = (page: Page) => page.locator('footer[aria-label="Stanje rada"]');
const chip = (page: Page) => bar(page).locator("[data-tone]").first();
const said = (page: Page) => bar(page).getByRole("status");
// Case matters: the chip says "čeka vezu" in lower case.
const notice = (page: Page, text: string) => page.getByText(new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

async function openEditor(page: Page) {
  await server(page);
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  return editor;
}

async function typeOffline(page: Page, context: BrowserContext) {
  const editor = await openEditor(page);
  await context.setOffline(true);
  await expect(chip(page)).toContainText("Izvan mreže");
  // Offline first, then the guide: waiting for the guide online would let a commit leave, and the route above never answers
  // it, so that request would hang past going offline. The guide opens 700 ms in and lies over the sheet until skipped.
  await skipGuide(page);
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Ogledna druga rečenica.");
  await expect(chip(page)).toContainText(/čeka vezu: \d+ izmjen/, { timeout: 15_000 });
}

test("the bar has one region that speaks, empty while the level stays the same", async ({ page }) => {
  await openEditor(page);
  await expect(said(page)).toHaveCount(1);
  await expect(said(page)).toHaveText("");
  // The chip itself is not a live region.
  await expect(chip(page)).not.toHaveAttribute("role", "status");
});

test("offline: the chip and the notice say how many changes wait, the region says it once", async ({ page, context }) => {
  await typeOffline(page, context);
  await expect(chip(page)).toContainText("Izvan mreže, spremljeno na uređaju, čeka vezu:");
  await expect(notice(page, "Čeka slanje:")).toBeVisible();
  await expect(said(page)).toHaveText(t.saveLevel.offline);
  // Typing more stays on the same level: nothing new is said.
  await page.keyboard.type(" Još malo.");
  await expect(said(page)).toHaveText(t.saveLevel.offline);
});

// WEB-SAVE-STATUS-OFFLINE-UZROK: the race typeOffline avoids, forced. A commit leaves online and is never answered;
// when the network goes, the text is on the device, so the chip says so at once instead of staying on "Sprema se…".
test("a commit that left before the network went never holds the chip on Sprema se", async ({ page, context }) => {
  // The work's first commit leaves soon after it opens; the route never answers it.
  const left = page.waitForRequest("**/api/v1/evidence/commit", { timeout: 20_000 });
  const editor = await openEditor(page);
  await left;
  await context.setOffline(true);
  await expect(chip(page)).toContainText("Izvan mreže, spremljeno na uređaju");
  await expect(chip(page)).not.toContainText("Sprema se");
  await skipGuide(page);
  // Typing offline stays on the device; the old request still waits.
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Ogledna rečenica nakon prekida.");
  await expect(chip(page)).toContainText(/Izvan mreže, spremljeno na uređaju, čeka vezu: \d+ izmjen/, { timeout: 15_000 });
  await expect(said(page)).toHaveText(t.saveLevel.offline);
});

test("a locally saved edit survives a closed tab before the server acknowledges it", async ({ page, context }) => {
  const marker = "Ogledna bilješka spremljena samo na uređaju.";
  const editor = await openEditor(page);
  await context.setOffline(true);
  await expect(chip(page)).toContainText("Izvan mreže");
  await skipGuide(page);
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(marker);
  await expect(editor).toContainText(marker);
  await expect(chip(page)).toContainText(/Izvan mreže, spremljeno na uređaju, čeka vezu: \d+ izmjen/);
  await page.close();
  await context.setOffline(false);
  // A fresh tab has no editor state. The server still returns its original snapshot.
  const reopened = await context.newPage();
  await installDefaultRoutes(reopened);
  const restored = await openEditor(reopened);
  await expect(restored).toContainText(marker);
  await expect(chip(reopened)).not.toContainText("Spremljeno na poslužitelju");
});

test("network back: Veza je vraćena stays while changes wait and never says the server", async ({ page, context }) => {
  await typeOffline(page, context);
  await context.setOffline(false);
  const back = page.getByText(messagesHr.workspace.saveLevel.server, { exact: false });
  await expect(notice(page, "Veza je vraćena.")).toBeVisible();
  await expect(page.getByText(/Veza je vraćena\. Šalje se \d+ izmjen/)).toBeVisible();
  await expect(chip(page)).not.toContainText("Izvan mreže");
  await expect(chip(page)).not.toContainText("poslužitelj");
  // The commit is never answered, so it stays.
  await page.waitForTimeout(3_000);
  await expect(notice(page, "Veza je vraćena.")).toBeVisible();
  await expect(back).toHaveCount(0);
});

for (const width of [390, 1280]) {
  for (const theme of ["dark", "light"] as const) {
    test(`a11y: ${width} px, ${theme}: offline notice and chip pass axe, no overflow, focus visible`, async ({ page, context }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await typeOffline(page, context);
      await setTheme(page, theme);
      await axe(page, info, `save-status-${width}-${theme}`);
      const header = page.locator("header[data-one-bar]");
      const cloud = header.locator("[data-cloud]");
      const dock = page.locator('[data-student-dock=""]');
      if (width === 390) {
        // The mobile header mirrors the full save message in the cloud's accessible name.
        await expect(bar(page)).toBeHidden();
        const offline = page.getByRole("status").filter({ hasText: messagesHr.network.offlineSaving });
        await expect(offline).toHaveCount(1);
        await expect(offline).toHaveText(/^Bez mreže\. Tekst se i dalje sprema na ovom uređaju\. Slanje na poslužitelj nastavlja se kad se mreža vrati\. Čeka slanje: \d+ izmjen[a-z]+\.$/);
        await expect(cloud).toHaveAccessibleName(/Izvan mreže, spremljeno na uređaju, čeka vezu: \d+ izmjen/);
        const dismiss = dock.getByRole("button", { name: "Spusti tipkovnicu" });
        if (await dismiss.isVisible()) await dismiss.tap();
        await expect(dock.locator("button[data-dock]")).toHaveText(["Sadržaj", "Izvori", "Piši", "Mentor", "Provjera"]);
      }
      const visible = width === 390 ? [header, cloud, page.locator("[data-above-sheet]"), dock] : [bar(page)];
      for (const element of visible) {
        await expect(element).toBeVisible();
        await expect(element).toBeInViewport({ ratio: 0.99 });
        const box = (await element.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await hiddenFocus(page)).toEqual([]);
    });
  }
}

for (const width of [390, 1280]) {
  test(`network back: ${width} px, a refused commit stops the sending notice`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    await typeOffline(page, context);
    const commit = page.waitForRequest("**/api/v1/evidence/commit");
    let rejectCommit!: () => void;
    const refusal = new Promise<void>((resolve) => { rejectCommit = resolve; });
    await page.route("**/api/v1/evidence/commit", async (route) => {
      await refusal;
      await route.fulfill({ status: 422, json: { status: "invalid" } });
    });
    await context.setOffline(false);
    await commit;
    await expect(page.getByText(/Veza je vraćena\. Šalje se \d+ izmjen/)).toBeVisible();
    rejectCommit();
    await expect(chip(page)).toHaveAttribute("data-tone", "err", { timeout: 15_000 });
    await expect(notice(page, "Veza je vraćena.")).toHaveCount(0);
    await expect(page.locator(".ProseMirror").first()).toContainText("Ogledna druga rečenica.");
  });
}
