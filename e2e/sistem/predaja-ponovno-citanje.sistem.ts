import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { expect, test, type Request, type Route } from '@playwright/test';

import { app, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, journalHolds, signInDemoStudent, signInThroughPreloader } from './student';
import { createFreshAssignment, enrolAndStartWork, int03Names } from './svjez-zadatak';

describePageOnFailure();

// M5-24 and A08 on the real stack: the connection goes in the middle of a submission. The screen says the outcome is
// unknown and offers no second submission; once the connection is back it reads the server by itself. First the server
// has nothing and the work can be submitted, then it holds the receipt and the student is taken to it. A place left for
// a source is named before the submission and never stops it. Every name and text here is invented.

test('ponovno čitanje predaje: nakon povratka veze stranica sama saznaje ishod, a mjesto za izvor ne zaustavlja predaju', async ({ page, context, browser }) => {
  test.setTimeout(150_000);
  const runId = randomUUID();
  const text = `Kompost vraća hranjive tvari u tlo [izvor] (${runId}).`;
  const names = int03Names(new Date(), runId);
  const submitUrl = `${webOrigin}/api/v1/submission/v4`;
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  const status = page.locator('footer[aria-label="Stanje rada"] [data-tone]').first();
  const checks = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
  const confirmation = page.getByRole('dialog', { name: 'Predati rad?', exact: true });
  const submitButton = confirmation.getByRole('button', { name: 'Predaj rad', exact: true });
  const sent: Request[] = [];
  page.on('request', (request) => {
    if (request.url() === submitUrl && request.method() === 'POST') sent.push(request);
  });

  const { assignmentId, code } = await test.step('Nastavnik stvara zadatak ovog pokretanja', async () => {
    const teacher = await browser.newContext({ baseURL: webOrigin });
    try {
      const teacherPage = await teacher.newPage();
      await signInThroughPreloader(teacherPage, 'demo-teacher');
      return await createFreshAssignment(teacherPage, {
        courseName: names.courseName.replace('INT-03', 'M5-24'), title: names.title.replace('INT-03', 'M5-24'),
        workType: 'seminar_paper', aiPolicy: 'partially_allowed', aiPurposes: ['proofreading'],
      });
    } finally {
      await teacher.close();
    }
  });
  const stored = async () => {
    const response = await page.request.get(`/api/v1/student/assignments/${assignmentId}/submission`);
    await expect(response).toBeOK();
    return response.json();
  };
  /** The outcome is not known: said so, and no second submission is offered while the state is unread. */
  const expectUnknown = async () => {
    await expect(page.getByText(/ishod predaje nije poznat/).first()).toBeVisible();
    await expect(page.getByText(/Dok se stanje ne pročita, predaja se ne nudi\./)).toBeVisible();
    await expect(submitButton).toHaveCount(0);
  };

  await test.step('Student piše odlomak s mjestom za izvor', async () => {
    await signInDemoStudent(page);
    await enrolAndStartWork(page, code, assignmentId);
    await dismissGuide(page);
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText(text);
    await expect(status).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
  });

  await test.step('Pregled prije predaje navodi mjesto za izvor i ne zaustavlja predaju', async () => {
    await page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
    await expect(checks).toContainText('Mjesta ostavljena za kasnije: 1');
    await expect(checks).toContainText('Ne zaustavljaju predaju.');
    await checks.getByRole('button', { name: 'Spremi izjavu' }).click();
    const box = checks.getByRole('checkbox', { name: 'Potvrđujem izjavu' });
    await expect(box).toBeEnabled();
    await box.click();
    await expect(box).toBeChecked();
    await checks.getByRole('button', { name: 'Potvrdi predaju', exact: true }).click();
    await expect(confirmation).toBeVisible();
  });

  await test.step('Veza pada prije poslužitelja: nakon povratka stranica javlja da predaje nema i nudi je', async () => {
    await page.route(submitUrl, async (route) => {
      await context.setOffline(true);
      await route.abort('internetdisconnected');
    });
    await submitButton.click();
    await expectUnknown();
    expect(await stored()).not.toHaveProperty('receipt');
    await page.unroute(submitUrl);

    await context.setOffline(false);
    await expect(page.getByText('Poslužitelj nema zabilježenu predaju ovog rada. Rad možete predati.')).toBeVisible();
    expect(sent, 'ponovno čitanje ne šalje predaju').toHaveLength(1);
  });

  await test.step('Veza pada nakon poslužitelja: nakon povratka stranica sama otvara potvrdu te predaje', async () => {
    let delivered = 0;
    await page.route(submitUrl, async (route) => {
      // The server records the submission; its answer never reaches the browser.
      delivered = (await route.fetch()).status();
      await context.setOffline(true);
      await route.abort('internetdisconnected');
    });
    await submitButton.click();
    await expectUnknown();
    expect(delivered).toBe(200);
    await page.unroute(submitUrl);

    await context.setOffline(false);
    await expect(page).toHaveURL(new RegExp(`/student/radni-prostor/${assignmentId}/predaja/potvrda$`), { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: /^Predano / })).toBeVisible();
    expect(sent, 'jedan zahtjev po kliku').toHaveLength(2);

    const { documentId, revision } = sent[1]!.postDataJSON();
    const state = await stored();
    expect(state.state).toBe('potvrdeno');
    expect(state.receipt.payload).toMatchObject({ assignmentId, documentId, revision });
  });

  await test.step('Predani rad nosi tekst s oznakom mjesta za izvor', async () => {
    await page.goto(app(`/student/radni-prostor/${assignmentId}`));
    await expect(page.locator('[data-predani-rad] #material')).toContainText(text, { timeout: 30_000 });
  });
});

test('AR2.1: kasna potvrda za R1 ostavlja neslani R2 u editoru i dnevniku', async ({ page, context, browser }) => {
  test.setTimeout(150_000);
  const run = randomUUID();
  const first = `Potvrđeni ogledni nacrt o kompostu (${run}).`;
  const later = `Lokalna izmjena nakon slanja predaje (${run}).`;
  const submitUrl = `${webOrigin}/api/v1/submission/v4`;
  const commitUrl = `${webOrigin}/api/v1/evidence/commit`;
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  const teacher = await browser.newContext({ baseURL: webOrigin });
  const { assignmentId, code } = await (async () => {
    try {
      const teacherPage = await teacher.newPage();
      await signInThroughPreloader(teacherPage, 'demo-teacher');
      return await createFreshAssignment(teacherPage, {
        courseName: `Ogledni kolegij kasne potvrde ${run}`,
        title: `Ogledni rad kasne potvrde ${run}`,
      });
    } finally {
      await teacher.close();
    }
  })();
  await signInDemoStudent(page);
  const workPath = await enrolAndStartWork(page, code, assignmentId);
  await dismissGuide(page);
  await editor.click();
  await page.keyboard.insertText(first);
  await expect(page.locator('footer[aria-label="Stanje rada"] [data-tone]').first())
    .toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });

  // The standalone sending step requires the declaration for this exact revision.
  await page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
  const checks = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
  await checks.getByRole('button', { name: 'Spremi izjavu' }).click();
  const box = checks.getByRole('checkbox', { name: 'Potvrđujem izjavu' });
  await expect(box).toBeEnabled();
  await box.click();
  await expect(box).toBeChecked();
  await checks.getByRole('button', { name: 'Potvrdi predaju', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Predati rad?', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Predati rad?', exact: true })).toBeHidden();
  if (await checks.isVisible()) await page.keyboard.press('Escape');
  await expect(editor).toBeEditable();
  await expect(editor).toContainText(first);

  const sender = await context.newPage();
  const held: Route[] = [];
  let forwardSubmit!: (value: void) => void;
  const forwarded = new Promise<void>((resolve) => { forwardSubmit = resolve; });
  let recordRequest!: (value: Request) => void;
  const sent = new Promise<Request>((resolve) => { recordRequest = resolve; });
  let upstreamStatus: number | undefined;
  try {
    await sender.goto(`${workPath}/predaja/slanje`);
    const send = sender.getByRole('button', { name: 'Predaj rad', exact: true });
    await send.click();
    const dialog = sender.getByRole('dialog', { name: 'Predati rad?', exact: true });
    await expect(dialog).toBeVisible();
    await sender.route(submitUrl, async (route) => {
      recordRequest(route.request());
      await forwarded;
      upstreamStatus = (await route.fetch()).status();
      await route.abort('connectionreset');
    }, { times: 1 });
    await page.route(commitUrl, route => { held.push(route); });
    await dialog.getByRole('button', { name: 'Predaj rad', exact: true }).click();
    const { documentId, revision } = (await sent).postDataJSON();
    expect(documentId).toBeTruthy();
    expect(revision).toBeGreaterThan(0);

    await page.bringToFront();
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
    await page.keyboard.insertText(` ${later}`);
    await expect.poll(() => journalHolds(page, later)).toBe(true);
    forwardSubmit();
    await expect(sender.getByText(/ishod predaje nije poznat/).first()).toBeVisible();
    expect(upstreamStatus).toBe(200);
    await sender.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(sender.getByText(`Pristigla je potvrda za verziju ${revision}. Noviji nacrt ostaje na uređaju.`, { exact: true })).toBeVisible();
    await expect(sender).toHaveURL(url => url.pathname === `${workPath}/predaja/slanje`);
    await expect(sender.getByRole('link', { name: 'Otvori potvrdu predaje', exact: true }))
      .toHaveAttribute('href', `${workPath}/predaja/potvrda`);
    const state = await sender.request.get(`/api/v1/student/assignments/${assignmentId}/submission`);
    await expect(state).toBeOK();
    expect(await state.json()).toMatchObject({ state: 'potvrdeno', receipt: { payload: { documentId, revision } } });
    await expect(editor).toContainText(later);
    expect(await journalHolds(page, later)).toBe(true);

    await page.reload();
    const submitted = page.locator('[data-predani-rad] #material');
    await expect(submitted.locator('[data-p]').filter({ hasText: first })).toBeVisible({ timeout: 30_000 });
    await expect(submitted).toContainText(first);
    await expect(submitted).not.toContainText(later);
    await expect(editor).toHaveCount(0);
    const recovery = page.locator('details').filter({ hasText: 'Otvori neslani lokalni nacrt' });
    await recovery.locator('summary').click();
    await expect(recovery).toContainText(later);
    const download = page.waitForEvent('download');
    await recovery.getByRole('button', { name: 'Preuzmi tekst nacrta' }).click();
    const text = await readFile(await (await download).path(), 'utf8');
    expect(text).toContain(first);
    expect(text).toContain(later);
    expect(await journalHolds(page, later)).toBe(true);
  } finally {
    forwardSubmit();
    for (const route of held) await route.abort().catch(() => undefined);
    await page.unroute(commitUrl);
    await sender.close();
  }
});
