// ED-POB-156: the reporting checklists beside the text. Invented work, invented server.
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const SHOTS = process.env.SNIMKE;

async function open(page: Page, width: number) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const response = fake.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    return response === "hang" ? undefined : route.fulfill(response);
  });
  await page.goto(`/aplikacija${work.path}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  // The cursor stands in a paragraph of the work, as when the student reads it.
  await page.locator(".ProseMirror p").filter({ hasText: /\S{3,}/ }).first().click();
  if (width === 820) await page.getByRole("button", { name: "Sadržaj i alati" }).click();
  if (width === 390) await page.locator('[data-dock="contents"]').click();
  // On a phone the parts of the panel are a page behind their row.
  if (width === 390) await page.locator("[data-rail-open=\"structure\"]").click();
  const section = page.locator('details[data-rail-section="requirements"]');
  await section.evaluate((node) => { for (let at: Element | null = node; at; at = at.parentElement) if (at instanceof HTMLDetailsElement) at.open = true; });
  await section.getByRole("button", { name: "Kontrolne liste za medicinske radove" }).click();
  return section.locator("[data-checklists]");
}

for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]] as const) {
  test(`a checklist item is linked to a paragraph at ${width}px`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    const panel = await open(page, width);
    await expect(panel.getByText("Nepovezano: 30 od 30")).toBeVisible();
    await panel.getByRole("button", { name: "Poveži stavku „Naslov i sažetak” s odlomkom u kojem je kursor" }).press("Enter");
    await expect(panel.getByText("Nepovezano: 29 od 30")).toBeVisible();
    await panel.getByLabel("Popis").scrollIntoViewIfNeeded();
    if (SHOTS) for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await page.screenshot({ path: `${SHOTS}/liste-${width}-${theme}.png` });
    }
    await axe(page, info, `liste-${width}`);
    await panel.getByRole("button", { name: /^Idi na odlomak stavke/ }).click();
    await expect(page.locator(".ProseMirror").first()).toBeFocused();
  });
}
