import { randomUUID } from 'node:crypto';

import { expect, test, type Page } from '@playwright/test';

import { app, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, signInThroughPreloader, signInUnenrolledStudent } from './student';
import { createFreshAssignment, enrolFirstCourseAndStartWork } from './svjez-zadatak';

describePageOnFailure();

// The student's explanations beside the items of "Za razgovor", over the real server: written and changed while the work is still open ("Što se bilježi"), there
// after a reload, read by the teacher and by nobody else's hand. The names the page gives the pastes come from the server's list.

/** A paste as a person does it: the editor calls a paste made by a script unobserved, so the clipboard and the keys are real. */
async function paste(page: Page, text: string) {
  await page.evaluate((value) => navigator.clipboard.writeText(value), text);
  await page.keyboard.press('Control+V');
}

async function openTalk(page: Page) {
  await expect(page.getByRole('textbox', { name: 'Tekst rada', exact: true })).toBeVisible({ timeout: 30_000 });
  await dismissGuide(page);
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('ductura:editor-help', { detail: 'recorded', cancelable: true })));
  const talk = page.getByRole('dialog', { name: 'Što se bilježi', exact: true }).getByRole('region', { name: 'Za razgovor' });
  await expect(talk).toBeVisible({ timeout: 30_000 });
  return talk;
}

test.use({ actionTimeout: 10_000 });

test('Objašnjenje uz umetak: student ga upiše i promijeni, ostaje nakon osvježavanja, a nastavnik ga čita', async ({ page, browser }) => {
  const run = randomUUID().slice(0, 8);
  const teacherContext = await browser.newContext({ baseURL: webOrigin });
  const teacher = await teacherContext.newPage();
  await signInThroughPreloader(teacher, 'demo-teacher');
  const { assignmentId, code } = await createFreshAssignment(teacher, { courseName: `Ogledni kolegij ${run}`, title: `Ogledni rad ${run}` });
  await signInUnenrolledStudent(page);
  await enrolFirstCourseAndStartWork(page, code, assignmentId);
  await dismissGuide(page);

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: webOrigin });
  await page.getByRole('textbox', { name: 'Tekst rada', exact: true }).click();
  await page.keyboard.type('Ogledni uvod. ');
  // Two pastes of the same length in the same minute: only their order in the record tells them apart.
  const commit = page.waitForResponse((r) => /\/evidence\/commit(\/\w+)?$/.test(r.url()) && r.status() === 200
    && Buffer.from(r.request().postDataJSON().document, 'base64').toString('utf8').includes('Drugi'), { timeout: 40_000 });
  await paste(page, `Prvi   ${'ogledni tekst '.repeat(40)}`);
  await page.keyboard.type('a');
  await paste(page, `Drugi  ${'ogledni tekst '.repeat(40)}`);
  const documentId = (await commit).request().postDataJSON().documentId as string;
  await expect(page.locator('footer[aria-label="Stanje rada"] [data-tone]').first()).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });

  await page.reload();
  let talk = await openTalk(page);
  const explain = talk.getByRole('button', { name: /^Objasni: Zalijepljeno/ });
  await expect(explain).toHaveCount(2);
  await explain.last().click();
  await talk.getByRole('radio', { name: 'Diktirano' }).check();
  await talk.getByRole('textbox').fill('Diktirano u vlaku.');
  await talk.getByRole('button', { name: 'Spremi', exact: true }).click();
  await expect(talk.getByText('Diktirano u vlaku.')).toBeVisible();
  await expect(explain).toHaveCount(1);

  await page.reload();
  talk = await openTalk(page);
  await expect(talk.getByText('Diktirano u vlaku.')).toBeVisible();
  await expect(talk.getByRole('button', { name: /^Objasni: Zalijepljeno/ })).toHaveCount(1);
  await talk.getByRole('button', { name: /^Promijeni/ }).click();
  await talk.getByRole('textbox').fill('Diktirano kod kuće.');
  await talk.getByRole('button', { name: 'Spremi', exact: true }).click();
  await expect(talk.getByText('Diktirano kod kuće.')).toBeVisible();

  const trail = await page.evaluate(async (id) => (await fetch(`/api/v1/works/${id}/event-explanations`)).json(), documentId);
  expect(trail.explanations.map((row: { text: string }) => row.text)).toEqual(['Diktirano u vlaku.', 'Diktirano kod kuće.']);
  expect(trail.explanations[1]).toMatchObject({ eventId: expect.stringMatching(/^paste\/.+\/1$/), supersedes: trail.explanations[0].explanationId });

  await teacher.goto(app(`/nastavnik/rad/${documentId}/sazetak`));
  const read = teacher.getByRole('region', { name: 'Za razgovor' });
  await expect(read.getByText('Diktirano kod kuće.')).toBeVisible({ timeout: 30_000 });
  await expect(read.getByRole('button', { name: /^(Objasni|Promijeni)/ })).toHaveCount(0);
  await read.getByText('Ranije: 1').click();
  await expect(read.getByText('Diktirano u vlaku.')).toBeVisible();
  await teacherContext.close();
});
