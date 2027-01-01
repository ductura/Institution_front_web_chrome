// ED-POB-07: with forced colours a pressed tool and the place of a comment must still be told apart. The work is invented.
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";
import { startWithEditorPanel } from "./open-editor-panel";

test.use({ viewport: { width: 1440, height: 900 } });

const paragraph = { type: "paragraph", id: "eeeeeeee-eeee-4eee-8eee-000000000001", children: [{ type: "text", text: "Ogledni odlomak o knjižnicama.", marks: [] }] };

test("ED-POB-07: a pressed tool stays visible with forced colours", async ({ page }) => {
  test.setTimeout(120_000);
  await startWithEditorPanel(page);
  const { editor } = await openClipboardWork(page, page.context(), [paragraph]);
  await editor.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+b");
  await page.emulateMedia({ forcedColors: "active" });
  const pressed = page.locator('[role="toolbar"] button[aria-pressed="true"]').first();
  const plain = page.locator('[role="toolbar"] button[aria-pressed="false"]').first();
  await expect(pressed).toBeVisible();
  const system = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement("i"));
    probe.style.cssText = "forced-color-adjust:none;background:Highlight;color:HighlightText";
    const { backgroundColor, color } = getComputedStyle(probe);
    probe.remove();
    return [backgroundColor, color];
  });
  const look = (node: Element) => [getComputedStyle(node).backgroundColor, getComputedStyle(node).color];
  // Polled, because the button reaches its colours through a short transition.
  await expect.poll(() => pressed.evaluate(look)).toEqual(system);
  expect(await plain.evaluate(look)).not.toEqual(system);
  if (process.env["SHOTS"]) await page.screenshot({ path: "../../docs/snimke/prisilne-boje/traka-1440.png", clip: { x: 260, y: 60, width: 820, height: 90 } });
});
