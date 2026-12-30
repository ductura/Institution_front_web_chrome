// The same submitted assignment before and after a second submission. All data is synthetic.
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { FIKSNI_DATUM, T3 } from "../test-fakes/viz-scenariji";

const work = `/aplikacija/student/radni-prostor/${T3}`;
const receipt = `${work}/predaja/potvrda`;

for (const width of [390, 1280]) {
  test(`Moji zadaci: the row and the open task agree through revision and resubmission (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    const server = generatedServer("puno");
    let submittedAt = "2026-10-03T12:20:00.000000Z";
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/api/v1/student/assignment-submissions") {
        return route.fulfill({ json: { assignments: [{ assignmentId: T3, submittedAt, afterDeadline: true }] } });
      }
      if (path === "/api/v1/notifications/returned-for-revision") {
        return route.fulfill({ json: { notifications: [{
          id: "00000000-0000-4000-8000-000000001711", targetId: T3, documentId: "izmisljeni-rad-3",
          comment: "Dopunite uvod.", revisionDueAt: "2026-11-07T13:25:00.000Z",
          createdAt: "2026-11-04T09:00:00.000Z", readAt: null,
        }], nextBefore: null } });
      }
      const result = server.answer("student", request.method(), path);
      if (result !== "hang") return route.fulfill(result);
    });
    await page.goto("/aplikacija/student/moji-zadaci");
    // The page opens on the returned work: beside the list on a computer, under its row on a phone.
    const next = page.locator("[data-next-step]");
    const row = page.locator(`#mz-${T3}`);
    const task = page.getByRole("region", { name: "Odabrani zadatak" });
    const revise = page.getByRole("link", { name: /^Nastavi doradu: / });
    await expect(next).toHaveAttribute("data-next-step", "dorada");
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(row).toContainText("Na doradi");
    await expect(revise).toHaveCount(1);
    await expect(revise).toBeVisible();
    await expect(revise).toHaveAttribute("href", work);
    await expect(task).toContainText("rok za doradu, subota, 7. 11. u 14:25");
    const previous = task.getByRole("link", { name: /Prethodna predaja/ });
    await expect(previous).toBeVisible();
    await expect(previous).toHaveAttribute("href", receipt);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

    // Keep the notification. A newer submission alone must close the revision.
    submittedAt = "2026-11-05T10:00:00.000000Z";
    await page.reload();
    if (width === 390) {
      // Only a pending revision opens automatically. Choose a remaining task after resubmission.
      const remaining = page.locator('button[id^="mz-"][aria-expanded]').first();
      await expect(remaining).toHaveAttribute("aria-expanded", "false");
      await expect(task).toHaveCount(0);
      await remaining.click();
    }
    await expect(next).toBeVisible();
    await expect(next).not.toHaveAttribute("data-next-step", "dorada");
    await expect(row).toHaveCount(0);
    await page.getByRole("group", { name: "Prikaz zadataka" }).getByRole("button", { name: /^Predano/ }).click();
    await expect(row).toContainText("Predano");
    if (width === 390) await row.click();
    await expect(task.getByRole("link", { name: /^Otvori potvrdu: / })).toHaveAttribute("href", receipt);
    await expect(revise).toHaveCount(0);
    await expect(previous).toHaveCount(0);
  });
}
