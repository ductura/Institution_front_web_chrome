// IDE-B1: a cold editor must not download the detailed review before opening it.
import type { Response } from "@playwright/test";
import { ASSIGNMENT_ID } from "./a11y/fake-server";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { startWithEditorPanel } from "./open-editor-panel";
import { generatedServer } from "./viz/server";

async function containsPanel(scripts: Response[]) {
  for (const script of scripts) {
    if ((await script.body()).includes("data-review-kinds")) return true;
  }
  return false;
}

test("IDE-B1: opening Provjere loads the panel and its finding returns focus to the marked text", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const server = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/text-check-config")) {
      return route.fulfill({ json: { enabledCheckIds: ["hole"], lektaProfileId: null, citationStyle: "fpzg" } });
    }
    const result = server.answer("student", req.method(), path, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });

  // Keep the response bodies out of the report. Record requests, including ones still in flight at the click.
  const scripts: Response[] = [];
  const early = new Set<string>();
  let opening = false;
  page.on("request", (req) => {
    if (!opening && req.resourceType() === "script") early.add(req.url());
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (response.ok() && url.origin === new URL(page.url()).origin && /\.m?js$/i.test(url.pathname)) scripts.push(response);
  });
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${ASSIGNMENT_ID}`);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Probni podatak [?] za dopunu.");
  await page.getByRole("tab", { name: /Pregled/ }).click();
  await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
  const checks = page.getByRole("button", { name: "Provjere", exact: true });
  await expect(checks).toBeVisible();
  opening = true;
  await checks.click();
  const item = page.locator("li[data-finding-id]").filter({ hasText: "Probni podatak" });
  await expect(item).toBeVisible();
  await item.getByRole("button", { name: "Idi na nalaz" }).click();
  await expect(sheet).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe("[?]");
  const initial = scripts.filter((script) => early.has(script.url()));
  expect(initial.length).toBeGreaterThan(0);
  expect(await containsPanel(initial)).toBe(false);
  expect(await containsPanel(scripts.filter((script) => !early.has(script.url())))).toBe(true);
});
