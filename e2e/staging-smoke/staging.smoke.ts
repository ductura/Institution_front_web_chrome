// STG-SMOKE: a read-only smoke of the staging after a deploy, started by hand
// (workflow staging-smoke.yml). It checks the server through the web app's
// /api/v1 proxy, signs in with the staging's invented demo accounts and opens
// the main pages of a student, a teacher and an institution administrator
// without console errors. It never writes: the guard of staging.ts aborts
// every request that could change state, except the sign-in button and the
// sign-out at the end of each signed-in test (afterEach, so it runs when the
// test fails too).
import { test as base, expect } from '@playwright/test';

import { appBase, collectErrors, demoInstitutionSlug, expectSession, guardWrites, openPage, signIn, signOut, webOrigin, type DemoAccount, type Role } from './staging';
import { checkStudentReplay, readStudentReplayWork } from './student-replay';

const test = base.extend<{ guard: Awaited<ReturnType<typeof guardWrites>> }>({
  // Every test runs behind the write guard, and the guard's record is checked after it.
  guard: [async ({ context }, use) => {
    const guard = await guardWrites(context);
    await use(guard);
    guard.expectNoWrites();
  }, { auto: true }],
});

test('server answers through the web app: health and ready', async ({ request }) => {
  // Render may wake the server from sleep, so the first answer can take a while.
  await expect
    .poll(async () => (await request.get('/api/v1/health').catch(() => null))?.status() ?? 0, { timeout: 120_000, intervals: [2_000, 5_000, 10_000], message: 'GET /api/v1/health' })
    .toBe(200);
  const ready = await request.get('/api/v1/ready');
  expect(ready.status(), 'GET /api/v1/ready').toBe(200);
});

test('status page of the app opens without console errors', async ({ page }) => {
  const errors = collectErrors(page);
  await openPage(page, `${appBase}/stanje`);
  errors.expectNone(`${appBase}/stanje`);
});

const roles: { account: DemoAccount; role: Role; pages: string[] }[] = [
  { account: 'demo-student', role: 'student', pages: [`${appBase}/fakultet/${demoInstitutionSlug}/student/moji-zadaci`] },
  { account: 'demo-teacher', role: 'teacher', pages: [`${appBase}/fakultet/${demoInstitutionSlug}/nastavnik/moji-kolegiji`, `${appBase}/nastavnik/moji-kolegiji`] },
  { account: 'demo-operater', role: 'institution_admin', pages: [`${appBase}/ustanova/pregled`, `${appBase}/ustanova/kolegiji`] },
];

test.describe('signed in', () => {
  // Every demo session the smoke opens is closed again, also after a failure.
  test.afterEach(async ({ page }) => {
    await signOut(page);
  });

  for (const { account, role, pages } of roles) {
    test(`${role} (${account}) signs in and the main pages open without console errors`, async ({ page }) => {
      await signIn(page, account);
      await expectSession(page, role);
      for (const path of pages) {
        // Each page is judged on its own load: errors are collected from here on.
        const errors = collectErrors(page);
        await openPage(page, path);
        errors.expectNone(path);
      }
    });
  }

  test('demo-student opens the replay of an existing text work and refreshes it', async ({ page, guard }) => {
    await signIn(page, 'demo-student');
    await expectSession(page, 'student', true);
    const work = await readStudentReplayWork(page);
    test.skip(work === null, 'Nema odgovarajućeg objavljenog oglednog rada.');
    if (work === null) return;
    guard.allowStudentReplay(work.documentId);
    const kind = await checkStudentReplay(page, webOrigin, work, appBase);
    console.log(kind === 'empty' ? 'Provjeren prikaz praznog zapisa.' : 'Provjeren prikaz zapisa sa sesijama.');
  });
});
