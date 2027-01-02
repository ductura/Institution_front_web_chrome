import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import { openZip } from '../../packages/app/src/host/editor/sheet-import/zip';
import { app, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, signInDemoStudent, signInThroughPreloader } from './student';
import { createFreshAssignment, enrolAndStartWork } from './svjez-zadatak';

describePageOnFailure();

// R-96 and P-D3 on the real stack: a submitted work is not rewritten. The student submits, withdraws and submits
// again; the first submission, its receipt and its text must stay as they were, readable next to the new one, and a
// request sent twice must not make a second submission. Invented data only.

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** Writes a paragraph and waits until the server has confirmed a revision that holds it. */
async function write(page: Page, text: string) {
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  await expect(editor).toBeEditable({ timeout: 30_000 });
  await dismissGuide(page);
  await editor.click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
  await page.keyboard.press('Enter');
  const [commit] = await Promise.all([
    page.waitForResponse((response) => {
      if (response.url() !== `${webOrigin}/api/v1/evidence/commit` || response.status() !== 200) return false;
      const document = response.request().postDataJSON()?.document;
      return typeof document === 'string' && Buffer.from(document, 'base64').toString('utf8').includes(text);
    }, { timeout: 30_000 }),
    page.keyboard.insertText(text),
  ]);
  await expect(page.locator('footer[aria-label="Stanje rada"] [data-tone]').first())
    .toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
  return sha256(Buffer.from(commit.request().postDataJSON().document, 'base64'));
}

/** Submits from the editor; the declaration is new the first time and has to be confirmed again after a change. */
async function submit(page: Page, declaration: 'new' | 'stale') {
  await page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
  const checks = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
  if (declaration === 'new') await checks.getByRole('button', { name: 'Spremi izjavu' }).click();
  const box = checks.getByRole('checkbox', { name: declaration === 'new' ? 'Potvrđujem izjavu' : 'Potvrđujem izjavu ponovno', exact: true });
  await expect(box).toBeEnabled();
  await box.click();
  await checks.getByRole('button', { name: 'Potvrdi predaju', exact: true }).click();
  const [answer] = await Promise.all([
    page.waitForResponse((response) => response.url() === `${webOrigin}/api/v1/submission/v4` && response.request().method() === 'POST'),
    page.getByRole('dialog', { name: 'Predati rad?', exact: true }).getByRole('button', { name: 'Predaj rad', exact: true }).click(),
  ]);
  expect(answer.status()).toBe(200);
  await expect(page.getByRole('heading', { name: /^Predano / })).toBeVisible({ timeout: 30_000 });
  const id = answer.request().headers()['ductura-submission-attempt'];
  expect(id).toMatch(/^[a-f0-9-]{36}$/);
  expect(answer.headers()['ductura-submission-attempt']).toBe(id);
  return { receipt: (await answer.json()).receipt, request: answer.request() };
}

test('povlačenje i nova predaja: prva predaja, njezina potvrda i tekst ostaju neizmijenjeni i čitljivi', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const run = randomUUID().slice(0, 8);
  const first = `Prva predana rečenica o kompostu (${run}).`;
  const second = `Rečenica dodana nakon povlačenja (${run}).`;

  const teacher = await browser.newContext({ baseURL: webOrigin });
  try {
    const teacherPage = await teacher.newPage();
    const { assignmentId, code } = await test.step('Nastavnik stvara zadatak ovog pokretanja', async () => {
      await signInThroughPreloader(teacherPage, 'demo-teacher');
      return createFreshAssignment(teacherPage, { courseName: `Ogledni kolegij R-96 ${run}`, title: `Ogledni rad R-96 ${run}` });
    });
    const history = async () => {
      const answer = await page.request.get(`/api/v1/student/assignments/${assignmentId}/submission/history`);
      await expect(answer).toBeOK();
      return (await answer.json()).events;
    };
    /** The stored record of the work, segment by segment, as the student replays it. */
    const segments = async (documentId: string) => {
      const answer = await page.request.post('/api/v1/evidence/replay', {
        headers: { origin: webOrigin, 'content-type': 'application/json', 'ductus-protocol': '1' }, data: { documentId, from: 0 },
      });
      await expect(answer).toBeOK();
      const body = await answer.json();
      expect(body.next).toBeNull();
      return body.segments as string[];
    };

    const one = await test.step('Student predaje prvi put', async () => {
      await signInDemoStudent(page);
      await enrolAndStartWork(page, code, assignmentId);
      const artifact = await write(page, first);
      const submitted = await submit(page, 'new');
      expect(submitted.receipt.payload.artifactSha256).toBe(artifact);
      return submitted;
    });
    const firstId = one.receipt.payload.submissionId as string;
    const frozen = await history();
    const record = await segments(one.receipt.payload.documentId);
    expect(frozen).toHaveLength(1);
    expect(frozen[0]).toMatchObject({ kind: 'submission', attempt: 1, submissionId: firstId, receipt: one.receipt });

    await test.step('Isti zahtjev poslan dvaput vraća istu potvrdu i ne stvara drugu predaju', async () => {
      const again = await page.evaluate(async ({ body, headers }) => {
        const response = await fetch('/api/v1/submission/v4', { method: 'POST', headers, body });
        return { status: response.status, body: await response.json().catch(() => null) };
      }, {
        body: one.request.postData()!,
        headers: Object.fromEntries(Object.entries(one.request.headers()).filter(([name]) => name === 'content-type' || name.startsWith('ductus-'))),
      });
      expect(again.status).toBe(200);
      expect(again.body.receipt).toEqual(one.receipt);
      expect(await history()).toEqual(frozen);
    });

    const withdrawal = await test.step('Student povlači predaju, a potvrda povlačenja nosi potvrdu prve predaje', async () => {
      await page.goto(app(`/student/radni-prostor/${assignmentId}/predaja/potvrda`));
      await page.getByRole('button', { name: 'Povuci predaju', exact: true }).click();
      const [answer] = await Promise.all([
        page.waitForResponse((response) => response.url().endsWith(`/${assignmentId}/submission/withdrawal`) && response.request().method() === 'POST'),
        page.getByRole('dialog', { name: 'Povući predaju?' }).getByRole('button', { name: 'Povuci predaju', exact: true }).click(),
      ]);
      expect(answer.status()).toBe(200);
      await expect(page.getByRole('heading', { name: 'Predaja je povučena', exact: true })).toBeVisible();
      const events = await history();
      expect(events).toHaveLength(2);
      expect(events[0], 'prva predaja nakon povlačenja').toEqual(frozen[0]);
      expect(events[1]).toMatchObject({ kind: 'withdrawal', submissionId: firstId });
      // Asked again, as after a lost answer: no second withdrawal is recorded.
      const again = await page.evaluate(async (path) => {
        const response = await fetch(path, { method: 'POST' });
        return { status: response.status, body: await response.json().catch(() => null) };
      }, `/api/v1/student/assignments/${assignmentId}/submission/withdrawal`);
      expect(again).toEqual({ status: 200, body: await answer.json() });
      expect(await history(), 'povlačenje se ne udvostručuje').toEqual(events);
      return events[1];
    });

    const two = await test.step('Student nastavlja pisati i predaje ponovno', async () => {
      await page.getByRole('link', { name: 'Otvori radni prostor' }).click();
      const artifact = await write(page, second);
      const submitted = await submit(page, 'stale');
      expect(submitted.receipt.payload.artifactSha256).toBe(artifact);
      expect(submitted.receipt.payload.revision).toBeGreaterThan(one.receipt.payload.revision);
      expect(submitted.receipt.payload.submissionId).not.toBe(firstId);
      return submitted;
    });

    const key = 'ductura-submission-attempt';
    const firstKey = one.request.headers()[key]!;
    const secondKey = two.request.headers()[key]!;
    expect(firstKey).not.toBe(secondKey);
    for (const id of [firstKey, secondKey]) {
      const current = await page.request.get(`/api/v1/student/assignments/${assignmentId}/submission`, { headers: { [key]: id } });
      expect(current.headers()[key]).toBe(id === secondKey ? secondKey : undefined);
      expect((await current.json()).receipt).toEqual(two.receipt);
    }

    await test.step('Povijest: prva predaja i povlačenje su isti kao prije, a nova je dodana', async () => {
      const events = await history();
      expect(events).toHaveLength(3);
      expect(events.slice(0, 2)).toEqual([frozen[0], withdrawal]);
      expect(events[2]).toMatchObject({ kind: 'submission', attempt: 2, receipt: two.receipt });

      await page.goto(app(`/student/radni-prostor/${assignmentId}/predaja/potvrda`));
      const rows = page.getByTestId('my-submissions').locator('> li');
      await expect(rows).toHaveCount(2);
      await expect(rows.first()).toContainText('Predaja 2, ');
      await expect(rows.first()).toContainText('Posljednja zabilježena predaja.');
      await expect(rows.nth(1)).toContainText('Predaja 1, ');
      await expect(rows.nth(1)).toContainText(/Povučena \d{1,2}\. \d{1,2}\. \d{4}\. u \d{2}:\d{2}\./);
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        rows.nth(1).getByRole('button', { name: 'Preuzmi potvrdu povlačenja predaje 1' }).click(),
      ]);
      expect(JSON.parse(await readFile(await download.path(), 'utf8'))).toEqual(withdrawal.receipt);
    });

    await test.step('Zapis prve predaje je bajt po bajt isti, a drugi tekst je dodan iza njega', async () => {
      const all = await segments(two.receipt.payload.documentId);
      expect(all.slice(0, record.length)).toEqual(record);
      expect(JSON.parse(record.at(-1)!).finalDocumentHash).toBe(one.receipt.payload.artifactSha256);
      expect(sha256(new TextEncoder().encode(record.at(-1)!))).toBe(one.receipt.payload.evidenceHeadSegmentHash);
      expect(record.join('')).toContain(first);
      expect(record.join('')).not.toContain(second);
      expect(JSON.parse(all.at(-1)!).finalDocumentHash).toBe(two.receipt.payload.artifactSha256);
      expect(all.slice(record.length).join('')).toContain(second);
    });

    await test.step('Paket nosi samo važeću predaju: za povučenu ga poslužitelj ne izdaje', async () => {
      const path = (id: string) => `/api/v1/student/submissions/${id}/portable-record`;
      expect((await page.request.get(path(firstId))).status()).toBe(404);
      const answer = await page.request.get(path(two.receipt.payload.submissionId));
      await expect(answer).toBeOK();
      const zip = await openZip(new Uint8Array(await answer.body()));
      expect(JSON.parse(new TextDecoder().decode((await zip.read('potvrda.json'))!))).toEqual(two.receipt);
      expect(sha256((await zip.read('rad.json'))!)).toBe(two.receipt.payload.artifactSha256);
    });

    await test.step('Nastavnik otvara zadnju važeću predaju i vidi cijelu povijest', async () => {
      const { documentId, principalId } = two.receipt.payload;
      const [live] = await Promise.all([
        teacherPage.waitForResponse((response) => response.url() === `${webOrigin}/api/v1/live/${documentId}`, { timeout: 30_000 }),
        teacherPage.goto(app(`/nastavnik/rad/${documentId}`)),
      ]);
      expect(sha256(await live.body())).toBe(two.receipt.payload.artifactSha256);
      const answer = await teacherPage.request.get(`/api/v1/teacher/assignments/${assignmentId}/students/${principalId}/submission-history`);
      await expect(answer).toBeOK();
      const events = (await answer.json()).events as { kind: string; receipt: unknown }[];
      expect(events.map((event) => [event.kind, event.receipt])).toEqual([
        ['submission', one.receipt], ['withdrawal', withdrawal.receipt], ['submission', two.receipt],
      ]);
    });
  } finally {
    await teacher.close();
  }
});

test('AR2.1-14: nakon povlačenja samo novi pokušaj potvrđuje ponovnu predaju iste revizije', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const run = randomUUID().slice(0, 8);
  const teacher = await browser.newContext({ baseURL: webOrigin });
  try {
    const teacherPage = await teacher.newPage();
    await signInThroughPreloader(teacherPage, 'demo-teacher');
    const { assignmentId, code } = await createFreshAssignment(teacherPage, {
      courseName: `Ogledni kolegij AR2 ${run}`, title: `Ponovljena predaja AR2 ${run}`,
    });
    await signInDemoStudent(page);
    await enrolAndStartWork(page, code, assignmentId);
    await write(page, `Ogledni rad o uzgoju biljaka (${run}).`);
    const first = await submit(page, 'new');
    const path = `/api/v1/student/assignments/${assignmentId}/submission`;
    const key = 'ductura-submission-attempt';
    const oldId = first.request.headers()[key]!;
    const newId = randomUUID();
    expect(newId).not.toBe(oldId);

    // Reuse the exact original payload, including the signed-off revision, with only the attempt header changed.
    const post = (id: string) => page.request.post('/api/v1/submission/v4', {
      headers: { origin: webOrigin, 'content-type': 'application/json', 'ductus-protocol': '1', [key]: id },
      data: first.request.postData()!,
    });
    const stale = async () => {
      const answer = await post(oldId);
      expect(answer.status()).toBe(422);
      expect(answer.headers()[key]).toBeUndefined();
      expect(await answer.json()).toEqual({ status: 'invalid' });
    };
    const withdrawal = await page.request.post(`${path}/withdrawal`, { headers: { origin: webOrigin } });
    expect(withdrawal.status()).toBe(200);
    await stale();
    const second = await post(newId);
    expect(second.status()).toBe(200);
    expect(second.headers()[key]).toBe(newId);
    const { receipt } = await second.json();
    const { documentId, revision, artifactSha256, submissionId } = first.receipt.payload;
    expect(receipt.payload).toMatchObject({ documentId, revision, artifactSha256, assignmentId });
    expect(receipt.payload.submissionId).not.toBe(submissionId);
    await stale();
    for (const id of [oldId, newId]) {
      const state = await page.request.get(path, { headers: { [key]: id } });
      expect(state.status()).toBe(200);
      expect(state.headers()[key]).toBe(id === newId ? newId : undefined);
      expect(await state.json()).toEqual({ state: 'potvrdeno', receipt });
    }
    const retry = await post(newId);
    expect(retry.status()).toBe(200);
    expect(retry.headers()[key]).toBe(newId);
    expect((await retry.json()).receipt).toEqual(receipt);
    const history = await page.request.get(`${path}/history`);
    await expect(history).toBeOK();
    expect((await history.json()).events).toMatchObject([
      { kind: 'submission', attempt: 1, receipt: first.receipt },
      { kind: 'withdrawal', submissionId },
      { kind: 'submission', attempt: 2, receipt },
    ]);
  } finally {
    await teacher.close();
  }
});
