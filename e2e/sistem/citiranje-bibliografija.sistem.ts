import { randomUUID } from 'node:crypto';
import { devices, expect, test, type Browser, type Locator, type Page, type Response } from '@playwright/test';

import { webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, openStudentPanel, expectDemoSession, signInDemoStudent, signInThroughPreloader, signInUnenrolledStudent, type FreshStudent } from './student';
import { createFreshAssignment, enrolAndStartWork, enrolFirstCourseAndStartWork } from './svjez-zadatak';

/**
 * IDE-F3-WEB-CITIRANJE-E2E (Ductus#2074): citing and the bibliography to the end on the real stack, on desktop and on
 * a phone. A source is looked up by DOI (with the catalogue off the student is told so; with it on the answer is 200 with a
 * record or none; either way the source is written or checked by hand), cited through "@", kept by the server across a reload, listed in two styles of the catalogue
 * (FPZG, then IEEE set for the institution) and imported as BibTeX. Every person, title and identifier is invented.
 */

describePageOnFailure();

const AUTHOR = { family: 'Horvatić', given: 'Ana' };
const BIBTEX = (key: string) =>
  `@book{${key},\n  author = {Kovačić, Iva},\n  title = {Ogledni priručnik o kišnim vrtovima},\n  year = {2019},\n  publisher = {Ogledna naklada},\n  address = {Split}\n}`;

const statusBar = (page: Page) => page.locator('footer[aria-label="Stanje rada"] [data-tone]').first();
const sheet = (page: Page) => page.getByRole('textbox', { name: 'Tekst rada', exact: true });
const citations = (page: Page) => sheet(page).locator('[data-citation]');
/** A part of the workspace: a tab on a desktop, a button of the bottom bar on a phone. */
async function openPart(page: Page, name: 'Izvori' | 'Piši') {
  // On a phone a part opens over the sheet with its own bar: the last bar is the one on top.
  const bar = page.getByRole('navigation', { name: 'Dijelovi radnog prostora' }).getByRole('button', { name, exact: true }).last();
  // While the sheet has the focus a phone shows the keyboard and hides the bar: the student leaves the text first.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  if (await bar.isVisible()) return bar.click();
  if (name === 'Izvori') {
    await openStudentPanel(page);
    await page.getByRole('tab', { name, exact: true }).click();
  }
}

/** The institution's citation style, set as its administrator would; the admin pages have no field for it yet. */
async function setInstitutionStyle(browser: Browser, style: 'fpzg' | 'ieee') {
  const context = await browser.newContext({ baseURL: webOrigin });
  try {
    const admin = await context.newPage();
    await signInThroughPreloader(admin, 'sim:nastavnik:demo-admin@demo.ductus.test');
    await expectDemoSession(admin, 'institution_admin');
    const status = await admin.evaluate(async (value) => (await fetch('/api/v1/settings/values', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ level: 'institution', course: null, key: 'citation.style', value, locked: false, min: null, max: null }),
    })).status, style);
    expect(status).toBe(200);
  } finally {
    await context.close();
  }
}

/** A teacher's own assignment, so the demo work keeps its sources for the other tests. */
async function freshWork(browser: Browser, student: Page, who: 'demo-student' | 'unenrolled') {
  await setInstitutionStyle(browser, 'fpzg');
  const context = await browser.newContext({ baseURL: webOrigin });
  try {
    const teacher = await context.newPage();
    await signInThroughPreloader(teacher, 'demo-teacher');
    const suffix = randomUUID().slice(0, 8);
    const { assignmentId, code } = await createFreshAssignment(teacher, {
      courseName: 'Ogledni seminar o citiranju ' + suffix, title: 'Ogledni gradski vrtovi ' + suffix,
    });
    if (who === 'unenrolled') {
      const account = await signInUnenrolledStudent(student);
      return { account, path: await enrolFirstCourseAndStartWork(student, code, assignmentId) };
    }
    await signInDemoStudent(student, who);
    return { account: who, path: await enrolAndStartWork(student, code, assignmentId) };
  } finally {
    await context.close();
  }
}

/**
 * Whether the stack's server has a catalogue contact. The server reads SOURCE_LOOKUP_CONTACT; the test is told the
 * same variable (the stack's own environment), so both modes are covered: without it the catalogue is off, with it on.
 */
const catalogueOn = (process.env.SOURCE_LOOKUP_CONTACT ?? '').trim() !== '';

/** The lookup's answer in both modes; either way the form stays open and the rest of the steps are done by hand. */
async function expectLookupOutcome(dialog: Locator, lookup: Response) {
  if (!catalogueOn) {
    // Without SOURCE_LOOKUP_CONTACT the catalogue is off: exactly 503, never another failure.
    expect(lookup.status(), 'sources/lookup without a catalogue contact answers 503').toBe(503);
    await expect(dialog.getByText('Dohvat podataka trenutačno nije dostupan. Izvor možete unijeti ručno.')).toBeVisible();
    return;
  }
  // With the contact the catalogue is on: 200 with a record or null, never 503 or another failure.
  expect(lookup.status(), 'sources/lookup with a catalogue contact answers 200').toBe(200);
  const body = (await lookup.json()) as { source: unknown };
  expect(body, 'sources/lookup 200 carries a source field').toHaveProperty('source');
  if (body.source === null) {
    await expect(dialog.getByText('Izvor nije pronađen, unesite ga ručno.')).toBeVisible();
  } else {
    expect(typeof body.source, 'a found source is a record').toBe('object');
    // The record becomes a draft of the form, which the student checks and overwrites below.
    await expect(dialog.getByLabel('Naslov', { exact: true })).not.toHaveValue('');
  }
}

/** "Novi izvor" (the sample's own name for the old "+ Izvor"): the DOI first; the lookup answers by the catalogue mode and the form is then filled by hand. */
async function addSource(page: Page, title: string) {
  await dismissGuide(page);
  await openPart(page, 'Izvori');
  await page.getByRole('button', { name: 'Novi izvor', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('DOI, ISBN ili naslov').fill('10.5555/izmisljeni.2021.17');
  const [lookup] = await Promise.all([
    page.waitForResponse((r) => r.url() === webOrigin + '/api/v1/sources/lookup' && r.request().method() === 'POST'),
    dialog.getByRole('button', { name: 'Dohvati podatke' }).click(),
  ]);
  await expectLookupOutcome(dialog, lookup);
  await dialog.getByLabel('Prezime', { exact: true }).fill(AUTHOR.family);
  await dialog.getByLabel('Ime', { exact: true }).fill(AUTHOR.given);
  await dialog.getByLabel('Godina izdanja').fill('2021');
  await dialog.getByLabel('Naslov', { exact: true }).fill(title);
  await dialog.getByLabel('Mjesto izdanja').fill('Zagreb');
  await dialog.getByLabel('Nakladnik').fill('Ogledna naklada');
  await dialog.getByRole('button', { name: 'Dodaj izvor' }).last().click();
  await expect(page.getByText('Izvor je dodan.')).toBeVisible();
  await openPart(page, 'Piši');
}

/** "@" and the author's first letters, then Enter: the citation replaces the query and the server keeps writing. */
async function citeByMention(page: Page) {
  await sheet(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('Gradski vrtovi hlade ulice ');
  await page.keyboard.type('@Horv');
  await expect(page.getByRole('listbox')).toContainText(AUTHOR.family);
  await page.keyboard.press('Enter');
  await expect(citations(page)).toHaveCount(1);
  await expect(sheet(page)).not.toContainText('@Horv');
  await expect(statusBar(page)).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
  await expect(page.getByText('Slanje na poslužitelj je zaustavljeno', { exact: false })).toHaveCount(0);
}

async function expectOnServer(browser: Browser, path: string, account: 'demo-student' | FreshStudent) {
  const context = await browser.newContext({ baseURL: webOrigin });
  try {
    const clean = await context.newPage();
    await signInDemoStudent(clean, account);
    await clean.goto(path);
    await expect(sheet(clean)).toContainText('Gradski vrtovi hlade ulice', { timeout: 30_000 });
    await expect(citations(clean)).toHaveCount(1);
  } finally {
    await context.close();
  }
}

/** ED-OGL-7: "Stanje literature" is in the window that "Uskladi literaturu" opens under the list of sources. */
async function styledList(page: Page) {
  const literature = page.getByRole('dialog', { name: 'Uskladi literaturu' });
  if (!(await literature.isVisible())) await page.getByRole('button', { name: 'Uskladi literaturu', exact: true }).first().click();
  await expect(literature.getByRole('heading', { name: 'Stanje literature' })).toBeVisible();
  const styled = literature.locator('details', { has: page.locator('summary', { hasText: 'Popis literature u stilu ustanove' }) }).first();
  if (!(await styled.evaluate((d) => (d as HTMLDetailsElement).open))) await styled.locator('summary').first().click();
  return { literature, styled };
}

async function closeStyledList(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Uskladi literaturu' })).toHaveCount(0);
}

test('Citiranje i bibliografija na stvarnom stogu: DOI, navod, dva stila, uvoz (desktop)', async ({ browser, page }) => {
  test.setTimeout(180_000);
  const title = 'Ogledna knjiga o gradskim vrtovima ' + randomUUID().slice(0, 6);
  const { path } = await freshWork(browser, page, 'demo-student');
  await addSource(page, title);
  await citeByMention(page);
  await expect(citations(page).first()).toHaveAttribute('data-cite-label', `(${AUTHOR.family}, 2021)`);

  // The server holds the citation: a browser without this device's journal opens it from there.
  await expectOnServer(browser, path, 'demo-student');

  // FPZG, the institution's default.
  let { literature, styled } = await styledList(page);
  await expect(styled).toContainText('Stil: FPZG');
  await expect(styled).toContainText(`${AUTHOR.family}, ${AUTHOR.given} (2021) ${title}. Zagreb: Ogledna naklada.`);
  await expect(styled).not.toContainText('[1]');
  await closeStyledList(page);

  // Import: a BibTeX record of another invented book joins the sources once; a second import skips it.
  await openPart(page, 'Izvori');
  const importOnce = async (expected: string) => {
    await page.getByRole('button', { name: 'Uvezi izvore', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Uvezi izvore' });
    await dialog.getByLabel('Zapisi izvora').fill(BIBTEX('kovacic2019'));
    await dialog.getByRole('button', { name: 'Uvezi', exact: true }).click();
    await expect(dialog.getByText(expected)).toBeVisible();
    await dialog.getByRole('button', { name: 'Zatvori', exact: true }).click();
  };
  await importOnce('Uvezeno: 1, preskočeno duplikata: 0.');
  ({ literature } = await styledList(page));
  await expect(literature).toContainText('Ogledni priručnik o kišnim vrtovima');
  await closeStyledList(page);
  await importOnce('Uvezeno: 0, preskočeno duplikata: 1.');
  await expect(statusBar(page)).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });

  // IEEE, set for the institution: the citation becomes a number and the list follows.
  try {
    await setInstitutionStyle(browser, 'ieee');
    await page.reload();
    await expect(sheet(page)).toBeEditable({ timeout: 30_000 });
    await dismissGuide(page);
    await openPart(page, 'Izvori');
    ({ styled } = await styledList(page));
    await expect(styled).toContainText('[1]');
    await expect(styled).toContainText(title);
    await expect(citations(page).first()).toHaveAttribute('data-cite-label', '[1]');
  } finally {
    await setInstitutionStyle(browser, 'fpzg');
  }
});

// A phone in the same browser: its size, touch and user agent (the browser type stays the config's).
const { defaultBrowserType: _browserType, ...phone } = devices['Pixel 7'];

test.describe('na mobitelu', () => {
  test.use(phone);

  test('Citiranje i bibliografija na stvarnom stogu: izvor i navod (mobitel)', async ({ browser, page }) => {
    test.setTimeout(150_000);
    const title = 'Ogledna knjiga o školskim vrtovima ' + randomUUID().slice(0, 6);
    const { account, path } = await freshWork(browser, page, 'unenrolled');
    await addSource(page, title);
    await citeByMention(page);
    await expectOnServer(browser, path, account);
    await openPart(page, 'Izvori');
    const { styled } = await styledList(page);
    await expect(styled).toContainText('Stil: FPZG');
    await expect(styled).toContainText(`${AUTHOR.family}, ${AUTHOR.given} (2021) ${title}. Zagreb: Ogledna naklada.`);
  });
});
