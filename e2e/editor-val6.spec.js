// WEB-6G: PLAN-MIGRACIJE.md, Val 6, “Što Daniel klikne” 1–4.
// Start the seeded Institution_server stack and pnpm next:dev as for editor-val1.
// Only the right panel's layouts and focus mode are left: the rest is covered on the shipped app (docs/nalazi/arh-g5-naslijede.md).
// With DUCTURA_STOG=1, run pnpm test:functional --project=chromium e2e/editor-val6.spec.js.
import { expect, test as base } from '@playwright/test';
import { axe } from './support/axe.js';

const WEB = process.env.DUCTURA_STOG_WEB ?? 'http://localhost:3000';
const OIDC = process.env.DUCTURA_STOG_OIDC ?? 'http://localhost:8090';
const TITLE = 'Seminarski rad: kućno kompostiranje';
const RAIL = 'Struktura rada';
const PANEL = 'Bočni panel';
const HEIGHT = 900;

const editorOf = (page) => page.getByRole('textbox', { name: 'Tekst rada', exact: true });
const sheetOf = (page) => page.getByRole('article', { name: 'Tekst rada', exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });

const test = base.extend({
  workUrl: async ({ page }, use) => {
    // Local fixture account from the server seed. The callback may land on :4000 or :8000.
    await page.goto(`${WEB}/api/v1/auth/login?returnTo=%2F`);
    await expect(page).toHaveURL((url) => url.origin === new URL(OIDC).origin);
    await page.locator('button[name="account"][value="demo-student"]').click();
    await page.waitForURL((url) => url.origin !== new URL(OIDC).origin && !url.pathname.endsWith('/auth/callback'));
    const response = await page.request.get(`${WEB}/api/v1/student/assignments`);
    expect(response.status(), 'GET /api/v1/student/assignments').toBe(200);
    const { courses } = await response.json();
    const assignment = courses.flatMap(({ assignments }) => assignments).find(({ title }) => title === TITLE);
    expect(assignment, `Zadatak iz seeda: ${TITLE}`).toBeTruthy();
    await use(`${WEB}/rad/${encodeURIComponent(assignment.id)}`);
  },
});

async function openWork(page, url) {
  await page.goto(url);
  await expect(editorOf(page)).toHaveAttribute('aria-readonly', 'false');
}

async function openDrawer(page, name) {
  await button(page, name).click();
  const drawer = dialog(page, name);
  await expect(drawer).toBeVisible();
  return drawer;
}

async function selectLayout(page, panel, name, layout) {
  // STUD-2: on the left the settings sit in the menu that the last row "Prikaz" opens.
  const view = panel.locator('details[data-rail-view]');
  if (await view.count() && !(await view.evaluate((d) => d.open))) await view.locator('> summary').click();
  await button(panel, name).click();
  const settings = dialog(page, name);
  const option = settings.getByRole('group', { name: 'Raspored', exact: true })
    .getByRole('button', { name: layout });
  await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await button(settings, 'Gotovo').click();
  await expect(settings).toBeHidden();
}

if (process.env.DUCTURA_STOG === '1') {
  test.describe('editor, val 6 na lokalnom stogu', () => {
    test('2. Rasporedi A/B/C, lokalni odabir i donja ladica C', async ({ page, workUrl }) => {
      await page.setViewportSize({ width: 1440, height: HEIGHT });
      await openWork(page, workUrl);
      const left = page.getByRole('complementary', { name: RAIL, exact: true });
      const right = page.getByRole('complementary', { name: PANEL, exact: true });
      await expect(left).toHaveCSS('width', '288px');
      await expect(left.getByText('Popis', { exact: true })).toBeVisible();
      await expect(right.getByRole('tab', { name: 'Izvori', exact: true })).toBeVisible();

      await selectLayout(page, left, 'Prilagodi panel', /^Kartice/);
      await expect(left.getByRole('tab', { name: 'Struktura', exact: true })).toBeVisible();
      await selectLayout(page, left, 'Prilagodi panel', /^Dvije razine/);
      await expect(left.getByText('Dvije razine', { exact: true })).toBeVisible();
      await expect(left.getByRole('tablist')).toBeHidden();

      await selectLayout(page, right, 'Prilagodi desni panel', /^Uz tekst/);
      await expect(right.getByRole('heading', { name: 'Komentari ovdje', exact: true })).toBeVisible();
      await selectLayout(page, right, 'Prilagodi desni panel', /^Ikone uz rub/);
      await button(right, 'Mentor').click();
      await expect(button(right, 'Mentor')).toHaveAttribute('aria-pressed', 'true');
      await expect(right.getByRole('heading', { name: 'Mentor', exact: true })).toBeVisible();

      await openWork(page, workUrl);
      await expect(left.getByText('Dvije razine', { exact: true })).toBeVisible();
      await expect(button(right, 'Mentor')).toBeVisible();
      await page.setViewportSize({ width: 1050, height: HEIGHT });
      const bottom = await openDrawer(page, PANEL);
      await expect(bottom).toHaveCSS('height', `${HEIGHT * 0.76}px`);
      await expect.poll(async () => (await bottom.boundingBox())?.y).toBeCloseTo(HEIGHT * 0.24, 0);
      await axe(page);
      await page.keyboard.press('Escape');
      await expect(bottom).toBeHidden();
    });

    test('2. Način fokusa', async ({ page, workUrl }) => {
      await page.setViewportSize({ width: 1440, height: HEIGHT });
      await openWork(page, workUrl);
      const enter = button(page, 'Način fokusa');
      const exit = button(page, 'Izađi iz načina fokusa');
      await enter.click();
      await expect(exit).toBeFocused();
      await expect(sheetOf(page)).toBeVisible();
      await expect(page.getByRole('toolbar', { name: 'Oblikovanje teksta' })).toBeHidden();
      await expect(page.getByRole('complementary', { name: RAIL, exact: true })).toBeHidden();
      await expect(page.getByRole('complementary', { name: PANEL, exact: true })).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(enter).toBeFocused();
    });
  });
}
