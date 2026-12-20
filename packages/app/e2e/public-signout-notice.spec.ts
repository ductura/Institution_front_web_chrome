import { expect, test } from "./fixtures/test";

const PUBLIC_HOME = "/aplikacija/naslovnica";
const NOTICE = "Odjava iz AAI@EduHr nije dovršena";

// Cover each fixed-header breakpoint, including short landscape screens.
for (const [name, viewport] of [
  ["desktop", { width: 1440, height: 1000 }],
  ["tablet", { width: 900, height: 1000 }],
  ["mobile", { width: 400, height: 900 }],
  ["landscape", { width: 800, height: 480 }],
] as const) {
  test(`${name}: the sign-out notice clears the fixed header without moving the unmarked home`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto(PUBLIC_HOME);
    const hero = page.locator('section[aria-labelledby="pocetna-naslov"]');
    const notice = page.getByRole("status").filter({ hasText: NOTICE });
    await expect(hero).toBeVisible();
    await expect(notice).toHaveCount(0);
    const unmarked = await hero.boundingBox();
    expect(unmarked?.y).toBe(0);

    // Seed on the new document, so the previous page's mounting effect
    // cannot consume the one-shot marker just before the reload.
    await page.addInitScript(() => {
      if (sessionStorage.getItem("logout-notice-test-seeded")) return;
      sessionStorage.setItem("logout-notice-test-seeded", "1");
      sessionStorage.setItem("ductura:sign-out-incomplete", "1");
    });
    await page.reload();
    await expect(notice).toBeVisible();
    const headerBox = await page.getByRole("banner").boundingBox();
    const noticeBox = await notice.boundingBox();
    const heroBox = await hero.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(noticeBox).not.toBeNull();
    expect(heroBox).not.toBeNull();
    expect(noticeBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height);
    expect(noticeBox!.x).toBeGreaterThan(0);
    expect(noticeBox!.x + noticeBox!.width).toBeLessThan(viewport.width);
    expect(heroBox!.y).toBeGreaterThanOrEqual(noticeBox!.y + noticeBox!.height);
    const screenshot = testInfo.outputPath("public-signout-notice.png");
    await page.screenshot({ path: screenshot, animations: "disabled" });
    await testInfo.attach("public-signout-notice", { path: screenshot, contentType: "image/png" });

    // The marker is consumed once. An empty notice slot must leave the
    // original public-home position unchanged on the next visit.
    await page.reload();
    await expect(hero).toBeVisible();
    await expect(notice).toHaveCount(0);
    expect((await hero.boundingBox())?.y).toBe(unmarked?.y);
  });
}
