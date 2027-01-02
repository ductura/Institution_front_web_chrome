import { expect, test, type Page } from '@playwright/test';

import { app, appBase, demoStudentHome, demoTeacherHome, webOrigin } from './stog';
import { describePageOnFailure, expectDemoSession, signInThroughPreloader, type SeedAccount } from './student';

// QA-NAV-KLIK (Ductus#2063, 30. 11.): every navigation item a student, a teacher and a signed-out
// visitor can click leads where it says, on a desktop and on a phone width. The expected
// destinations were written down before the items were clicked, and they live in the tables below:
// a new item or a changed destination is one row. The browser's settled address and the page's
// heading are checked, not the HTTP status: an address without a page also answers 200 and only
// then sends a signed-out visitor to sign-in. Items whose destination the owner has not decided yet
// (the public help, contact, privacy, terms and downloads pages) are not listed here.

describePageOnFailure();

/**
 * more: the place sits in the rail's group "Ostalo", which swaps the main places out while it is open (Daniel 3. 12., O3).
 * account: the place sits in the avatar's account menu (VIZ-TRAKA-VAL-A).
 */
type Row = { readonly link: string; readonly path: string | RegExp; readonly heading: string | RegExp; readonly more?: true; readonly account?: true };

const DESKTOP = { width: 1366, height: 900 };
const PHONE = { width: 390, height: 844 };
const OPEN_MS = 30_000;

/** The shell's own items, the same for both roles: the footer of the side navigation and the account place. */
const SHELL: readonly Row[] = [
  { link: 'Kako Ductura radi', path: app('/kako-radi'), heading: 'Kako Ductura radi', account: true },
  { link: 'Izjava o pristupačnosti', path: app('/pristupacnost'), heading: 'Izjava o pristupačnosti', account: true },
  { link: 'Moj profil', path: app('/profil'), heading: 'Postavke profila', account: true },
];

const ROLES: readonly { readonly name: string; readonly sessionRole: 'student' | 'teacher'; readonly account: SeedAccount; readonly home: string; readonly rows: readonly Row[] }[] = [
  {
    name: 'student',
    sessionRole: 'student',
    account: 'demo-student',
    home: demoStudentHome,
    rows: [
      { link: 'Moji zadaci', path: demoStudentHome, heading: 'Moji zadaci' },
      { link: 'Moji kolegiji', path: app('/student/moji-kolegiji'), heading: 'Moji kolegiji' },
      { link: 'Moji radovi', path: app('/student/moji-radovi'), heading: 'Moji radovi' },
      // "Radni prostor" groups the actions. "Nastavi pisati" opens the student's current work.
      { link: 'Nastavi pisati', path: new RegExp(`^${appBase}/student/nastavi-pisati(/[^/]+)?$`), heading: /\S/ },
      { link: 'Upis u kolegij', path: app('/student/upis-u-kolegij'), heading: 'Upiši kolegij', more: true },
      { link: 'Upitnici', path: app('/student/upitnici'), heading: 'Upitnici', more: true },
      { link: 'Gradivo za kodiranje', path: app('/student/gradivo-za-kodiranje'), heading: 'Gradivo za kodiranje', more: true },
      { link: 'Izvoz kodiranja', path: app('/student/izvoz-kodiranja'), heading: 'Izvoz kodiranja', more: true },
      { link: 'Dnevnik prakse', path: app('/student/dnevnik-prakse'), heading: 'Dnevnik prakse', more: true },
      ...SHELL,
    ],
  },
  {
    name: 'nastavnik',
    sessionRole: 'teacher',
    account: 'demo-teacher',
    home: demoTeacherHome,
    rows: [
      { link: 'Moji kolegiji', path: demoTeacherHome, heading: 'Moji kolegiji' },
      { link: 'Brz put', path: app('/nastavnik/brz-put'), heading: 'Brz put' },
      { link: 'Radovi uz mentora', path: app('/nastavnik/radovi-uz-mentora'), heading: 'Radovi uz mentora' },
      { link: 'Zbirni', path: app('/nastavnik/zbirni-pregled'), heading: 'Zbirni pregled' },
      ...SHELL,
    ],
  },
];

/** The public home page: the section links of its header (desktop only) and the pages of its footer. */
const LANDING_SECTIONS: readonly { readonly link: string; readonly id: string }[] = [
  { link: 'Kako radi', id: 'kako' },
  { link: 'Za nastavnike', id: 'nastavnik' },
  { link: 'Privatnost', id: 'privatnost' },
  { link: 'Za ustanove', id: 'ustanove' },
];
const LANDING_FOOTER: readonly Row[] = [
  { link: 'Pristupačnost', path: '/pristupacnost', heading: 'Izjava o pristupačnosti' },
  { link: 'Stanje sustava', path: '/stanje', heading: 'Stanje sustava' },
];
const SIGN_IN_FOOTER: readonly Row[] = [
  { link: 'Pomoć', path: app('/prijava'), heading: /\S/ },
  { link: 'Pristupačnost', path: app('/pristupacnost'), heading: 'Izjava o pristupačnosti' },
  { link: 'Stanje sustava', path: app('/stanje'), heading: 'Stanje sustava' },
];

async function landsOn(page: Page, row: Row) {
  await expect(page).toHaveURL((url) => url.origin === webOrigin
    && (typeof row.path === 'string' ? url.pathname === row.path : row.path.test(url.pathname)), { timeout: OPEN_MS });
  await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(row.heading, { timeout: OPEN_MS });
}

for (const [width, viewport] of [['računalo', DESKTOP], ['mobitel', PHONE]] as const) {
  test.describe(`odredišta izbornika (${width})`, () => {
    test.use({ viewport });

    for (const role of ROLES) {
      test(`${role.name}: svaka stavka bočne navigacije vodi na svoju stranicu`, async ({ page }) => {
        await signInThroughPreloader(page, role.account);
        await expect(page).toHaveURL(`${webOrigin}${role.home}`, { timeout: OPEN_MS });
        await expectDemoSession(page, role.sessionRole);
        for (const row of role.rows) {
          await test.step(row.link, async () => {
            await page.goto(role.home);
            // The phone dock opens the account sheet. "Sve stranice" switches it to the full drawer.
            const dock = page.getByRole('navigation', { name: role.sessionRole === 'student' ? 'Studentska navigacija' : 'Nastavnička navigacija' });
            const profile = dock.getByRole('button', { name: 'Profil', exact: true });
            const allPages = page.getByRole('button', { name: 'Sve stranice', exact: true });
            const nav = page.getByRole('navigation', { name: 'Glavna navigacija' });
            const link = page.locator('aside').getByRole('link', { name: row.link, exact: true });
            // Opening and following are retried together: a click before hydration is lost, and the
            // drawer can close again while the page settles.
            await expect(async () => {
              if (viewport === PHONE) {
                const drawer = page.locator('aside[data-open="true"]').filter({ has: nav });
                if (!(await allPages.isVisible()) && (row.account || !(await drawer.count()))) {
                  await profile.click({ timeout: 2_000 });
                }
                if (!row.account && await allPages.isVisible()) await allPages.click({ timeout: 2_000 });
              }
              // VIZ-TRAKA-VAL-A: the footer links sit in the avatar menu. Daniel 3. 12. (O3): "Ostalo" swaps the
              // main places for its own and becomes "Natrag", so each place is reached from its own view.
              const group = page.locator('aside').getByRole('button', { name: 'Ostalo', exact: true });
              const back = page.locator('aside').getByRole('button', { name: 'Natrag', exact: true });
              if (row.more && await group.isVisible()) await group.click();
              if (!row.account && !row.more && await back.isVisible()) await back.click();
              // Only the account's own places open its menu: on a phone the open menu rises over the drawer's
              // places, so it is closed again for every other place.
              const avatar = page.locator('aside button:has(+ [role="group"])');
              if (viewport === DESKTOP && await avatar.isVisible() && ((await avatar.getAttribute('aria-expanded')) === 'true') !== Boolean(row.account)) await avatar.click();
              const help = page.locator('aside').getByRole('button', { name: 'Pomoć i informacije', exact: true });
              if (row.account && await help.isVisible() && (await help.getAttribute('aria-expanded')) === 'false') await help.click();
              if (row.link === 'Nastavi pisati') {
                const workspace = nav.getByRole('button', { name: 'Radni prostor', exact: true });
                if ((await workspace.getAttribute('aria-expanded', { timeout: 2_000 })) === 'false') await workspace.click();
                await expect(workspace).toHaveAttribute('aria-expanded', 'true');
              }
              await link.click({ timeout: 2_000 });
            }).toPass({ timeout: OPEN_MS });
            await landsOn(page, row);
          });
        }
      });
    }

    test('javna naslovnica: odjeljci zaglavlja i stranice podnožja', async ({ page }) => {
      await page.goto('/');
      if (viewport === DESKTOP) {
        for (const section of LANDING_SECTIONS) {
          await test.step(section.link, async () => {
            await page.getByRole('banner').getByRole('link', { name: section.link, exact: true }).click();
            await expect(page).toHaveURL(`${webOrigin}/#${section.id}`);
            await expect(page.locator(`#${section.id}`)).toBeInViewport();
          });
        }
      }
      await test.step('Prijava', async () => {
        const signIn = page.getByRole('banner').getByRole('link', { name: 'Prijava', exact: true });
        // The public link must work on the standalone host too, where /ulaz does not exist.
        // Waiting only for the final screen would also accept the old intermediate entry.
        await expect(signIn).toHaveAttribute('href', app('/prijava'));
        await signIn.click();
        await expect(page).toHaveURL((url) => url.origin === webOrigin && url.pathname === app('/prijava'), { timeout: OPEN_MS });
      });
      for (const row of LANDING_FOOTER) {
        await test.step(row.link, async () => {
          await page.goto('/');
          await page.getByRole('contentinfo').getByRole('link', { name: row.link, exact: true }).click();
          await landsOn(page, row);
        });
      }
    });

    test('ekran prijave: put na naslovnicu i podnožje', async ({ page }) => {
      await page.goto(app('/prijava'));
      await page.getByRole('banner').getByRole('link', { name: 'Na naslovnicu', exact: true }).click();
      await expect(page).toHaveURL(`${webOrigin}/`, { timeout: OPEN_MS });
      for (const row of SIGN_IN_FOOTER) {
        await test.step(row.link, async () => {
          await page.goto(app('/prijava'));
          await page.getByRole('contentinfo').getByRole('link', { name: row.link, exact: true }).click();
          await landsOn(page, row);
        });
      }
    });
  });
}
