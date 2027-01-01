// V22 (plan E10): "Zapelo je? Mali korak" under the chapter's help gives one small step on request. Invented assignment, invented server.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c22";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d22";
const OUT = process.env.SNIMKE;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "d".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
}

for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]] as const) {
  test(`a small step is given on request at ${width}px and nothing is written into the work`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await server(page);
    await page.goto(`/aplikacija/student/radni-prostor/${ID}`);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await editor.locator("h2").first().click();
    const rail = width < 1440 ? page.getByRole("dialog", { name: "Struktura rada" }) : page.locator('aside[aria-label="Struktura rada"]');
    // Narrower than the desktop, the panel is a drawer: from the dock on the phone, from the top bar on the tablet.
    if (width < 1440) await (width < 600 ? page.locator("[data-student-dock]").getByRole("button", { name: "Sadržaj", exact: true }) : page.getByRole("button", { name: "Sadržaj i alati" })).click();
    const coach = rail.locator("[data-chapter-coach]");
    await expect(coach).toHaveCount(1);
    const text = await editor.innerText();
    const open = coach.getByRole("button", { name: "Zapelo je? Mali korak" });
    await expect(open).toHaveAttribute("aria-expanded", "false");
    const card = coach.getByRole("group", { name: "Mali korak" });
    // Without a network the card cannot be fetched: a short note, the editor stays, and the next press tries again.
    await page.context().setOffline(true);
    await open.click();
    await expect(coach.getByRole("status")).toHaveText("Korak se sada ne može učitati. Provjeri vezu i pokušaj ponovno.");
    await expect(editor).toBeAttached();
    await page.context().setOffline(false);
    await open.focus();
    await page.keyboard.press("Enter");
    const first = await card.locator("p").innerText();
    expect(first.length).toBeGreaterThan(10);
    await card.getByRole("button", { name: "Drugi korak" }).click();
    await expect(card.locator("p")).not.toHaveText(first);
    expect(await editor.innerText()).toBe(text);
    if (OUT) {
      mkdirSync(OUT, { recursive: true });
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await card.scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(OUT, `korak-${width}-${theme === "light" ? "svijetla" : "tamna"}.png`) });
      }
    }
    await open.click();
    await expect(card).toHaveCount(0);
  });
}
