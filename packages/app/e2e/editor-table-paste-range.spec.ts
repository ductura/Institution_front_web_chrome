import { openClipboardWork, putOnClipboard } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

test("ED-POB-86: cancelling leaves B3 intact, accepting expands the table in one recorded paste through undo and redo", async ({ page, context }) => {
  test.setTimeout(120_000);
  const { editor, seen, stored, replayed } = await openClipboardWork(page, context);
  const initial = stored();
  const table = editor.locator('[data-atom="table"]').first();
  const cell = table.locator('[data-row="2"][data-col="1"]');
  const third = table.locator('[data-row="2"][data-col]');
  const fourth = table.locator('[data-row="3"][data-col]');
  const changes = () => seen.filter((event) => event.json.includes('"rows"'));
  const paste = async (accept: boolean) => {
    await cell.click();
    await putOnClipboard(page, 'UzorakA\t"Raspon\nuzorka"\t12,5\r\nDrugi\t\t14,2\r\n');
    const response = page.waitForEvent("dialog", { timeout: 10_000 }).then(async (dialog) => {
      const beforeDecision = stored();
      const recorded = changes().length;
      if (accept) await dialog.accept();
      else await dialog.dismiss();
      expect(beforeDecision).toBe(initial);
      expect(recorded).toBe(0);
      return dialog;
    });
    const [dialog] = await Promise.all([response, page.keyboard.press("Control+v")]);
    expect(dialog.type()).toBe("confirm");
    expect(dialog.message()).toContain("zamijeniti");
  };
  const original = async () => {
    await expect(third).toHaveText(["Drugi Grad", "340", "9 %"]);
    await expect(fourth).toHaveCount(0);
    await expect(table.locator('[data-col="3"]')).toHaveCount(0);
    expect(stored()).toBe(initial);
  };

  await paste(false);
  await original();
  expect(changes()).toEqual([]);

  const expanded = async () => {
    await expect(third).toHaveText(["Drugi Grad", "UzorakA", "Raspon uzorka", "12,5"]);
    await expect(fourth).toHaveText(["", "Drugi", "", "14,2"]);
  };
  await paste(true);
  await expanded();
  await expect(cell).toBeFocused();
  await expect.poll(() => changes().map((event) => event.source), { timeout: 30_000 }).toEqual(["paste"]);
  expect(changes()[0]!.external).toBe("other");
  expect(changes()[0]!.json).toContain("UzorakA");
  const accepted = stored();
  expect(accepted).toContain("UzorakA");
  expect(await replayed()).toBe(accepted);

  await page.keyboard.press("Control+z");
  await expect.poll(() => changes().map((event) => event.source), { timeout: 30_000 }).toEqual(["paste", "unattributed"]);
  await original();
  expect(await replayed()).toBe(initial);

  // History restores the whole rectangle without claiming a second clipboard event.
  await page.keyboard.press("Control+y");
  await expanded();
  await expect.poll(() => changes().map(event => event.source), { timeout: 30_000 })
    .toEqual(["paste", "unattributed", "unattributed"]);
  expect(changes().map(event => event.external)).toStrictEqual(["other", undefined, undefined]);
  expect(stored()).toBe(accepted);
  expect(await replayed()).toBe(accepted);
});
