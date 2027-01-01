const { test, expect } = require('@playwright/test');
const { default: AxeBuilder } = require('@axe-core/playwright');

const openHelp = async (page, title) => {
  await page.getByRole('button', { name: 'Pomoć', exact: true }).click();
  await page.getByRole('menuitem', { name: title, exact: true }).click();
};

for (const [width, theme] of [[1250, 'dark'], [1050, 'light'], [760, 'dark'], [640, 'light']]) {
  test(`help and trigger popovers at ${width}px in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/');
    await page.locator('html').evaluate((el, value) => { el.dataset.theme = value; }, theme);
    const scan = async () => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    const help = page.getByRole('button', { name: 'Pomoć', exact: true });
    await openHelp(page, 'Pomoć u tekstu');
    await page.getByRole('button', { name: 'Mirno', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Duge rečenice' })).not.toBeChecked();
    await scan();
    await page.keyboard.press('Escape');
    await expect(help).toBeFocused();
    await page.reload();
    await page.locator('html').evaluate((el, value) => { el.dataset.theme = value; }, theme);
    await openHelp(page, 'Pomoć u tekstu');
    await expect(page.getByRole('button', { name: 'Mirno', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await openHelp(page, 'Vodič');
    const guide = page.locator('[role="dialog"][aria-labelledby="tour-title"]');
    await expect(guide).toBeVisible();
    await expect(guide).toContainText(/1 od \d+/);
    await scan();
    while (await guide.getByRole('button', { name: 'Dalje' }).count()) await guide.getByRole('button', { name: 'Dalje' }).click();
    await guide.getByRole('button', { name: 'Završi' }).click();
    await expect(guide).toHaveCount(0);
    // Closing the tour leads into the text (ED-STUD-VODIC-FOKUS), not back to Pomoć.
    await expect(page.getByRole('textbox', { name: 'Tekst rada' })).toBeFocused();
    for (const title of ['Prije prve rečenice', 'Što se bilježi']) {
      await openHelp(page, title);
      await expect(page.getByRole('dialog', { name: title })).toBeVisible();
      await scan();
      await page.keyboard.press('Escape');
    }
    const sheet = page.getByRole('textbox', { name: 'Tekst rada' });
    await expect(page.getByRole('status')).toHaveText(/Bez mreže/);
    await expect(page.getByRole('status')).not.toHaveText(/sprema se/);
    await scan();
    await page.getByRole('button', { name: 'Nastavi pisati' }).click();
    await expect(page.getByRole('button', { name: 'Nastavi pisati' })).toHaveCount(0);
    await sheet.click();
    await page.keyboard.insertText('@ča');
    await expect(page.getByRole('option', { name: 'Čavlović (2026) Ogledna literatura' })).toBeVisible();
    await scan();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { selected: true })).toContainText('str. 14');
    await page.keyboard.press('Tab');
    await expect(sheet).toHaveText('(Čavlović, 2026, 14)');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('/pog');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(sheet).toBeFocused();
    await page.keyboard.insertText('l');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('/pog');
    await page.getByRole('option', { name: /\/poglavlje/ }).click();
    await expect(sheet.locator('h2')).toHaveCount(1);
    await page.keyboard.insertText('/nav');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Umetni navod' })).toBeVisible();
    await page.getByRole('option', { name: 'Čavlović (2026) Ogledna literatura' }).click();
    await expect(sheet.locator('h2')).toHaveText('(Čavlović, 2026)');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('@');
    await expect(page.getByRole('dialog', { name: 'Izvori' })).toBeVisible();
    await page.getByRole('button', { name: 'Promijeni uređivanje' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(sheet).toHaveAttribute('contenteditable', 'false');
  });
}

test('first visit is scoped to the account and saving still works after it', async ({ page }) => {
  const visit = (account) => page.goto('/?scope=' + account.repeat(64));
  await page.setViewportSize({ width: 400, height: 740 });
  await visit('a');
  const guide = page.locator('[role="dialog"][aria-labelledby="tour-title"]');
  const help = page.getByRole('button', { name: 'Pomoć', exact: true });
  await expect(guide).toBeVisible();
  await expect(guide).toContainText(/1 od \d+/);
  expect((await new AxeBuilder({ page }).include('[aria-labelledby="tour-title"]').analyze()).violations).toEqual([]);
  await guide.getByRole('button', { name: 'Preskoči vodič' }).click();
  await expect(guide).toHaveCount(0);
  await page.getByRole('button', { name: 'Spremi', exact: true }).click();
  await expect(page.getByText('Ogledni rad je spremljen.')).toBeVisible();

  // Seen once (skipped), it does not come back by itself, but Pomoć > Vodič starts it; Esc closes it and the focus returns.
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Tekst rada' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(guide).toHaveCount(0);
  await openHelp(page, 'Vodič');
  await expect(guide).toBeVisible();
  await expect(guide).toContainText(/1 od \d+/);
  await page.keyboard.press('Escape');
  await expect(guide).toHaveCount(0);
  // Closing the tour leads into the text (ED-STUD-VODIC-FOKUS), not back to Pomoć.
  await expect(page.getByRole('textbox', { name: 'Tekst rada' })).toBeFocused();

  // Another account has not seen it: the tour comes by itself.
  await visit('b');
  await expect(guide).toBeVisible();
});
test('current-page settings still work with storage blocked', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } }));
  await page.goto('/');
  await openHelp(page, 'Pomoć u tekstu');
  await page.getByRole('button', { name: 'Sve', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Duge rečenice' })).toBeChecked();
  await page.keyboard.press('Escape');
  await openHelp(page, 'Pomoć u tekstu');
  await expect(page.getByRole('button', { name: 'Sve', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

for (const key of ['Tab', 'Shift+Tab']) {
  test(key + ' leaves the slash menu without consuming the typed command', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Nastavi pisati' }).click();
    const sheet = page.getByRole('textbox', { name: 'Tekst rada' });
    await sheet.click();
    await page.keyboard.insertText('/pog');
    await expect(page.getByRole('option', { selected: true })).toContainText('/poglavlje');
    const before = await sheet.evaluate(el => {
      el.changes = 0;
      el.editor.on('transaction', ({ transaction }) => { if (transaction.docChanged) el.changes++; });
      return el.editor.getJSON();
    });
    await page.keyboard.press(key);
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(sheet).not.toBeFocused();
    if (key === 'Shift+Tab') await expect(page.getByRole('button', { name: 'Promijeni uređivanje' })).toBeFocused();
    await expect(sheet).toHaveText('/pog');
    expect(await sheet.evaluate(el => el.editor.getJSON())).toEqual(before);
    expect(await sheet.evaluate(el => el.changes)).toBe(0);
  });
}
