// ED-NOV-01: the accessibility check lists a finding in Pregled, and "Popravi" puts it right in one step that
// is saved. The work and every word in it are invented.
import AxeBuilder from "@axe-core/playwright";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

const id = (n: number) => `eeeeeeee-eeee-4eee-8eee-${String(n).padStart(12, "0")}`;
const words = "The results of this study show that the model is not reliable for all of the cases.";
const paragraph = { type: "paragraph", id: id(1), children: [{ type: "text", text: words, marks: [] }] };

test("ED-NOV-01: an English paragraph without a language mark is listed, fixed in one step and saved", async ({ page }) => {
  test.setTimeout(120_000);
  await startWithEditorPanel(page);
  const { editor, stored } = await openClipboardWork(page, page.context(), [paragraph]);

  await page.getByRole("tab", { name: /Pregled/ }).click();
  await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
  await page.locator("[data-pregled]").getByRole("button", { name: "Provjere", exact: true }).click();
  const finding = page.getByRole("listitem").filter({ hasText: "Pristupačnost" });
  await expect(finding).toBeVisible({ timeout: 20_000 });
  await finding.scrollIntoViewIfNeeded();
  if (process.env["SHOTS"]) await page.screenshot({ path: "../../docs/snimke/pristupacnost/pregled-1440.png" });
  const axe = await new AxeBuilder({ page }).include("[data-pregled-window]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(axe.violations).toEqual([]);

  await finding.getByRole("button", { name: "Popravi" }).click();
  await expect(finding).toBeHidden();
  await expect(editor.locator('[lang="en"]')).toHaveText(words);
  await expect.poll(stored, { timeout: 20_000 }).toContain('"lang":"en"');
});
