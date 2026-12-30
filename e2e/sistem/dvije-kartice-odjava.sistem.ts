import { randomUUID } from 'node:crypto';

import { expect, test, type Page } from '@playwright/test';

import { app, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, journalHolds, openDemoWork, signInDemoStudent } from './student';
import { signInOtherStudent } from './svjez-zadatak';

// INT-20 (A10). Two tabs of one browser share the cookie, the session record and
// the origin's IndexedDB. The student writes in tab A, the sentence stays only
// on the device (the server's answer is withheld), and A signs out. Tab B, open
// on the same work, must stop showing it at once, after a reload, and when
// another student signs in there. The encrypted journal stays on the device by
// design (accessDenied.heldNote: the student can continue after signing in again).
//
// No commit reaches the server: the context aborts every evidence/commit, so the
// work's revisions stay as VS-1 expects them.

describePageOnFailure();

const COMMIT = `${webOrigin}/api/v1/evidence/commit`;
/** How long a work may take to open, as in WEB-14 (editor-val1.sistem.ts) and VS-1. */
const OPEN_MS = 30_000;

/** "Odjava" from the student's home page; the work's own sheet has no account place. */
async function signOut(page: Page) {
  // The way home and the sign-out each wait for the shipped app's answer, which on a cold local
  // stack can take longer than the default 5 s (INT-20, SKP-5), as the work's opening does.
  // VIZ-E1: the top bar's way home is the Ductura mark, named "Ductura: Moji zadaci".
  const home = page.getByRole('link', { name: 'Ductura: Moji zadaci', exact: true });
  await expect(home).toHaveAttribute('href', app('/student/moji-zadaci'), { timeout: OPEN_MS });
  await home.click();
  await expect(page).toHaveURL((url) => url.origin === webOrigin && url.pathname === app('/student/moji-zadaci'), { timeout: OPEN_MS });
  // VIZ-TRAKA-VAL-A: on a desktop the sign-out sits in the avatar menu of the rail.
  const avatar = page.locator('aside button:has(+ [role="group"])');
  if (await avatar.isVisible() && (await avatar.getAttribute('aria-expanded')) !== 'true') await avatar.click();
  await page.getByRole('button', { name: 'Odjava', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Odjava' });
  await dialog.getByRole('button', { name: /^Odjavi se/ }).first().click();
  // The page must end on the public home "/". Locally the native follow-up of the sign-out is refused by the
  // page policy and ends in net::ERR_ABORTED; the QA-ODJAVA fallback then leaves for "/" (src/client/api.ts,
  // leaveIfFollowRefused). In the A10 runs toHaveURL failed with the address from before that aborted
  // navigation although the page went on to "/" (ZEL-ODJAVA-A10), so the address is read until it is "/",
  // within the same budget.
  await expect
    .poll(() => {
      const url = new URL(page.url());
      return url.origin === webOrigin && url.pathname === '/';
    }, { message: 'nakon „Odjavi se” stranica je na javnoj početnoj /', timeout: OPEN_MS })
    .toBe(true);
  // "/" renders only for a signed-out visitor (a signed-in one is sent on), so its heading being shown, with the
  // address still "/", rules out a momentary "/" followed by a way back into the app.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: OPEN_MS });
  expect(new URL(page.url()).pathname).toBe('/');
}

test('INT-20: odjava u kartici A, kartica B ne vidi lokalni dnevnik ni opseg kartice A', async ({ browser }) => {
  const sentence = `Rečenica samo na uređaju kartice A (A10 ${randomUUID()}).`;
  const context = await browser.newContext({ baseURL: webOrigin });
  try {
    await context.route(COMMIT, (route) => route.abort());
    const tabA = await context.newPage();
    const tabB = await context.newPage();
    const editorOf = (page: Page) => page.getByRole('textbox', { name: 'Tekst rada', exact: true });

    const workPath = await test.step('A: prijava, otvaranje rada i rečenica u lokalnom dnevniku', async () => {
      await signInDemoStudent(tabA);
      const path = await openDemoWork(tabA);
      const editor = editorOf(tabA);
      // The first open of the run reads the scope, opens the work, then takes the lock and
      // opens the journal and the evidence session (EditorPageWork, LocalDocument); none of it
      // waits for a commit. On a slow machine that takes longer than the default 5 s, so the
      // budget is WEB-14's (editor-val1 openWork); the guide is closed once the sheet is writable.
      await expect(editor).toBeEditable({ timeout: OPEN_MS });
      await dismissGuide(tabA);
      await editor.click();
      await tabA.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
      await tabA.keyboard.press('Enter');
      await tabA.keyboard.insertText(sentence);
      await expect.poll(() => journalHolds(tabA, sentence), { message: 'rečenica u lokalnom dnevniku (IndexedDB)' }).toBe(true);
      return path;
    });

    await test.step('B: ista sesija prije odjave vidi isti rad', async () => {
      await tabB.goto(workPath);
      await expect(tabB).toHaveURL(`${webOrigin}${workPath}`);
      await expect(editorOf(tabB)).toBeVisible({ timeout: OPEN_MS });
      const me = await tabB.request.get('/api/v1/me');
      await expect(me).toBeOK();
    });

    await test.step('A: odjava', async () => {
      await tabA.bringToFront();
      await signOut(tabA);
      const me = await tabA.request.get('/api/v1/me');
      expect(me.status(), 'nakon odjave /api/v1/me potvrđuje da nema sesije').toBe(401);
      const protectedRows = await tabA.evaluate(async () => {
        let snapshots = 0;
        for (const { name } of await indexedDB.databases()) {
          if (!name?.startsWith('ductus-journal-v1-')) continue;
          const read = <T,>(req: IDBRequest<T>) => new Promise<T>((ok, fail) => {
            req.onsuccess = () => ok(req.result);
            req.onerror = () => fail(req.error);
          });
          const db = await read(indexedDB.open(name));
          try {
            for (const table of Array.from(db.objectStoreNames)) {
              if (table === 'control') continue;
              const rows = await read(db.transaction(table).objectStore(table).getAll());
              if (rows.some(row => !(row.sealed instanceof ArrayBuffer) || row.iv?.length !== 12 || 'document' in row)) return false;
              if (table === 'snapshots') snapshots += rows.length;
            }
          } finally { db.close(); }
        }
        return snapshots > 0;
      });
      expect(protectedRows).toBe(true);
    });

    await test.step('B bez osvježavanja: rečenica iz kartice A nije prikazana', async () => {
      await tabB.bringToFront();
      // The session-end channel reaches B without a reload (src/client/session-end.ts).
      await expect(tabB.getByText(sentence)).toBeHidden({ timeout: 15_000 });
    });

    await test.step('B nakon osvježavanja: traži prijavu, bez rečenice i bez rada', async () => {
      await tabB.reload();
      await tabB.waitForLoadState('networkidle');
      await expect(tabB.getByText(sentence)).toHaveCount(0);
      await expect(editorOf(tabB)).toHaveCount(0);
      const me = await tabB.request.get('/api/v1/me');
      expect(me.status()).toBe(401);
    });

    await test.step('B: drugi student u istom pregledniku ne vidi rad ni dnevnik kartice A', async () => {
      await signInOtherStudent(browser, tabB);
      const me = await tabB.request.get('/api/v1/me');
      await expect(me).toBeOK();
      await expect(tabB.getByText(sentence)).toHaveCount(0);
      await tabB.goto(workPath);
      await tabB.waitForLoadState('networkidle');
      await expect(tabB.getByText(sentence)).toHaveCount(0);
    });
  } finally {
    await context.close();
  }
});
