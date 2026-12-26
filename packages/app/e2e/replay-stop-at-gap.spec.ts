import { interruptedReplay, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

for (const role of ["student", "teacher"] as const) {
  test(role + " pauses at the verified continuation and resumes only once", async ({ page }) => {
    const { path } = await serveReplay(page, role, interruptedReplay("KRAJ "));
    await page.setViewportSize(role === "student" ? { width: 360, height: 800 } : { width: 1440, height: 900 });
    await page.goto(path + "?promjena=1");
    const player = page.locator("[data-rp-window]");
    const sheet = player.getByRole("document");
    const play = player.locator("[data-play]");
    const slider = player.getByLabel("Položaj u zapisu");
    await expect(sheet).toContainText("PRVO");
    await play.click();
    await expect(slider).toHaveValue("2");
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await expect(player.locator("[role=status]").filter({ hasText: "praznina u zapisu" })).toBeVisible();
    await expect(player.locator("[role=note]")).toContainText("Reprodukcija se nastavlja od provjerenog teksta");
    await expect(sheet).toContainText("NASTAVAK OBNOVLJENO");
    await expect(sheet).not.toContainText(/PRVO|KRAJ/);
    await play.click();
    await expect(slider).toHaveValue("3");
    await expect(sheet).toContainText("KRAJ NASTAVAK OBNOVLJENO");
    await expect(play).toHaveAttribute("aria-pressed", "false");
  });
}
