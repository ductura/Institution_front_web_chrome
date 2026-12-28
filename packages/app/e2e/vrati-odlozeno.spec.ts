// ED-POB-84: two paragraphs set aside come back as two paragraphs, and "Poništi" after "Vrati u tekst" puts them back on
// the list. Invented texts and the shared invented server.
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const FIRST = "Ogledni mlin melje samo kad potok nabuja.";
const SECOND = "Oznaka <b>brašno</b> stoji doslovno.";

test("Vrati u tekst gives both paragraphs back, and Poništi returns them to Odloženo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData() ?? null);
    if (response !== "hang") return route.fulfill(response);
  });
  await page.goto(`/aplikacija${work.path}`);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type(FIRST);
  await page.keyboard.press("Enter");
  await page.keyboard.type(SECOND);
  const first = sheet.locator("p").filter({ hasText: FIRST });
  const second = sheet.locator("p").filter({ hasText: SECOND });
  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Shift+Home");

  const part = page.locator('[data-rail-section="stash"]');
  // The list stands inside a closed group of the left panel; both are opened as a click on them would.
  await part.evaluate((element) => { for (let at = element.closest("details"); at; at = at.parentElement?.closest("details") ?? null) at.open = true; });
  await part.getByRole("button", { name: "Odloži označeni tekst" }).click();
  await expect(first).toHaveCount(0);
  await expect(second).toHaveCount(0);

  const back = part.getByRole("button", { name: "Vrati u tekst" });
  await back.click();
  await expect(first).toHaveText(FIRST);
  await expect(second).toHaveText(SECOND);
  await expect(back).toHaveCount(0);

  const bar = page.getByRole("toolbar");
  await bar.getByRole("button", { name: "Poništi", exact: true }).click();
  await expect(first).toHaveCount(0);
  await expect(back).toHaveCount(1);
  await bar.getByRole("button", { name: "Ponovi", exact: true }).click();
  await expect(first).toHaveText(FIRST);
  await expect(second).toHaveText(SECOND);
  await expect(back).toHaveCount(0);
});
