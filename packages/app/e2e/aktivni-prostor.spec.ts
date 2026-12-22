// ARH-B3: a person with two roles sees the switch of the active space in the
// avatar menu; choosing the other space changes the menu and the start page.
import { expect, test, type Page } from "@playwright/test";

import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { openAccountMenu } from "./rail-izbornik";
import { generatedServer } from "./viz/server";

const SHOTS = "../../docs/snimke/arh-b3";

async function openAsTeacherAndStudent(page: Page, path: string) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    // The fake server answers per role; the page decides which side is asked.
    const acting = page.url().includes("/student/") ? "student" : "teacher";
    const result = server.answer(acting, request.method(), pathname, request.postData());
    if (result === "hang") return undefined;
    if (pathname === "/api/v1/me" && result.status === 200 && typeof result.body === "string") {
      return route.fulfill({ ...result, body: JSON.stringify({ ...JSON.parse(result.body), roles: ["teacher", "student"] }) });
    }
    return route.fulfill(result);
  });
  await page.goto(`/aplikacija${path}`);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main").first()).toBeVisible();
}

test("two roles: the switch changes the active space and its menu", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAsTeacherAndStudent(page, "/nastavnik/moji-kolegiji");
  await openAccountMenu(page);
  const group = page.getByRole("group", { name: "Aktivni prostor" });
  await expect(group.getByRole("button", { name: "Nastavnik" })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: `${SHOTS}/prekidac-nastavnik.png` });
  await group.getByRole("button", { name: "Student" }).click();
  await expect(page).toHaveURL(/\/student\/moji-zadaci$/);
  await openAccountMenu(page);
  await expect(page.getByRole("group", { name: "Aktivni prostor" }).getByRole("button", { name: "Student" })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: `${SHOTS}/prekidac-student.png` });
});
