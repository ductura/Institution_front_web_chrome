// ED-OGL-12: "/" and "@" at the start of a word open a menu you can drive with the keyboard, and Esc leaves the typed
// character in the text. Same stack, account and seed work as e2e/editor-umetni-ogl.spec.js, so the tests exist only with
// DUCTURA_STOG=1:
//
//   DUCTURA_STOG=1 pnpm exec playwright test --project=chromium e2e/editor-izbornici-ogl.spec.js
//
// Only invented texts.
import { expect, test } from '@playwright/test';
import { app, webOrigin } from './sistem/stog';
import { dismissGuide, openDemoAssignment, signInThroughPreloader } from './sistem/student';

const editorOf = (page) => page.getByRole('textbox', { name: 'Tekst rada', exact: true });

async function freshParagraph(page) {
  await editorOf(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
}

if (process.env.DUCTURA_STOG === '1') {
  test.use({ baseURL: webOrigin });

  test.describe('editor, izbornici "/" i "@" (ED-OGL-12)', () => {
    test.beforeEach(async ({ page }) => {
      await signInThroughPreloader(page, 'demo-student');
      const { assignmentId } = await openDemoAssignment(page);
      await page.goto(app(`/student/radni-prostor/${assignmentId}`));
      await expect(editorOf(page)).toHaveAttribute('aria-readonly', 'false', { timeout: 30_000 });
      await dismissGuide(page);
    });

    test('"/" na početku riječi otvara izbornik, strelice biraju, Esc ga zatvara a znak ostaje', async ({ page }) => {
      await freshParagraph(page);
      await page.keyboard.type('/');
      const list = page.getByRole('listbox');
      await expect(list).toBeVisible();
      const options = list.getByRole('option');
      expect(await options.count()).toBeGreaterThan(1);
      await page.keyboard.press('ArrowDown');
      await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('Escape');
      await expect(list).toHaveCount(0);
      await expect(editorOf(page)).toContainText('/');
    });

    test('"/" usred riječi ne otvara izbornik', async ({ page }) => {
      await freshParagraph(page);
      await page.keyboard.type('a/');
      await expect(page.getByRole('listbox')).toHaveCount(0);
    });

    test('"@" na početku riječi otvara izbornik izvora', async ({ page }) => {
      await freshParagraph(page);
      await page.keyboard.type('@');
      const sources = page.getByRole('dialog', { name: 'Izvori', exact: true });
      await expect(sources.getByRole('listbox', { name: 'Izvori', exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await expect(editorOf(page)).toContainText('@');
    });
  });
}
