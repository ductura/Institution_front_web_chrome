import { expect, type BrowserContext, type Page } from '@playwright/test';

import { LOGOUT_PATH, requestAllowed, safeLocation, stagingOrigin } from './write-policy.mjs';

/** Origin of the staging web app (the STAGING_URL secret, checked in write-policy.mjs). */
export const webOrigin = stagingOrigin(process.env.STAGING_URL);
export const appBase = '/aplikacija';
export const demoInstitutionSlug = 'demo-fakultet';

/**
 * Demo accounts of the staging fake sign-in provider (Institution_server,
 * packages/test-fakes/oidc/accounts.ts): invented people, no password; the
 * provider page has one button per account. demo-operater is the institution
 * administrator of the staging seed.
 */
export type DemoAccount = 'demo-student' | 'demo-teacher' | 'demo-operater';
export type Role = 'student' | 'teacher' | 'institution_admin';

/**
 * The write guard: every request of the context goes through it, the provider's
 * pages and popups too. A request that can change state and is not the sign-in
 * button or the sign-out route is aborted before it leaves the browser and recorded; the test then
 * fails on the record. Service workers are blocked in the config, so none of
 * their requests passes around this route.
 */
export async function guardWrites(context: BrowserContext) {
  const blocked: string[] = [];
  let studentReplayDocumentId: string | null = null;
  await context.route('**/*', async (route) => {
    const request = route.request();
    const body = studentReplayDocumentId === null ? null : request.postData();
    if (requestAllowed(request.method(), request.url(), webOrigin, studentReplayDocumentId, body)) return route.fallback();
    blocked.push(studentReplayDocumentId === null ? `${request.method()} ${safeLocation(request.url(), webOrigin)}` : request.method());
    return route.abort('blockedbyclient');
  });
  return {
    /** Enable the three reads on this work only after checking the demo student's session. */
    allowStudentReplay(documentId: string) {
      studentReplayDocumentId = documentId;
    },
    expectNoWrites() {
      expect(blocked, 'Smoke je pokušao pisati na staging; zahtjev je zaustavljen u pregledniku.').toEqual([]);
    },
  };
}

/**
 * Console errors and uncaught page errors, message text only. A failed request also names its path (never the
 * address or the query), since the browser's message does not say what was asked for.
 */
export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const failed = message.text().startsWith('Failed to load resource') ? ` ${safeLocation(message.location().url, webOrigin)}` : '';
    errors.push(`console.error: ${message.text()}${failed}`);
  });
  return {
    expectNone(where: string) {
      expect(errors, `Greške u konzoli na ${where}`).toEqual([]);
    },
  };
}

/** Waits for a location by origin and path only, so a failure never prints a query. */
export async function expectLocation(page: Page, test: (url: URL) => boolean, what: string, timeout = 30_000) {
  await expect
    .poll(() => {
      const url = new URL(page.url());
      return test(url) ? 'ok' : safeLocation(page.url(), webOrigin);
    }, { timeout, message: what })
    .toBe('ok');
}

/**
 * Signs in as a user does on the staging: the app's sign-in screen, its
 * AAI@EduHr link, the fake provider's page (marked as a test environment),
 * the account button, and back in the app under /aplikacija/. It mirrors
 * signInThroughPreloader of e2e/sistem, which is bound to the local stack's
 * origins and starts at the Preloader's /ulaz.
 */
export async function signIn(page: Page, account: DemoAccount) {
  // The first-visit guide dims the student's home; it is marked as seen, as in e2e/sistem.
  await page.addInitScript(() => {
    const key = 'ductura.home.v1';
    let saved: Record<string, unknown> = {};
    try { saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>; } catch { /* a broken entry is replaced */ }
    localStorage.setItem(key, JSON.stringify({ ...saved, intro: 'done', 'intro-teacher': 'done', 'intro-admin': 'done' }));
  });
  const screen = await page.goto(`${appBase}/prijava`);
  expect(screen?.status(), 'Zaslon prijave ne odgovara 200 (je li zaštita Vercel deploya isključena?)').toBe(200);
  await expectLocation(page, (url) => url.origin === webOrigin && url.pathname.startsWith(`${appBase}/prijava`), 'zaslon prijave aplikacije');
  const link = page.getByRole('link', { name: 'Prijava sustavom AAI@EduHr', exact: true });
  await expect(link).toHaveAttribute('href', '/api/v1/auth/login?returnTo=%2Faplikacija%2F');
  await link.click();
  await expectLocation(page, (url) => url.protocol === 'https:' && url.origin !== webOrigin, 'stranica pružatelja prijave');
  // Render can display a wake-up page at the provider's origin before the test account form loads.
  // Wait only for this marker. Never click an account on an unmarked page or across another redirect.
  const provider = new URL(page.url()).origin;
  await expect(page.getByText('Samo testno okruženje', { exact: true })).toBeVisible({ timeout: 90_000 });
  expect(new URL(page.url()).origin === provider, 'Prijava je promijenila pružatelja.').toBe(true);
  await page.locator(`button[name="account"][value="${account}"]`).click();
  await expectLocation(page, (url) => url.origin === webOrigin && url.pathname.startsWith(`${appBase}/`), 'povratak u aplikaciju nakon prijave');
}

/** The session the server sees: the demo institution and the expected role (GET only). */
export async function expectSession(page: Page, role: Role, exclusive = false) {
  const me = await page.request.get('/api/v1/me').catch(() => null);
  expect(me?.status(), 'GET /api/v1/me').toBe(200);
  const profile = await me?.json().catch(() => null);
  const roles = profile?.roles;
  expect(profile?.institution?.slug === demoInstitutionSlug && Array.isArray(roles) &&
    roles.includes(role) && (!exclusive || roles.every((value) => value === role)), 'Uloga demo sesije').toBe(true);
}

/** Opens one page of the app and checks it stays there and shows its main content. */
export async function openPage(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status(), `GET ${path}`).toBeLessThan(400);
  await expectLocation(page, (url) => url.origin === webOrigin && url.pathname.replace(/\/$/, '') === path.replace(/\/$/, ''), `stranica ${path}`);
  await expect(page.locator('main').first()).toBeVisible({ timeout: 30_000 });
  // The page's own API reads finish before its console is judged; a page that keeps polling only shortens this wait.
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
}

/**
 * Ends the demo session the test opened: POST auth.logout.post on the web
 * origin, the one write the guard allows there. It is sent from a page of the
 * web origin, so the browser adds Origin and Sec-Fetch-Site: same-origin, which
 * the route requires. Its redirect on to the provider's logout is not followed
 * (the provider's logout form would be a further write); the Ductura session
 * ends at the route itself, and GET /api/v1/me then answers 401.
 */
export async function signOut(page: Page) {
  if (new URL(page.url()).origin !== webOrigin) await page.goto(`${appBase}/stanje`);
  const answer = await page.evaluate(async (path) => {
    const response = await fetch(path, { method: 'POST', credentials: 'same-origin', redirect: 'manual' });
    return response.type === 'opaqueredirect' ? 'redirect' : `status ${response.status}`;
  }, LOGOUT_PATH);
  expect(answer, `POST ${LOGOUT_PATH}: odjava demo sesije`).toBe('redirect');
  const me = await page.request.get('/api/v1/me');
  expect(me.status(), 'GET /api/v1/me nakon odjave').toBe(401);
}
