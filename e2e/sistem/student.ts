import { randomUUID } from 'node:crypto';

import { expect, test, type Page } from '@playwright/test';

import { confirmSecondFactor } from './drugi-faktor';
import { app, appBase, demoInstitutionSlug, demoStudentHome, oidcOrigin, webOrigin } from './stog';

/** Accounts of the fake AAI@EduHr that have a button on its page (Institution_server seed). */
export type SeedAccount = 'demo-student' | 'demo-teacher' | 'demo-teacher-2'
  | 'sim:nastavnik:demo-admin@demo.ductus.test';

/**
 * A student nobody has enrolled yet: an invented account of the demo institution, made on the
 * simulator's form. Every run gets its own, because an enrolment is not undone and the tests share
 * one database, so a fixed account would be unenrolled only for the first test that uses it.
 */
export type FreshStudent = { readonly user: string };

/**
 * The Preloader moves on to `/aplikacija/prijava` by itself after 1.5 s (P-0.3), so on a cold
 * start the link `a#open-app` can vanish between goto and the click. Both outcomes are the
 * same step: the link is clicked while it is there, or the move has already happened.
 */
async function reachSignInScreen(page: Page) {
  const signInPath = new RegExp(`^${appBase}/prijava/?$`);
  const arrived = () => signInPath.test(new URL(page.url()).pathname);
  const open = page.locator('a#open-app');
  await expect.poll(async () => arrived() || (await open.count()) > 0, { timeout: 30_000, message: '/ulaz: poveznica ili već nastali prijelaz' }).toBe(true);
  if (!arrived()) {
    // The link is checked and clicked in one step; if the automatic move wins, the click is
    // abandoned and the move is what is asserted below, never a skipped check.
    const href = await open.getAttribute('href', { timeout: 2_000 }).catch(() => null);
    if (href !== null) expect(href).toBe(`${appBase}/prijava`);
    await open.click({ timeout: 2_000 }).catch(() => undefined);
  }
  await expect(page).toHaveURL((url) => url.origin === webOrigin && signInPath.test(url.pathname), { timeout: 30_000 });
}

/**
 * Sign-in as a user enters (INT-10, DAN-887): the Preloader's first screen on
 * `/ulaz` (D-318), its link to the app's sign-in screen `/aplikacija/prijava`, which offers the link to
 * `/api/v1/auth/login?returnTo=/aplikacija/`, the fake AAI@EduHr, and back on the shipped app under /aplikacija/, which leads
 * to the role's home page. `pick` chooses the account on the simulator's page. An account without
 * a role stays on /aplikacija, on the screen for the course code (O5); the caller says which of the
 * two it expects, and the other one fails.
 */
export async function signInThroughPreloader(
  page: Page, pick: SeedAccount | ((page: Page) => Promise<void>), landing: 'role-home' | 'code-screen' = 'role-home',
) {
  // The first-visit guide (Daniel 5. 12.) dims the student's home and would take the flows' clicks;
  // it is marked as seen, and its own behaviour is covered by Guide.dom.test.ts.
  await page.addInitScript(() => {
    const key = 'ductura.home.v1';
    let saved: Record<string, unknown> = {};
    try { saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>; } catch { /* a broken entry is replaced */ }
    localStorage.setItem(key, JSON.stringify({ ...saved, intro: 'done', 'intro-teacher': 'done', 'intro-admin': 'done' }));
  });
  await page.goto('/ulaz');
  await reachSignInScreen(page);
  // The app's sign-in screen offers the AAI@EduHr link to the login of the institution server, which returns to /aplikacija/.
  const signIn = page.getByRole('link', { name: 'Prijava sustavom AAI@EduHr', exact: true });
  await expect(signIn).toHaveAttribute('href', '/api/v1/auth/login?returnTo=%2Faplikacija%2F');
  await signIn.click();
  await expect(page).toHaveURL((url) => url.origin === oidcOrigin, { timeout: 30_000 });
  if (typeof pick === 'function') await pick(page);
  else await page.locator(`button[name="account"][value="${pick}"]`).click();
  // The first sign-in of a run is the first request the shipped app answers, and on a
  // cold local stack that can take longer than the default 5 s (INT-20, F3b 24. 11.).
  await expect(page).toHaveURL((url) => url.origin === webOrigin
    && (landing === 'code-screen' ? url.pathname === appBase : url.pathname.startsWith(`${appBase}/`)), { timeout: 30_000 });
  // The administrator's routes need a confirmed second factor in the session (IDE-2FA-SRV-PROVEDBA).
  if (pick === 'sim:nastavnik:demo-admin@demo.ductus.test') await confirmSecondFactor(page);
}

const pickFresh = ({ user }: FreshStudent) => async (oidc: Page) => {
  await oidc.getByLabel('Domena ustanove').fill('demo.ductus.test');
  await oidc.getByLabel('Uloga').selectOption('student');
  await oidc.getByLabel('Korisničko ime (neobavezno)').fill(user);
  await oidc.getByRole('button', { name: 'Prijavi se', exact: true }).click();
};

/** Sign-in of a student who is enrolled in a course: the student's home, with the role `student`. */
export async function signInDemoStudent(page: Page, account: 'demo-student' | FreshStudent = 'demo-student') {
  await signInThroughPreloader(page, account === 'demo-student' ? account : pickFresh(account));
  await expect(page).toHaveURL(`${webOrigin}${demoStudentHome}`);
  await expectDemoSession(page, 'student');
}

/**
 * Sign-in of a student who is in no course yet (O5): the screen for the course code, and a session
 * without any role. Returns the account, which `signInDemoStudent` takes once it is enrolled.
 */
export async function signInUnenrolledStudent(page: Page): Promise<FreshStudent> {
  const account = { user: `ogledni-student-${randomUUID().slice(0, 8)}` };
  await signInThroughPreloader(page, pickFresh(account), 'code-screen');
  await expect(page.getByRole('heading', { name: 'Uloga još nije potvrđena', exact: true })).toBeVisible();
  await expect(page.getByLabel('Kod kolegija')).toBeVisible();
  const me = await page.request.get('/api/v1/me');
  await expect(me).toBeOK();
  const session = await me.json();
  expect(session).toMatchObject({ institution: { slug: demoInstitutionSlug } });
  expect(session.roles, 'neupisani student nema nijednu ulogu').toEqual([]);
  return account;
}

export async function expectDemoSession(page: Page, role: 'student' | 'teacher' | 'institution_admin') {
  const me = await page.request.get('/api/v1/me');
  await expect(me).toBeOK();
  expect(await me.json()).toMatchObject({
    institution: { slug: demoInstitutionSlug },
    roles: expect.arrayContaining([role]),
  });
}

/** Chooses the seed's task in the list and follows its one main button; the page itself opens on the nearest task, which other tests may add. */
async function openChosenDemoTask(page: Page) {
  const title = /Seminarski rad: kućno kompostiranje/;
  await page.getByRole('listitem').getByRole('button', { name: title }).first().click();
  await page.getByRole('link', { name: title }).first().click();
}

/** Opens the seed's work from the student's home page; returns its path (/aplikacija/student/radni-prostor/<id>). */
export async function openDemoWork(page: Page) {
  await openChosenDemoTask(page);
  const workPath = new RegExp(`^${appBase}/student/radni-prostor/[^/]+$`);
  await expect(page).toHaveURL((url) => url.origin === webOrigin && workPath.test(url.pathname));
  return new URL(page.url()).pathname;
}

/**
 * The editor's first-run guide ("Prvi koraci") lies over the sheet's top bar
 * until it is closed; a student closes it with "Preskoči vodič".
 */
export async function dismissGuide(page: Page) {
  const skip = page.getByRole('button', { name: 'Preskoči vodič', exact: true });
  // The guide opens 700 ms after the editor (ED-PROTO-JEDNAKO P3: a dialog on a scrim), so wait for it a little.
  await skip.waitFor({ state: 'visible', timeout: 5000 }).then(() => skip.click(), () => undefined);
}

/** Pagination may close the desktop panel to fit A4. Wait for that decision before reading the toggle. */
export async function openStudentPanel(page: Page) {
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  await expect(page.locator('article[data-sheet-theme]').filter({ has: editor })).toHaveAttribute('data-pages', /.+/);
  const toggle = page.locator('button[data-side-toggle="right"]');
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

/**
 * The seed's assignment as the home page links it: to the work, also once it
 * is submitted (E-6, read only); the receipt is reached from the work.
 */
export async function openDemoAssignment(page: Page) {
  await openChosenDemoTask(page);
  const under = new RegExp(`^${appBase}/student/radni-prostor/([^/]+)(?:/|$)`);
  await expect(page).toHaveURL((url) => url.origin === webOrigin && under.test(url.pathname));
  return { assignmentId: new URL(page.url()).pathname.match(under)![1]!, path: new URL(page.url()).pathname };
}

/** The assignment id in a work path from openDemoWork. */
export const assignmentOf = (workPath: string) => workPath.slice(app('/student/radni-prostor/').length);

/**
 * On failure, the page's accessibility tree in the report, so a CI run says
 * what the shipped screen showed without opening the trace.
 */
export function describePageOnFailure() {
  test.afterEach(async ({ browser }, testInfo) => {
    if (testInfo.status === testInfo.expectedStatus) return;
    // Every open page of every context: a test may work in a context of its own.
    for (const [index, open] of browser.contexts().flatMap((context) => context.pages()).entries()) {
      const snapshot = await open.locator('body').ariaSnapshot({ timeout: 5_000 }).catch((error) => String(error));
      console.log(`--- ${testInfo.title} [${index}]: ${open.url()}\n${snapshot}`);
      await testInfo.attach(`aria-snapshot-${index}`, { body: snapshot, contentType: 'text/plain' });
    }
  });
}

/**
 * INT-14 (A08): the start of a paragraph the student writes after V1 is confirmed, while the
 * server's answer never arrives. Neither the submission nor the teacher may show it.
 */
export const UNCONFIRMED_V2 = 'Lokalna verzija V2 koju poslužitelj nije potvrdio';

/** Acquire the test reader while online. Neither the secret nor the text leaves the page. */
export async function journalReader(page: Page) {
  return page.evaluateHandle(async () => {
    const reply = await fetch('/api/v1/me', { cache: 'no-store', headers: { 'ductus-journal-key': '1' } });
    const hex = reply.headers.get('ductus-journal-key');
    if (!reply.ok || !hex || !/^[a-f0-9]{64}$/.test(hex)) throw new Error('Missing journal key');
    const raw = Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    return { key, scope: (await reply.json()).journalScope as string };
  });
}

/** Read the owner's authenticated snapshot, including during the offline test. */
export async function journalHolds(page: Page, needle: string, reader?: Awaited<ReturnType<typeof journalReader>>) {
  const handle = reader ?? await journalReader(page);
  try {
    return await handle.evaluate(async ({ key, scope }, needle) => {
    const decoder = new TextDecoder();
    const names = (await indexedDB.databases()).map(({ name }) => name ?? '').filter((name) => name === 'ductus-journal-v1-' + scope);
    for (const name of names) {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        if (!db.objectStoreNames.contains('snapshots')) continue;
        const rows = await new Promise<unknown[]>((resolve, reject) => {
          const request = db.transaction('snapshots').objectStore('snapshots').getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        for (const row of rows as { documentId: string; iv: Uint8Array<ArrayBuffer>; sealed: ArrayBuffer }[]) {
          const additionalData = new TextEncoder().encode(JSON.stringify([1, scope, 'snapshots', row.documentId, null, null, null]));
          const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv, additionalData }, key, row.sealed);
          if (decoder.decode(plain).includes(needle)) return true;
        }
      } finally {
        db.close();
      }
    }
    return false;
    }, needle);
  } finally {
    if (!reader) await handle.dispose();
  }
}
