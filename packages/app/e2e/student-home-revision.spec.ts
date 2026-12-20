// The same submitted assignment before and after a second submission. All data is synthetic.
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { FIKSNI_DATUM, T3 } from "../test-fakes/viz-scenariji";

const work = `/aplikacija/student/radni-prostor/${T3}`;
const receipt = `${work}/predaja/potvrda`;

for (const width of [390, 1280]) {
  test(`Moji zadaci: recommendation and row agree through revision and resubmission (${width}px)`, async ({ page }) => {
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
    const next = page.locator("[data-next-step]");
    const row = page.locator(`li[data-return-row="${T3}"]`);
    const revise = row.getByRole("link", { name: /Nastavi doradu/ });
    await expect(next.getByRole("link", { name: /Nastavi doradu/ })).toHaveAttribute("href", work);
    await expect(revise).toBeVisible();
    await expect(revise).toHaveAttribute("href", work);
    await expect(row).toContainText("14:25");
    const previous = row.getByRole("link", { name: /Prethodna predaja/ });
    await expect(previous).toBeVisible();
    await expect(previous).toHaveAttribute("href", receipt);
    await expect.poll(() => row.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

    // Keep the notification. A newer submission alone must close the revision.
    submittedAt = "2026-11-05T10:00:00.000000Z";
    await page.reload();
    await expect(next).toBeVisible();
    await expect(next).not.toHaveAttribute("data-next-step", "dorada");
    await expect(row.getByRole("link", { name: /Potvrda/ })).toHaveAttribute("href", receipt);
    await expect(revise).toHaveCount(0);
    await expect(previous).toHaveCount(0);
  });
}
