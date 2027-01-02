import { randomUUID } from 'node:crypto';

import { expect, test, type Request } from '@playwright/test';

import { webOrigin } from './stog';
import { UNCONFIRMED_V2, describePageOnFailure, dismissGuide, journalHolds, signInDemoStudent, signInThroughPreloader } from './student';
import { createFreshAssignment, enrolAndStartWork, int03Names } from './svjez-zadatak';

describePageOnFailure();

// M5-32 and A08 (M5-24): the submission over a network that breaks, and a double click. The clean path
// (writing, the signed receipt, the locked work) is INT-03 in zlatni-put-1-student; here the request of
// the submission is lost on the way in, then its answer on the way back. A newer local version, never
// confirmed by the server, stays on the device and out of the submission.

test('predaja uz prekid mreže i dvostruki klik: jedna predaja potvrđene verzije, lokalna novija ostaje na uređaju', async ({ page, browser }) => {
  const runId = randomUUID();
  const confirmed = `Potvrđeni odlomak o kompostu (${runId}).`;
  const unconfirmed = `${UNCONFIRMED_V2} (${runId}).`;
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  const statusBar = page.locator('footer[aria-label="Stanje rada"]');
  const submitUrl = `${webOrigin}/api/v1/submission/v4`;
  const commitUrl = `${webOrigin}/api/v1/evidence/commit`;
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
        ...int03Names(new Date(), runId), workType: 'seminar_paper', aiPolicy: 'partially_allowed', aiPurposes: ['proofreading'],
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

  const workPath = await test.step('Prijava, upis i pisanje do potvrde spremanja', async () => {
    await signInDemoStudent(page);
    const path = await enrolAndStartWork(page, code, assignmentId);
    await dismissGuide(page);
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText(confirmed);
    await expect(statusBar.locator('[data-tone]').first()).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
    return path;
  });

  await test.step('Novija lokalna verzija ostaje nepotvrđena', async () => {
    // The commit is held and never answered: the device keeps V2, the server keeps V1.
    await page.route(commitUrl, () => undefined);
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText(unconfirmed);
    await expect.poll(() => journalHolds(page, unconfirmed), { message: 'V2 u lokalnom dnevniku' }).toBe(true);
  });

  const dialog = page.getByRole('dialog', { name: 'Predati rad?', exact: true });
  const keepConfirmed = dialog.page().getByRole('button', { name: /^Predaj potvrđenu verziju V\d+$/ });
  const openConfirmation = async ({ declare = false } = {}) => {
    await dismissGuide(page);
    await page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
    const checks = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
    const box = checks.getByRole('checkbox', { name: 'Potvrđujem izjavu' });
    if (declare) {
      await checks.getByRole('button', { name: 'Spremi izjavu' }).click();
      await expect(box).toBeEnabled();
      await box.click();
    }
    await expect(box).toBeChecked();
    await checks.getByRole('button', { name: 'Potvrdi predaju', exact: true }).click();
    await expect(dialog).toBeVisible();
  };

  await test.step('Odustajanje ne šalje zahtjev i ostavlja noviji nacrt na uređaju', async () => {
    const before = await stored();
    await openConfirmation({ declare: true });
    await dialog.getByRole('button', { name: 'Predaj rad', exact: true }).click();
    await expect(keepConfirmed).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Natrag', exact: true }).click();
    await expect(keepConfirmed).toBeHidden();
    expect(sent).toHaveLength(0);
    expect(await stored()).toEqual(before);
    expect(await journalHolds(page, unconfirmed)).toBe(true);
  });

  await test.step('Odbijen ključ ne potvrđuje predaju i ne briše lokalnu verziju', async () => {
    await page.reload();
    await expect(editor).toBeEditable({ timeout: 30_000 });
    const before = await stored();
    await page.route(submitUrl, async (route) => {
      const response = await route.fetch({
        headers: { ...route.request().headers(), 'ductura-submission-attempt': 'invalid' },
      });
      await route.fulfill({ response });
    });
    await openConfirmation();
    await dialog.getByRole('button', { name: 'Predaj rad', exact: true }).click();
    const refused = page.waitForResponse((response) => response.url() === submitUrl);
    await keepConfirmed.click();
    expect((await refused).status()).toBe(422);
    await expect(page.getByText('Predaju nije moguće poslati. Pokušajte ponovno.', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Predano / })).toHaveCount(0);
    expect(sent).toHaveLength(1);
    expect(await stored()).toEqual(before);
    expect(await journalHolds(page, unconfirmed)).toBe(true);
    await page.unroute(submitUrl);
  });

  await test.step('Prekid prije poslužitelja: predaja nije zabilježena i to se ne tvrdi', async () => {
    await page.reload();
    await expect(editor).toBeEditable({ timeout: 30_000 });
    await page.route(submitUrl, (route) => route.abort('internetdisconnected'));
    await openConfirmation();
    await dialog.getByRole('button', { name: 'Predaj rad', exact: true }).click();
    await keepConfirmed.click();
    await expect(page.getByText(/ishod predaje nije poznat/).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Predano / })).toHaveCount(0);
    expect(sent).toHaveLength(2);
    expect(await stored()).not.toHaveProperty('receipt');
    await page.unroute(submitUrl);
    expect(await journalHolds(page, unconfirmed), 'V2 ostaje nakon neuspjele predaje').toBe(true);
  });

  const receipt = await test.step('Dvostruki klik uz izgubljen odgovor: jedan zahtjev, a potvrda se pronalazi', async () => {
    await page.reload();
    await expect(editor).toBeEditable({ timeout: 30_000 });
    let delivered = 0;
    let echoed: string | undefined;
    await page.route(submitUrl, async (route) => {
      // The server gets the request and records it; the answer never reaches the browser.
      const response = await route.fetch();
      echoed = response.headers()['ductura-submission-attempt'];
      delivered = response.status();
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      await route.abort('connectionreset');
    });
    await openConfirmation();
    await dialog.getByRole('button', { name: 'Predaj rad', exact: true }).click();
    await keepConfirmed.dblclick();
    await expect.poll(() => delivered).toBe(200);
    expect(echoed).toMatch(/^[a-f0-9-]{36}$/);
    expect(echoed).toBe(sent[2]!.headers()['ductura-submission-attempt']);
    await expect(page.getByText(/ishod predaje nije poznat/).first()).toBeVisible();
    expect(sent, 'dvostruki klik šalje jedan zahtjev').toHaveLength(3);
    await page.unroute(submitUrl);
    const state = await stored();
    expect(state.state).toBe('potvrdeno');
    return state.receipt;
  });

  await test.step('Ponovni zahtjev ne stvara drugu predaju, a potvrda nosi potvrđenu verziju', async () => {
    const { documentId, revision } = sent[2]!.postDataJSON();
    expect(receipt.payload).toMatchObject({ assignmentId, documentId, revision });
    const again = await page.request.post('/api/v1/submission/v4', {
      headers: { origin: webOrigin, 'content-type': 'application/json', 'ductus-protocol': '1' },
      data: { documentId, revision },
    });
    // The server answers a repeat with the receipt it already holds, never a second one.
    expect(again.status()).toBe(200);
    expect((await again.json()).receipt).toEqual(receipt);
    const key = 'ductura-submission-attempt';
    const id = sent[2]!.headers()[key]!;
    const headers = { origin: webOrigin, 'content-type': 'application/json', 'ductus-protocol': '1', [key]: id };
    const data = sent[2]!.postDataJSON();
    const repeat = await page.request.post('/api/v1/submission/v4', { headers, data });
    expect(repeat.status()).toBe(200);
    expect(repeat.headers()[key]).toBe(id);
    expect((await repeat.json()).receipt).toEqual(receipt);
    const changed = await page.request.post('/api/v1/submission/v4', {
      headers, data: { ...data, message: 'Izmijenjena ogledna poruka.' },
    });
    expect(changed.status()).toBe(422);
    expect(changed.headers()[key]).toBeUndefined();
    const path = `/api/v1/student/assignments/${assignmentId}/submission`;
    const match = await page.request.get(path, { headers: { [key]: id } });
    expect(match.headers()[key]).toBe(id);
    expect((await match.json()).receipt).toEqual(receipt);
    const other = await page.request.get(path, { headers: { [key]: crypto.randomUUID() } });
    expect(other.headers()[key]).toBeUndefined();
    expect((await other.json()).receipt).toEqual(receipt);
    expect((await stored()).receipt).toEqual(receipt);

    await page.goto(`${workPath}/predaja/potvrda`);
    await expect(page.getByRole('heading', { name: /^Predano / })).toBeVisible();
    expect(await journalHolds(page, unconfirmed), 'novija lokalna verzija nije izbrisana').toBe(true);

    await page.unroute(commitUrl);
    await page.goto(workPath);
    const paper = page.locator('[data-predani-rad] #material');
    await expect(paper.locator('[data-p]').filter({ hasText: confirmed })).toBeVisible({ timeout: 30_000 });
    await expect(paper).not.toContainText(UNCONFIRMED_V2);
  });
});
