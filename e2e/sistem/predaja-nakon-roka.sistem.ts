import { randomUUID } from 'node:crypto';

import { expect, test, type Page } from '@playwright/test';

import { app, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, openStudentPanel, signInDemoStudent, signInThroughPreloader } from './student';
import { acknowledgeAndStartWork, createFreshAssignment, int03Names } from './svjez-zadatak';

describePageOnFailure();

// M5-24 and A08 on the real stack: the deadline has passed and the teacher closes late submission while the
// student's confirmation is open, then allows it again. The student reads whether the work is submitted, why it
// is not and what can be done; the text and its source stay through the refusal and reach the submitted paper.
// Every person, title and identifier is invented.

const AUTHOR = 'Kovačić';
const BOOK = 'Ogledni priručnik o kišnim vrtovima';
const BIBTEX = `@book{kovacic2019,\n  author = {${AUTHOR}, Iva},\n  title = {${BOOK}},\n  year = {2019},\n  publisher = {Ogledna naklada},\n  address = {Split}\n}`;

const headers = { origin: webOrigin, 'content-type': 'application/json', 'ductus-protocol': '1' };

/** Whether the assignment takes a submission after its deadline, as its teacher sets it. */
async function allowLate(teacher: Page, assignmentId: string, lateSubmissionAllowed: boolean) {
  const response = await teacher.request.put(`/api/v1/institution/assignments/${assignmentId}/late-submission`, {
    headers, data: { lateSubmissionAllowed },
  });
  expect(response.status(), 'Pravilo predaje nakon roka').toBe(200);
}

test('predaja nakon roka: odbijena predaja čuva rad i izvor, a dopuštena nosi oznaku nakon roka', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const runId = randomUUID();
  const text = `Kišni vrt zadržava vodu s krova (${runId}).`;
  const names = int03Names(new Date(), runId);
  const title = names.title.replace('INT-03', 'M5-24');
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  const status = page.locator('footer[aria-label="Stanje rada"] [data-tone]').first();
  const checks = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
  const confirmation = page.getByRole('dialog', { name: 'Predati rad?', exact: true });
  const toConfirm = checks.getByRole('button', { name: 'Potvrdi predaju', exact: true });
  const openChecks = async () => {
    await dismissGuide(page);
    await page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
    await expect(checks).toBeVisible();
  };
  const stored = async () => {
    const response = await page.request.get(`/api/v1/student/assignments/${assignmentId}/submission`);
    await expect(response).toBeOK();
    return response.json();
  };
  /** The text and the citation are in the sheet a fresh load reads from the server. */
  const expectWorkKept = async () => {
    await expect(editor).toContainText(text, { timeout: 30_000 });
    await expect(editor.locator('[data-citation]')).toHaveCount(1);
  };

  /** Confirms the late submission in the open dialog and sends it; the server's answer. */
  const submitLate = async () => {
    await confirmation.getByRole('checkbox', { name: 'Razumijem da će predaja biti označena kao predaja nakon roka.' }).check();
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url() === `${webOrigin}/api/v1/submission/v4` && r.request().method() === 'POST'),
      confirmation.getByRole('button', { name: 'Predaj rad', exact: true }).click(),
    ]);
    return response;
  };

  const teacherContext = await browser.newContext({ baseURL: webOrigin });
  const teacher = await teacherContext.newPage();
  const { assignmentId, code } = await test.step('Nastavnik stvara zadatak ovog pokretanja', async () => {
    await signInThroughPreloader(teacher, 'demo-teacher');
    return createFreshAssignment(teacher, {
      courseName: names.courseName.replace('INT-03', 'M5-24'), title,
      workType: 'seminar_paper', aiPolicy: 'partially_allowed', aiPurposes: ['proofreading'],
      dueAt: new Date(Date.now() - 60_000),
    });
  });

  await test.step('Student piše odlomak s navodom vlastitog izvora', async () => {
    await signInDemoStudent(page);
    await page.goto(app('/student/upis-u-kolegij'));
    await page.getByLabel('Kod kolegija').fill(code);
    await page.getByRole('button', { name: 'Upiši', exact: true }).click();
    // An assignment past its deadline is not where the enrolment leads by itself; the student opens it.
    await expect(page).toHaveURL(new RegExp(`${app('/student/upis-u-kolegij')}/`), { timeout: 30_000 });
    await page.goto(app(`/student/zadatak/${assignmentId}`));
    await acknowledgeAndStartWork(page, assignmentId);
    await dismissGuide(page);
    await openStudentPanel(page);
    await page.getByRole('tab', { name: 'Izvori', exact: true }).click();
    await page.getByRole('button', { name: 'Uvezi izvore', exact: true }).first().click();
    const sources = page.getByRole('dialog', { name: 'Uvezi izvore' });
    await sources.getByLabel('Zapisi izvora').fill(BIBTEX);
    await sources.getByRole('button', { name: 'Uvezi', exact: true }).click();
    await expect(sources.getByText('Uvezeno: 1, preskočeno duplikata: 0.')).toBeVisible();
    await sources.getByRole('button', { name: 'Zatvori', exact: true }).click();
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type(`${text} @Kova`);
    await expect(page.getByRole('listbox')).toContainText(AUTHOR);
    await page.keyboard.press('Enter');
    await expect(editor.locator('[data-citation]')).toHaveCount(1);
    await expect(status).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
  });

  await test.step('Nastavnik zatvara kasnu predaju dok je potvrda otvorena: student vidi da rad nije predan, zašto i kamo dalje', async () => {
    await openChecks();
    await checks.getByRole('button', { name: 'Spremi izjavu' }).click();
    const box = checks.getByRole('checkbox', { name: 'Potvrđujem izjavu' });
    await expect(box).toBeEnabled();
    await box.click();
    await expect(box).toBeChecked();
    await expect(toConfirm).not.toHaveAttribute('aria-disabled', 'true');
    await toConfirm.click();
    await expect(confirmation).toBeVisible();

    await allowLate(teacher, assignmentId, false);
    expect((await submitLate()).status()).toBe(409);
    await expect(confirmation.getByRole('heading', { name: 'Predaja nije otvorena' })).toBeVisible();
    await expect(confirmation.getByRole('alert')).toContainText(/Rok je bio .+ Obratite se nastavniku kolegija\./);
    await expect(confirmation).toContainText('Rad nije predan. Pregledani tekst ostaje spremljen na poslužitelju.');
    await expect(confirmation.getByRole('link', { name: 'Otvori radni prostor' })).toBeVisible();
    await expect(confirmation.getByRole('link', { name: 'Otvori potvrdu predaje' }), 'Potvrde nema').toHaveCount(0);
    expect(await stored()).not.toHaveProperty('receipt');
  });

  await test.step('Nakon osvježavanja rad i izvor su tu, a zapreka i razlog pišu prije klika', async () => {
    await page.reload();
    await expectWorkKept();
    await openChecks();
    await expect(checks).toContainText('Rad se ne može predati.');
    await expect(checks.getByRole('group', { name: 'Blokira predaju' })).toContainText('Zadatak ne dopušta predaju nakon roka.');
    await expect(toConfirm).toHaveAttribute('aria-disabled', 'true');
  });

  await test.step('Nastavnik dopušta kasnu predaju: isti rad s izvorom predan je s oznakom nakon roka', async () => {
    await allowLate(teacher, assignmentId, true);
    await page.reload();
    await expectWorkKept();
    await openChecks();
    await expect(checks).toContainText('Zadatak dopušta predaju nakon roka; predaja će biti označena kao predaja nakon roka.');
    await expect(toConfirm).not.toHaveAttribute('aria-disabled', 'true');
    await toConfirm.click();
    await expect(confirmation).toContainText('Rok je prošao, pa će potvrda navesti da je rad predan nakon roka.');
    // Without the student's own word on it, a late work is not sent.
    await expect(confirmation.getByRole('button', { name: 'Predaj rad', exact: true })).toHaveAttribute('aria-disabled', 'true');
    const submitted = await submitLate();
    expect(submitted.status()).toBe(200);
    const { receipt } = await submitted.json();

    await expect(page).toHaveURL(new RegExp(`/student/radni-prostor/${assignmentId}/predaja/potvrda$`), { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: /^Predano .+, nakon roka$/ })).toBeVisible();
    expect(await stored()).toEqual({ state: 'potvrdeno', receipt });

    await page.goto(app(`/student/radni-prostor/${assignmentId}`));
    const paper = page.locator('[data-predani-rad] #material');
    await expect(paper).toContainText(text, { timeout: 30_000 });
    await expect(paper, 'Navod izvora u predanom radu').toContainText(AUTHOR);
  });
  await teacherContext.close();
});
