// IDE-B11: moving a hint by typing must not replace its button in the contextual panel.
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";
import { startWithEditorPanel } from "./open-editor-panel";

test.use({ viewport: { width: 1440, height: 900 } });

test("keeps the chapter hint button while typing and jumps to the updated position", async ({ page, context }) => {
  await startWithEditorPanel(page);
  await page.addInitScript(() => {
    localStorage.setItem("ductura.editor.panel-layouts", JSON.stringify({ right: { layout: "b", mobile: "same" } }));
  });
  const { editor } = await openClipboardWork(page, context, [{
    type: "paragraph", id: "eeeeeeee-eeee-4eee-8eee-000000000001",
    children: [{ type: "text", text: "Vidi XYZ u tekstu.", marks: [] }],
  }]);
  const heading = page.locator("[data-context-heading]");
  await expect(heading).toBeVisible();
  const back = heading.getByRole("button", { name: /Uz tekst/ });
  if (await back.isVisible()) await back.click();
  const hint = page.locator('[data-panel-content] button[title="Idi na mjesto u tekstu"]').filter({ hasText: "Kratica bez punog naziva" });
  await expect(hint).toBeVisible();
  const original = await hint.elementHandle();
  await editor.locator(":scope > p").first().click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.type("Primjer unosa ");
  await expect(editor).toContainText("Primjer unosa Vidi XYZ");
  await hint.click();
  await expect.poll(() => editor.evaluate(el => {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !el.contains(selection.anchorNode)) return "";
    const range = selection.getRangeAt(0).cloneRange();
    range.setStart(el, 0);
    return range.toString();
  })).toBe("Primjer unosa Vidi X");
  expect(await hint.evaluate((el, initial) => el === initial, original)).toBe(true);
});
