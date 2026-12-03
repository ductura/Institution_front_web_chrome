// ED-CIJELI: screenshots of the student's editor next to the prototype (docs/prototip/editor/index.html) at the
// widths of the SPREMAN evidence (1440, 1250, 1050, 400). A tool, not a check: it runs only with SNIMKE set and
// writes the pairs to test-results/snimke. Invented assignment, invented server.
import { pathToFileURL } from "node:url";
import { join } from "node:path";

import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c53";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d43";
const PROTOTYPE = pathToFileURL(join(__dirname, "..", "..", "..", "docs", "prototip", "editor", "index.html")).href;
const OUT = join(__dirname, "..", "test-results", "snimke");

test.skip(!process.env.SNIMKE, "a screenshot tool, run with SNIMKE=1");

async function openApp(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { role: "student", institution: { displayName: "Izmišljeni fakultet" }, journalScope: "d".repeat(64), sessionTag: "izmisljena-oznaka-prijave-0301" },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [
      { id: ID, title: "Izmišljeni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.goto(`/aplikacija/rad/${ID}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

for (const width of [1440, 1250, 1050, 400]) {
  test(`${width}: prototype and app`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PROTOTYPE);
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(OUT, `${width}-prototip.png`) });
    await openApp(page);
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(OUT, `${width}-aplikacija.png`) });
  });
}
