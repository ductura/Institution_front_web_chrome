// One ongoing assignment and one returned after a submission. All data is synthetic.
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { FIKSNI_DATUM, T1, T3 } from "../test-fakes/viz-scenariji";

const instructions = "Navedite dva izvora i usporedite njihove zaključke.";
const workspace = "/aplikacija/student/radni-prostor/";
const receipt = workspace + T3 + "/predaja/potvrda";

async function session(page: Page) {
  let noticeFailed = false;
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === `/api/v1/student/assignments/${T3}/notice` && !noticeFailed) {
      noticeFailed = true;
      return route.fulfill({ status: 503, json: { code: "unavailable" } });
    }
    if (path === `/api/v1/student/assignments/${T3}/notice`) return route.fulfill({ json: {
      assignmentId: T3, versionNo: 2, templateVersion: 2, title: "Esej o povjerenju u institucije",
      instructions, workType: "seminar_paper", opensAt: "2026-09-01T08:00:00.000Z", dueAt: "2026-10-01T21:59:00.000Z",
      aiPolicy: "partially_allowed", aiPurposes: ["proofreading"], evidenceProfile: "basic",
      wordMin: 1500, wordMax: 3000, readAt: null, acknowledgedAt: null,
    } });
    if (path === "/api/v1/student/assignment-submissions") return route.fulfill({ json: { assignments: [
      { assignmentId: T3, submittedAt: "2026-10-03T12:20:00.000000Z", afterDeadline: true },
    ] } });
    if (path === "/api/v1/notifications/returned-for-revision") return route.fulfill({ json: { notifications: [{
      id: "00000000-0000-4000-8000-000000001711", targetId: T3, documentId: "izmisljeni-rad-3",
      comment: "Dopunite uvod.", revisionDueAt: "2026-11-07T13:25:00.000Z",
      createdAt: "2026-11-04T09:00:00.000Z", readAt: null,
    }], nextBefore: null } });
    const answer = server.answer("student", req.method(), path);
    if (answer !== "hang") return route.fulfill(answer);
  });
}

async function fits(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
}

for (const width of [320, 390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`Student opens instructions, previous receipt and workspace (${width}px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(value => localStorage.setItem("ductura.theme", value), theme);
      await session(page);
      await page.goto("/aplikacija/student/moji-zadaci");
      const row = page.locator(`#mz-${T3}`);
      const panel = page.getByRole("region", { name: "Odabrani zadatak" });
      await expect(panel.getByRole("link", { name: /^Nastavi doradu: / })).toHaveAttribute("href", workspace + T3);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      // The returned work is already open, with its instructions beside it.
      await expect(row).toHaveAttribute("aria-expanded", "true");
      await expect(panel).toContainText("rok za doradu");
      if (width <= 640) {
        // A phone shows the summary and the action; the rest of the task waits for a tap.
        const more = panel.getByRole("button", { name: "Više o zadatku" });
        await expect(more).toHaveAttribute("aria-expanded", "false");
        await more.click();
      }
      await panel.getByRole("button", { name: "Pokušaj ponovno", exact: true }).click();
      await expect(panel).toContainText(instructions);
      await expect(panel).toContainText("1.500 do 3.000 riječi");
      await fits(page);
      if (width <= 640) {
        // On a phone the open task closes and opens under its row, and the row keeps the focus.
        await row.click();
        await expect(row).toHaveAttribute("aria-expanded", "false");
        await expect(panel).toHaveCount(0);
        await row.press("Enter");
        await expect(panel).toBeVisible();
        await expect(row).toBeFocused();
      }
      const phone = width <= 640;
      const nav = page.getByRole("navigation", { name: phone ? "Studentska navigacija" : "Glavna navigacija" });
      await expect(nav.getByRole("link", { name: phone ? "Zadaci" : "Moji zadaci", exact: true })).toHaveAttribute("aria-current", "page");
      if (phone) {
        const writing = nav.getByRole("button", { name: "Radni prostor", exact: true });
        await writing.click();
        await expect(writing).toHaveAttribute("aria-expanded", "true");
      }
      await nav.getByRole("link", { name: "Nastavi pisati" }).click();
      await expect(page.getByRole("heading", { name: "Radni prostor", exact: true })).toBeVisible({ timeout: 20_000 });
      const returned = page.getByRole("listitem").filter({ hasText: "Vraćeno na doradu" });
      await expect(returned).toContainText("14:25");
      await expect(returned.getByRole("link", { name: /Nastavi doradu/ })).toHaveAttribute("href", workspace + T3);
      const previous = returned.getByRole("link", { name: /Prethodna predaja/ });
      await expect(previous).toHaveAttribute("href", receipt);
      await fits(page);
      await previous.click();
      await expect(page).toHaveURL(url => url.pathname === receipt, { timeout: 20_000 });
      await expect(page.getByTestId("my-submissions")).toBeAttached();
      await fits(page);
      await page.goto("/aplikacija/student/nastavi-pisati");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.locator(`main a[href="${workspace}${T1}"]:not([aria-hidden])`).click();
      await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
      await fits(page);
    });
  }
}
