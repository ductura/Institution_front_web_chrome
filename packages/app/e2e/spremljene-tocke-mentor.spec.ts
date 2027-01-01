// PL-E28: the student saves a named copy and the teacher's history of the same work lists it with the same
// name and time. The copy is kept by a stand-in for work.checkpoints.post and work.versions.get; every text is invented.
import { expect, test, type Page } from "./fixtures/test";
import { openDraft } from "./fixtures/editor-draft";

type Point = { kind: "checkpoint"; revision: number; savedMinute: string; name: string };

async function keepPoints(page: Page, points: Point[]) {
  await page.route(/\/api\/v1\/works\/[^/]+\/(?:versions(?:\?.*)?|checkpoints)$/, (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const { name } = req.postDataJSON() as { name: string };
      points.push({ kind: "checkpoint", revision: 7, savedMinute: "2026-11-20T09:15:00.000Z", name });
      return route.fulfill({ json: { outcome: "saved", revision: 7 } });
    }
    return route.fulfill({ json: { versions: points, nextBeforeRevision: null } });
  });
}

for (const width of [1440, 390]) {
  test(`mentor vidi isti naziv i vrijeme spremljene kopije kao student, ${width} px`, async ({ page, browser, baseURL }) => {
    const points: Point[] = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await openDraft(page, "student");
    await keepPoints(page, points);
    const opener = page.locator('[data-rail-open="history"]');
    if (!(await opener.isVisible())) await page.getByRole("button", { name: "Sadržaj i alati" }).click();
    await opener.click();
    const own = page.getByRole("dialog", { name: "Povijest rada" });
    await own.getByLabel("Naziv kopije").fill("Prije preslagivanja");
    await own.getByRole("button", { name: "Spremi kopiju" }).press("Enter");
    const saved = own.locator('[aria-labelledby="work-history-copies"] li').filter({ hasText: "Prije preslagivanja" });
    await expect(saved).toContainText("20. 11. 2026. 10:15");

    const context = await browser.newContext({ baseURL, viewport: { width, height: 844 } });
    const teacher = await context.newPage();
    await openDraft(teacher, "teacher");
    await keepPoints(teacher, points);
    await teacher.getByRole("group", { name: "Alati za čitanje" }).getByRole("button", { name: "Povijest rada", exact: true }).click();
    const listed = teacher.getByRole("dialog", { name: "Povijest rada", exact: true }).locator("[data-saved-points]");
    await expect(listed).toContainText("Prije preslagivanja");
    await expect(listed).toContainText("20. 11. 2026. 10:15");
    await expect(listed.locator("a, button")).toHaveCount(0);
    await context.close();
  });
}
