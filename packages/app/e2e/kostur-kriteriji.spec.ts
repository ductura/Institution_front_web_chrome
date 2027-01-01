// E07: on an empty work "Kostur novog rada" proposes the parts, names the assignment's criteria, inserts only after the
// confirmation (the criteria as bracketed questions) and is taken back by one undo. Invented work and criteria only.
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const levels = [1, 2, 3].map((n) => ({ label: `Razina ${n}`, descriptor: `Ogledni opis ${n}.` }));
const work = SCREENS.find(({ name }) => name === "student: rad")!;

for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]] as const) {
  test(`the skeleton dialog at ${width}px`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: Math.max(width, 820), height });
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path.endsWith("/rubric")) return route.fulfill({ json: { version: 1, criteria: [
        { id: "c1", title: "Jasnoća istraživačkog pitanja", levels: levels },
        { id: "c2", title: "Uporaba literature", levels: levels },
      ] } });
      const response = fake.answer("student", request.method(), path, request.postData());
      if (response !== "hang") return route.fulfill(response);
    });
    await page.goto(`/aplikacija${work.path}`);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await sheet.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
    await page.getByRole("button", { name: "Umetni", exact: true }).click();
    await page.getByText("Kostur novog rada…", { exact: true }).click();
    // The phone's tool row has no "Umetni": the open dialog is narrowed to check how it lays out there.
    await page.setViewportSize({ width, height });
    const dialog = page.getByRole("dialog", { name: "Kostur novog rada" });
    await expect(dialog.getByText("Jasnoća istraživačkog pitanja")).toBeVisible();
    if (process.env.SNIMKE) for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await page.screenshot({ path: `${process.env.SNIMKE}/kostur-${width}-${theme}.png` });
    }
    await axe(page, info, `kostur-${width}`);
    await dialog.getByRole("button", { name: "Umetni kostur" }).press("Enter");
    await expect(sheet).toContainText("[Naslov rada]");
    const question = sheet.getByText("[Pitanje iz rubrike „Uporaba literature”", { exact: false });
    await expect(question).toBeVisible();
    if (process.env.SNIMKE) {
      await question.scrollIntoViewIfNeeded();
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await page.screenshot({ path: `${process.env.SNIMKE}/rad-${width}-${theme}.png` });
      }
    }
    await sheet.press("Control+z");
    await expect(sheet).not.toContainText("[Naslov rada]");
  });
}

// EF-223: the technical report template puts the four sections with hints into the empty work.
test("the technical report template", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const response = fake.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    if (response !== "hang") return route.fulfill(response);
  });
  await page.goto(`/aplikacija${work.path}`);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await sheet.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await page.getByRole("button", { name: "Umetni", exact: true }).click();
  await page.getByText("Kostur novog rada…", { exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Kostur novog rada" });
  await dialog.getByRole("radio", { name: "Tehnički izvještaj" }).check();
  if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/predlozak-tehnickog-izvjestaja.png` });
  await dialog.getByRole("button", { name: "Umetni kostur" }).click();
  for (const title of ["Problem", "Rješenje", "Provjera", "Ograničenja"]) await expect(sheet.getByRole("heading", { name: title })).toBeVisible();
});
