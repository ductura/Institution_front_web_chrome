// ED-OGL-4: the new items of the sample's Umetni palette on the local stack, as an invented student of the fake
// AAI@EduHr: Uredi tablicu, Poveznica (the Tekst field and Ukloni poveznicu), Dopuni strukturu rada and Dopuni mjesto.
// Same stack, account and seed work as e2e/val21-razlika.spec.js, so the tests exist only with DUCTURA_STOG=1:
//
//   DUCTURA_STOG=1 pnpm exec playwright test --project=chromium e2e/editor-umetni-ogl.spec.js
//
// Texts are those of packages/app (host/editor/table, link, skeleton, marks). Only invented texts.
import { expect, test } from '@playwright/test';
import { app, webOrigin } from './sistem/stog';
import { dismissGuide, openDemoAssignment, signInThroughPreloader } from './sistem/student';

const editorOf = (page) => page.getByRole('textbox', { name: 'Tekst rada', exact: true });
const toolbarOf = (page) => page.getByRole('toolbar', { name: 'Oblikovanje teksta' });

/** Umetni is the sample's palette dialog: its commands are buttons. */
async function chooseInsert(page, item) {
  await toolbarOf(page).getByRole('button', { name: 'Umetni', exact: true }).click();
  await page.getByRole('dialog', { name: 'Umetni', exact: true }).getByRole('button', { name: item }).click();
}

/** Starts a fresh paragraph at the end of the work and types invented text into it. */
async function typeParagraph(page, text) {
  await editorOf(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.insertText(text);
}

if (process.env.DUCTURA_STOG === '1') {
  test.use({ baseURL: webOrigin });

  test.describe('editor, Umetni po oglednom radu (ED-OGL-4)', () => {
    test.beforeEach(async ({ page }) => {
      await signInThroughPreloader(page, 'demo-student');
      const { assignmentId } = await openDemoAssignment(page);
      await page.goto(app(`/student/radni-prostor/${assignmentId}`));
      await expect(editorOf(page)).toHaveAttribute('aria-readonly', 'false', { timeout: 30_000 });
      await dismissGuide(page);
    });

    test('Uredi tablicu mijenja broj redaka i stupaca tablice u kojoj je kursor', async ({ page }) => {
      await typeParagraph(page, 'Ogledni odlomak prije tablice');
      await chooseInsert(page, /^Tablica/);
      const insert = page.getByRole('dialog', { name: 'Tablica', exact: true });
      await insert.locator('[data-square="2,2"]').click();
      await expect(insert).toHaveCount(0);
      const table = editorOf(page).locator('table').last();
      await expect(table.locator('th').first()).toBeFocused();
      await expect(table.locator('tr').first().locator('th, td')).toHaveCount(2);
      await expect(table.locator('tr')).toHaveCount(2);

      await table.locator('td, th').first().click();
      await chooseInsert(page, /^Uredi tablicu/);
      const edit = page.getByRole('dialog', { name: 'Uredi tablicu', exact: true });
      await edit.getByRole('button', { name: 'Dodaj redak ispod' }).click();
      await expect(edit).toBeHidden();
      await expect(table.locator('tr')).toHaveCount(3);
      await table.locator('td, th').first().click();
      await chooseInsert(page, /^Uredi tablicu/);
      await page.getByRole('dialog', { name: 'Uredi tablicu', exact: true }).getByRole('button', { name: 'Dodaj stupac desno' }).click();
      await expect(table.locator('tr').first().locator('th, td')).toHaveCount(3);
    });

    test('Poveznica: polje Tekst i Ukloni poveznicu zadržava tekst', async ({ page }) => {
      await typeParagraph(page, 'Ogledni odlomak s poveznicom');
      // Nothing is selected, so the dialog asks for the text of the link as well.
      await chooseInsert(page, /^Poveznica/);
      const dialog = page.getByRole('dialog', { name: 'Poveznica', exact: true });
      await dialog.getByLabel('Tekst', { exact: true }).fill('ogledna stranica');
      await dialog.getByLabel('Poveznica', { exact: true }).fill('https://primjer.hr/stranica');
      await dialog.getByRole('button', { name: 'Umetni', exact: true }).click();
      await expect(dialog).toBeHidden();
      const link = editorOf(page).locator('a', { hasText: 'ogledna stranica' });
      await expect(link).toHaveAttribute('href', 'https://primjer.hr/stranica');

      // With the caret in the link the dialog offers to take it off and keep the text.
      await link.click();
      await chooseInsert(page, /^Poveznica/);
      await dialog.getByRole('button', { name: 'Ukloni poveznicu', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(editorOf(page).locator('a', { hasText: 'ogledna stranica' })).toHaveCount(0);
      await expect(editorOf(page).getByText('ogledna stranica')).toBeVisible();
    });

    test('Dopuni strukturu rada dodaje samo naslove koji nedostaju i ne dira tekst', async ({ page }) => {
      const text = 'Ogledni odlomak koji ostaje na mjestu';
      await typeParagraph(page, text);
      await chooseInsert(page, /^Dopuni strukturu rada/);
      const dialog = page.getByRole('dialog', { name: 'Struktura rada', exact: true });
      const boxes = dialog.getByRole('checkbox');
      await expect(boxes.first()).toBeChecked();
      const headings = editorOf(page).getByRole('heading');
      const before = await headings.count();
      const offered = await boxes.count();
      await dialog.getByRole('button', { name: 'Dodaj odabrano', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(headings).toHaveCount(before + offered);
      await expect(editorOf(page).getByText(text, { exact: true })).toBeVisible();

      // A second run has nothing left to add.
      await chooseInsert(page, /^Dopuni strukturu rada/);
      await expect(dialog.getByText('Rad već ima sve naslove kostura.')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Dodaj odabrano', exact: true })).toBeDisabled();
    });

    test('Dopuni mjesto zamjenjuje oznaku [?] upisanim tekstom', async ({ page }) => {
      await typeParagraph(page, 'Ogledna tvrdnja treba izvor');
      await chooseInsert(page, 'Za provjeru');
      await expect(editorOf(page)).toContainText('[?]');

      await chooseInsert(page, 'Dopuni mjesto');
      const dialog = page.getByRole('dialog', { name: 'Dopuni mjesto', exact: true });
      await expect(dialog.getByRole('button', { name: 'Potvrdi', exact: true })).toBeDisabled();
      await dialog.getByLabel('Što dolazi na označeno mjesto?').fill('(Ogledni autor, 2020)');
      await dialog.getByRole('button', { name: 'Potvrdi', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(editorOf(page)).toContainText('(Ogledni autor, 2020)');
      await expect(editorOf(page)).not.toContainText('[?]');
    });
  });
}
